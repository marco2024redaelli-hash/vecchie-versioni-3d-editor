"""
glm_proxy.py — DECA GLB Server v6
=================================
Proxy FastAPI verso le API GLM di Zhipu / Z.ai (OpenAI-compatibili).

Scopo: il browser (widget DecAI) NON deve mai vedere la chiave GLM. Tutte le
chiamate passano da questo proxy, che inietta la chiave dal file .env e inoltra
la richiesta all'endpoint GLM.

   Browser (decai_glm.js)
       │  POST /glm/chat   (testo,  GLM-5.2)
       │  POST /glm/vision (immagine, GLM-4.6V)
       │  X-API-Key: <GLB_API_KEY del tuo server>      ← stessa auth del resto del server
       ▼
   deca-glb-server (FastAPI)  ── glm_proxy.py ──►  https://open.bigmodel.cn/api/paas/v4
       (ZHIPU_API_KEY in .env, mai esposta al client)

------------------------------------------------------------------------------
INTEGRAZIONE nel deca-glb-server esistente
------------------------------------------------------------------------------
1) Copia questo file nella root del repo deca-glb-server.
2) In server.py aggiungi:

       from glm_proxy import router as glm_router
       app.include_router(glm_router)

3) Aggiungi al .env del server:

       ZHIPU_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxx        # chiave da https://open.bigmodel.cn
       GLM_BASE_URL=https://open.bigmodel.cn/api/paas/v4   # (opzionale) override endpoint
       GLM_TEXT_MODEL=glm-4.6                         # <-- metti l'ID modello REALE di testo
       GLM_VISION_MODEL=glm-4.6v                      # <-- metti l'ID modello REALE vision
       GLB_API_KEY=...                                # già esistente: auth del tuo server

   NOTA SUI NOMI MODELLO: "GLM-5.2" / "GLM-4.6V" sono i nomi commerciali.
   L'ID API esatto va verificato sulla dashboard Zhipu/Z.ai e messo nelle env
   GLM_TEXT_MODEL / GLM_VISION_MODEL. Non hardcodare: cambiano spesso.

4) pip install httpx  (se non già presente)

------------------------------------------------------------------------------
"""

import os
import json
import httpx
from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import StreamingResponse, JSONResponse

router = APIRouter(prefix="/glm", tags=["glm"])

# ── Config da ambiente ────────────────────────────────────────────────────────
ZHIPU_API_KEY    = os.getenv("ZHIPU_API_KEY", "")
GLM_BASE_URL     = os.getenv("GLM_BASE_URL", "https://open.bigmodel.cn/api/paas/v4").rstrip("/")
GLM_TEXT_MODEL   = os.getenv("GLM_TEXT_MODEL", "glm-4.6")
GLM_VISION_MODEL = os.getenv("GLM_VISION_MODEL", "glm-4.6v")
GLB_API_KEY      = os.getenv("GLB_API_KEY", "")          # auth del nostro server (riuso)

CHAT_ENDPOINT = f"{GLM_BASE_URL}/chat/completions"
HTTP_TIMEOUT  = httpx.Timeout(120.0, connect=10.0)


# ── Auth: stesso header X-API-Key già usato dal resto del deca-glb-server ──────
def _check_auth(x_api_key: str | None):
    if GLB_API_KEY and x_api_key != GLB_API_KEY:
        raise HTTPException(status_code=401, detail="X-API-Key non valida o mancante")
    if not ZHIPU_API_KEY:
        raise HTTPException(status_code=500, detail="ZHIPU_API_KEY non configurata nel .env del server")


def _headers():
    return {
        "Authorization": f"Bearer {ZHIPU_API_KEY}",
        "Content-Type": "application/json",
    }


# ── /glm/chat : Q&A testuale con GLM-5.2 (streaming SSE passthrough) ───────────
@router.post("/chat")
async def glm_chat(request: Request, x_api_key: str | None = Header(default=None)):
    """
    Body atteso (OpenAI-compatibile, costruito dal client):
      {
        "messages": [ {role, content}, ... ],
        "stream":   true,
        "temperature": 0.4,
        "tools": [...]            (opzionale, function calling per azioni 3D)
      }
    Il campo "model" è IGNORATO se inviato dal client: lo forza il server.
    """
    _check_auth(x_api_key)
    body = await request.json()

    payload = {
        "model":       GLM_TEXT_MODEL,
        "messages":    body.get("messages", []),
        "temperature": body.get("temperature", 0.4),
        "stream":      bool(body.get("stream", True)),
        # GLM, come qwen3, supporta il "thinking": lo spegniamo per latenza/costo
        "thinking":    {"type": "disabled"},
    }
    if "tools" in body:
        payload["tools"] = body["tools"]
    if "max_tokens" in body:
        payload["max_tokens"] = body["max_tokens"]

    if payload["stream"]:
        async def event_stream():
            async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
                async with client.stream("POST", CHAT_ENDPOINT, headers=_headers(),
                                         json=payload) as resp:
                    if resp.status_code != 200:
                        err = await resp.aread()
                        yield f"data: {json.dumps({'error': err.decode('utf-8', 'ignore')})}\n\n"
                        return
                    async for line in resp.aiter_lines():
                        if line:                       # passthrough SSE 'data: {...}'
                            yield line + "\n"
        return StreamingResponse(event_stream(), media_type="text/event-stream")

    # Non-streaming
    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.post(CHAT_ENDPOINT, headers=_headers(), json=payload)
        return JSONResponse(status_code=resp.status_code, content=resp.json())


# ── /glm/vision : Vision Q&A / image-to-3D con GLM-4.6V ────────────────────────
@router.post("/vision")
async def glm_vision(request: Request, x_api_key: str | None = Header(default=None)):
    """
    Body atteso:
      {
        "prompt":   "cosa vedi?"  oppure  "genera ...",
        "image":    "data:image/png;base64,...."   (data URL o base64 puro),
        "system":   "...",                          (opzionale)
        "stream":   false
      }
    Costruisce il messaggio multimodale OpenAI-style e lo inoltra a GLM-4.6V.
    """
    _check_auth(x_api_key)
    body = await request.json()

    image = body.get("image", "")
    if not image:
        raise HTTPException(status_code=400, detail="Campo 'image' mancante")
    if not image.startswith("data:"):
        image = f"data:image/png;base64,{image}"

    messages = []
    if body.get("system"):
        messages.append({"role": "system", "content": body["system"]})
    messages.append({
        "role": "user",
        "content": [
            {"type": "text", "text": body.get("prompt", "Descrivi l'immagine.")},
            {"type": "image_url", "image_url": {"url": image}},
        ],
    })

    payload = {
        "model":       GLM_VISION_MODEL,
        "messages":    messages,
        "temperature": body.get("temperature", 0.3),
        "stream":      False,
        "thinking":    {"type": "disabled"},
    }

    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT) as client:
        resp = await client.post(CHAT_ENDPOINT, headers=_headers(), json=payload)
        if resp.status_code != 200:
            raise HTTPException(status_code=resp.status_code, detail=resp.text)
        data = resp.json()
        try:
            content = data["choices"][0]["message"]["content"]
        except (KeyError, IndexError):
            content = ""
        return {"content": content, "raw": data}


# ── Health check ──────────────────────────────────────────────────────────────
@router.get("/health")
async def glm_health():
    return {
        "ok": bool(ZHIPU_API_KEY),
        "text_model": GLM_TEXT_MODEL,
        "vision_model": GLM_VISION_MODEL,
        "base_url": GLM_BASE_URL,
    }
