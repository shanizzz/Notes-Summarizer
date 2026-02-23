# Notes Summarizer

Summarize long text or PDFs and ask questions about the content using a local AI model (Ollama). No API keys—runs entirely on your machine.

## Features

- Paste text or upload a PDF
- Get a short summary and key bullet points
- Ask follow-up questions about the content (Q&A uses the whole document via simple retrieval)

## Tech Stack

- Backend: Python (FastAPI, PyPDF, Ollama)
- Frontend: JavaScript (React, Vite, Tailwind CSS)

## Prerequisites

- [Ollama](https://ollama.com) installed and running (e.g. `ollama serve` or the Ollama app)
- A model pulled (e.g. `ollama pull llama3.2:3b` or `ollama pull llama2`)

## Setup

### 1. Backend

```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Optional: copy `.env.example` to `.env` and set `OLLAMA_BASE_URL` or `OLLAMA_MODEL` if you use a different URL or model.

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The frontend proxies `/api` to the backend.

## API

- `POST /api/summarize` – Form data: `text` (optional) or `file` (PDF). Returns summary and full extracted text.
- `POST /api/ask` – JSON: `{ "text": "...", "question": "..." }`. Returns answer based on the document (retrieves relevant chunks from the full text).

## License

MIT
