import os
import re
from io import BytesIO

import httpx
from dotenv import load_dotenv

load_dotenv()
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader

app = FastAPI(title="Notes Summarizer API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")
MAX_TEXT_LENGTH = 32_000  # max we keep for display / full_text
# Less text to the model = faster. We send at most this much to Ollama.
MAX_PROMPT_CHARS = 8_000
CHUNK_SIZE = 4_000
CHUNK_OVERLAP = 500


def extract_text_from_pdf(file: bytes) -> str:
    reader = PdfReader(BytesIO(file))
    parts = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            parts.append(text)
    return "\n\n".join(parts).strip() or ""


def _chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text into overlapping chunks so we can search the whole doc."""
    if len(text) <= size:
        return [text] if text.strip() else []
    chunks = []
    start = 0
    while start < len(text):
        end = start + size
        chunks.append(text[start:end])
        start = end - overlap
    return chunks


def _get_relevant_chunks(full_text: str, question: str, max_chars: int = MAX_PROMPT_CHARS) -> str:
    """
    Find chunks that best match the question (keyword overlap), so answers can come from
    anywhere in the document, not just the first 8k chars.
    """
    chunks = _chunk_text(full_text)
    if not chunks:
        return full_text[:max_chars]
    # Words from the question (ignore very short and common)
    stop = {"the", "a", "an", "is", "are", "was", "were", "what", "where", "when", "how", "why", "in", "on", "at", "to", "of", "for"}
    q_words = set(re.findall(r"\b\w+\b", question.lower())) - stop
    if not q_words:
        return full_text[:max_chars]
    # Score each chunk by how many question words it contains
    scored = []
    for i, c in enumerate(chunks):
        c_lower = c.lower()
        score = sum(1 for w in q_words if w in c_lower)
        scored.append((score, i, c))
    scored.sort(key=lambda x: (-x[0], x[1]))
    # Take best chunks up to max_chars; if none match well, include first chunk too
    result = []
    total = 0
    for _, i, c in scored:
        if total + len(c) <= max_chars:
            result.append((i, c))
            total += len(c)
    if not result and chunks:
        result = [(0, chunks[0][:max_chars])]
        total = len(result[0][1])
    result.sort(key=lambda x: x[0])
    combined = "\n\n".join(c for _, c in result)
    if len(combined) > max_chars:
        combined = combined[:max_chars] + "\n\n[Truncated.]"
    return combined or full_text[:max_chars]


async def ollama_generate(prompt: str, max_tokens: int = 600) -> str:
    async with httpx.AsyncClient(timeout=120.0) as client:
        r = await client.post(
            f"{OLLAMA_BASE_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {"num_predict": max_tokens},
            },
        )
        r.raise_for_status()
        data = r.json()
        return data.get("response", "").strip()


@app.get("/")
async def root():
    return {"message": "Notes Summarizer API", "docs": "/docs", "ollama": OLLAMA_BASE_URL, "model": OLLAMA_MODEL}


@app.post("/api/summarize")
async def summarize(
    text: str | None = Form(None),
    file: UploadFile | None = File(None),
):
    if file and file.filename:
        if not file.filename.lower().endswith(".pdf"):
            raise HTTPException(status_code=400, detail="Only PDF files are supported")
        content = await file.read()
        text = extract_text_from_pdf(content)
        if not text:
            raise HTTPException(status_code=400, detail="No text could be extracted from the PDF")
    if not text or not text.strip():
        raise HTTPException(status_code=400, detail="Provide either text or a PDF file")
    text = text.strip()
    if len(text) > MAX_TEXT_LENGTH:
        text = text[:MAX_TEXT_LENGTH] + "\n\n[Text truncated for length.]"
    # Send only first MAX_PROMPT_CHARS to model so it runs faster (like RAG using less context)
    prompt_text = text[:MAX_PROMPT_CHARS]
    if len(text) > MAX_PROMPT_CHARS:
        prompt_text += "\n\n[Text truncated for faster summarization.]"

    prompt = f"""Summarize the following text in 2-3 sentences. Then list 5-7 key bullet points.

Format your response exactly like this:
SUMMARY:
[Your 2-3 sentence summary here]

KEY POINTS:
- [Bullet 1]
- [Bullet 2]
- [Bullet 3]
- [Bullet 4]
- [Bullet 5]

Text to summarize:

{prompt_text}"""

    try:
        result = await ollama_generate(prompt, max_tokens=600)
    except httpx.ConnectError:
        raise HTTPException(
            status_code=503,
            detail="Cannot reach Ollama. Make sure Ollama is running (e.g. run 'ollama serve' or start the Ollama app).",
        )
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Ollama error: {e.response.text}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI request failed: {str(e)}")

    return {"summary_result": result or "(No response from model)", "full_text": text}


class AskRequest(BaseModel):
    text: str
    question: str


@app.post("/api/ask")
async def ask(req: AskRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Document text is required")
    if not req.question.strip():
        raise HTTPException(status_code=400, detail="Question is required")
    text = req.text.strip()
    if len(text) > MAX_TEXT_LENGTH:
        text = text[:MAX_TEXT_LENGTH] + "\n\n[Text truncated.]"
    # Retrieve the most relevant chunks for this question (search whole doc), so info after 8k can still be found
    prompt_text = _get_relevant_chunks(text, req.question.strip())

    prompt = f"""Use only the following text to answer the question. If the answer is not in the text, say so clearly.

Text:

{prompt_text}

Question: {req.question.strip()}

Answer:"""

    try:
        answer = await ollama_generate(prompt, max_tokens=400)
    except httpx.ConnectError:
        raise HTTPException(
            status_code=503,
            detail="Cannot reach Ollama. Make sure Ollama is running (e.g. run 'ollama serve' or start the Ollama app).",
        )
    except httpx.HTTPStatusError as e:
        raise HTTPException(status_code=502, detail=f"Ollama error: {e.response.text}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI request failed: {str(e)}")

    return {"answer": answer or "(No response from model)"}
