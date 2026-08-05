# Permanent 100% Free Deployment Guide 🆓 (No 30-Day Expiration)

This guide details **PERMANENTLY FREE** (Free Forever, zero cost, no trial expiration) options for hosting NexaAssist.

---

## Clarification on Render.com Free Tier
- **Render Web Services**: **100% Free Forever** (750 free execution hours per month, enough for 1 web service running 24/7). It does **NOT** expire in 30 days.
- *What expires on Render?* Only Render's managed PostgreSQL database expires after 90 days. However, **NexaAssist uses SQLite (`nexaassist.db`)**, which runs directly inside the free Web Service. So **NexaAssist runs 100% free forever on Render**!

---

## 🏆 Top 3 Permanently Free Backend Hosts (No Expiration)

### 1. **Render.com** (Free Forever Web Service)
- **Cost**: $0 / month (Permanently free tier, no credit card required)
- **Features**: 512 MB RAM, 750 free hours/month, automatic HTTPS & WebSockets.
- **Setup**: Select **Free Instance Type** when creating the Web Service.

### 2. **Koyeb.com** (Free Forever Nano Service)
- **Cost**: $0 / month (1 Free Nano service forever)
- **Features**: 512 MB RAM, global edge network, faster cold boot than Render.
- **Setup**:
  1. Sign up on [Koyeb.com](https://koyeb.com).
  2. Create App -> Import GitHub repo.
  3. Select **Free Nano Instance**.
  4. Build command: `pip install -r requirements.txt`, Run command: `uvicorn app.main:app --host 0.0.0.0 --port 8000`.

### 3. **Hugging Face Spaces** (Free Docker Space - 16GB RAM CPU)
- **Cost**: $0 / month (Permanently free CPU container)
- **Features**: 2 CPU vCPU, 16 GB RAM, zero time limits!
- **Setup**:
  1. Create a free account on [HuggingFace.co](https://huggingface.co).
  2. Click **New Space** -> Choose SDK: **Docker**.
  3. Upload the repository code. Hugging Face builds and hosts your backend container for free forever.

---

## 🏆 Permanently Free Frontend Host

### **Vercel.com** (Free Forever Hobby Tier)
- **Cost**: $0 / month (Permanently free)
- **Features**: Unlimited Next.js builds, custom domains, free SSL, global CDN.

---

## Summary Comparison Matrix

| Host Provider | Expiration Period | Free Specs | Recommended For |
| :--- | :--- | :--- | :--- |
| **Vercel** (Frontend) | **Never** (Free Forever) | Unlimited Bandwidth | Next.js Frontend |
| **Render Web Service** (Backend) | **Never** (Free Forever) | 512MB RAM, 750 hrs/mo | FastAPI Backend + SQLite |
| **Koyeb** (Backend) | **Never** (Free Forever) | 512MB RAM | FastAPI Backend (Faster wake-up) |
| **Hugging Face Spaces** | **Never** (Free Forever) | 16GB RAM, 2 vCPU | FastAPI Docker Container |
