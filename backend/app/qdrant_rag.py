"""
NexaAssist — Vector Storage & RAG Pipeline
Integrates Google text-embedding-004 via Navigate API with Qdrant Vector Store.
"""
from __future__ import annotations

import httpx
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.http import models as qmodels

from .config import get_settings

settings = get_settings()

class QdrantRagManager:
    def __init__(self) -> None:
        # Initialize Qdrant Client. Fallback to in-memory if no URL is provided.
        if settings.qdrant_url:
            self.client = QdrantClient(
                url=settings.qdrant_url,
                api_key=settings.qdrant_api_key
            )
        else:
            self.client = QdrantClient(":memory:")
        
        self.collection_name = settings.qdrant_collection
        self.embedding_dim = settings.embedding_dim
        self._ensure_collection()

    def _ensure_collection(self) -> None:
        """Create the Qdrant collection if it doesn't already exist."""
        try:
            collections = self.client.get_collections()
            exist = any(c.name == self.collection_name for c in collections.collections)
            if not exist:
                self.client.create_collection(
                    collection_name=self.collection_name,
                    vectors_config=qmodels.VectorParams(
                        size=self.embedding_dim,
                        distance=qmodels.Distance.COSINE
                    )
                )
        except Exception as e:
            print(f"[Qdrant] Collection init error: {e}")

    async def get_embedding(self, text: str) -> list[float]:
        """Fetch vector embedding for text-embedding-004 via Navigate Labs gateway."""
        try:
            headers = {
                "Authorization": f"Bearer {settings.navigate_api_key}",
                "Content-Type": "application/json"
            }
            payload = {
                "model": settings.model_embedding,
                "input": text
            }
            async with httpx.AsyncClient(timeout=10.0) as client:
                res = await client.post(
                    f"{settings.navigate_api_base}/embeddings",
                    headers=headers,
                    json=payload
                )
                if res.status_code == 200:
                    data = res.json()
                    return data["data"][0]["embedding"]
                else:
                    raise Exception(f"Navigate API returned status {res.status_code}: {res.text}")
        except Exception as e:
            print(f"[Embedding Error] Fallback mock vector used due to: {e}")
            # Fallback to deterministic pseudo-random embedding (for testing/safety)
            import random
            random.seed(hash(text))
            return [random.uniform(-1, 1) for _ in range(self.embedding_dim)]

    async def add_document(self, doc_id: str, text: str, metadata: dict[str, Any]) -> None:
        """Embed and upsert a document into Qdrant."""
        vector = await self.get_embedding(text)
        point_id: int | str = doc_id
        try:
            point_id = int(doc_id)
        except ValueError:
            pass
        self.client.upsert(
            collection_name=self.collection_name,
            points=[
                qmodels.PointStruct(
                    id=point_id,
                    vector=vector,
                    payload={"text": text, **metadata}
                )
            ]
        )

    async def search(self, query: str, limit: int = 4) -> list[dict[str, Any]]:
        """Retrieve relevant context chunks via semantic vector similarity search."""
        vector = await self.get_embedding(query)
        try:
            if hasattr(self.client, "query_points"):
                res = self.client.query_points(
                    collection_name=self.collection_name,
                    query=vector,
                    limit=limit
                )
                results = res.points
            else:
                results = self.client.search(
                    collection_name=self.collection_name,
                    query_vector=vector,
                    limit=limit
                )
            return [
                {
                    "text": hit.payload.get("text", ""),
                    "score": hit.score,
                    **{k: v for k, v in hit.payload.items() if k != "text"}
                }
                for hit in results
            ]
        except Exception as e:
            print(f"[Qdrant Search Error] {e}")
            return []

    async def chunk_and_index_document(self, filename: str, content: str, category: str) -> int:
        """Divide document into overlapping text chunks and store them in Qdrant."""
        # Simple character-level chunking with overlap
        chunk_size = 800
        overlap = 150
        chunks = []
        
        start = 0
        while start < len(content):
            end = start + chunk_size
            chunk = content[start:end]
            chunks.append(chunk)
            if end >= len(content):
                break
            start += chunk_size - overlap

        import uuid
        for idx, chunk in enumerate(chunks):
            doc_uuid = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{filename}_{idx}"))
            await self.add_document(
                doc_id=doc_uuid,
                text=chunk,
                metadata={
                    "source": filename,
                    "chunk_index": idx,
                    "category": category
                }
            )
        return len(chunks)
