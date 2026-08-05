# NexaAssist — Enterprise AI-Native Customer Success Suite

NexaAssist is a state-of-the-art Customer Success & Service Automation Platform. It leverages a LangGraph orchestrator composed of 8 autonomous agents to classify customer intent, retrieve structured policies using Qdrant vector storage (RAG), run corporate tools, and safely escalate sensitive conversations to human agents via automated email alerts and interactive dashboards.

---

## ⚡ Tech Stack

- **Frontend**: Next.js 15, React 19, TypeScript, TailwindCSS, Framer Motion
- **Backend**: FastAPI, Python 3.12, LangGraph, SQLAlchemy, Pydantic v2
- **Vector DB**: Qdrant Vector Search
- **Primary Database**: PostgreSQL (NeonDB)
- **Monitoring & Metrics**: Prometheus

---

## 🤖 AI Model Routing & Gateways

All models are routed through the secure, high-performance gateway:

1. **Primary Reasoning LLM (`gemini-2.5-flash`)**
   - Core conversation, conversational slot filling, RAG synthesis, tool routing, and human handoff analysis.
2. **Secondary Classifier LLM (`gpt-4.1-nano`)**
   - Fast, low-latency intent classification, customer sentiment tracking, and short summaries.
3. **Speech-to-Text (`whisper-1`)**
   - Live customer vocal transcription.
4. **Text-to-Speech (`gpt-4o-mini-tts`)**
   - Streaming voice synthesis for voice calling channels.
5. **Embedding Model (`text-embedding-004`)**
   - Google text embedding generation for document chunk indexing.

---

## 🛠️ Folder Structure

```text
├── backend
│   ├── app
│   │   ├── __init__.py
│   │   ├── ai_engine.py             # Classification & reasoning cycles
│   │   ├── auth.py                  # JWT & Role-Based Access Control
│   │   ├── config.py                # Pydantic Settings management
│   │   ├── database.py              # NeonDB integration & models
│   │   ├── email_service.py         # Outgoing HTML ticket emails
│   │   ├── langgraph_orchestrator.py# State Graph orchestrating 8 agents
│   │   ├── main.py                  # FastAPI gateway, WebSockets & REST APIs
│   │   ├── qdrant_rag.py            # RAG pipelines with text-embedding-004
│   │   └── voice.py                 # Whisper & GPT TTS integration
│   ├── requirements.txt             # Python packages
│   └── Dockerfile                   # Docker backend image configuration
├── src
│   ├── app                          # Next.js App router (pages, layouts)
│   └── lib                          # Frontend API Client & WebSocket handlers
├── docker-compose.yml               # Multi-container cluster orchestrator
└── package.json                     # Node.js project definition
```

---

## 🚀 Setting Up & Running

### 1. Set up Environment Variables
Configure the environment variables in `backend/.env`. (Pre-configured with NeonDB credentials and Navigate API key).

### 2. Standard Development Start
To run in standard development mode:

1. **Install Python Dependencies**:
   ```bash
   pip install -r backend/requirements.txt
   ```
2. **Start FastAPI Backend**:
   ```bash
   npm run backend
   ```
3. **Start Next.js Frontend**:
   ```bash
   npm run dev
   ```

### 3. Docker Compose (Production Deployment)
To launch the entire cluster (Frontend, Backend, Qdrant, Redis):
```bash
docker-compose up --build
```
The client dashboard will be available at `http://localhost:3000` and the API gateway at `http://localhost:8000`.

---

## 🔒 Enterprise Security Features
- **JWT Authentication & RBAC**: Dashboard access restricted by role parameters (`admin`, `manager`, `agent`).
- **Prompt Injection & PCI Mitigation**: Automated routing blocks customer queries containing raw credit card identifiers.
- **SQL Injection Safeguards**: SQLAlchemy ORM parametrized queries insulate against database tampering.