#!/usr/bin/env python3
"""Dependency-free local web server and Ollama / Gemini vision proxy for FORGE Visual Task Factory."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
import json
import os
import re

ROOT = Path(__file__).resolve().parent
OLLAMA = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")


def load_env_key():
    for name in ("GEMINI_LLM_KEY", "GEMINI_API_KEY"):
        val = os.environ.get(name, "").strip()
        if val:
            return val
    for candidate in (ROOT / ".env", ROOT.parent / "Code-Task-Factory" / ".env"):
        if candidate.is_file():
            for line in candidate.read_text(encoding="utf-8", errors="ignore").splitlines():
                m = re.match(r"^\s*GEMINI_(?:LLM|API)_KEY\s*=\s*(.+?)\s*$", line)
                if m:
                    return m.group(1).strip().strip('"').strip("'")
    return ""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def _json(self, status, payload):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/api/health":
            gemini_configured = bool(load_env_key())
            try:
                with urlopen(f"{OLLAMA}/api/tags", timeout=2) as response:
                    data = json.loads(response.read().decode("utf-8"))
                models = [item.get("name", "") for item in data.get("models", [])]
                self._json(200, {"ollama": "online", "models": models, "geminiConfigured": gemini_configured})
            except (URLError, TimeoutError, ValueError):
                self._json(200, {"ollama": "offline", "models": [], "geminiConfigured": gemini_configured})
            return
        return super().do_GET()

    def _handle_gemini(self, payload):
        model = str(payload.get("model") or "gemini-3.5-flash-lite").strip()
        api_key = str(payload.get("apiKey") or "").strip() or load_env_key()
        prompt = str(payload.get("prompt") or "").strip()
        image_b64 = str(payload.get("imageBase64") or "").strip()
        if not api_key:
            self._json(400, {"error": "Gemini API key is required. Paste it in the API key box or set GEMINI_LLM_KEY."})
            return
        if not prompt or not image_b64:
            self._json(400, {"error": "Prompt and imageBase64 are required."})
            return
        gen_cfg = {"temperature": 0, "maxOutputTokens": 2048}
        if re.search(r"gemini-(3|4)", model, re.I):
            gen_cfg["thinkingConfig"] = {"thinkingLevel": "LOW"}
        body = {
            "contents": [{
                "role": "user",
                "parts": [
                    {"inlineData": {"mimeType": "image/png", "data": image_b64}},
                    {"text": prompt},
                ],
            }],
            "generationConfig": gen_cfg,
        }
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{quote(model, safe='')}:generateContent?key={quote(api_key, safe='')}"
        req = Request(url, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
        with urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        parts = data.get("candidates", [{}])[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
        self._json(200, {"message": {"content": text}, "model": model, "provider": "gemini"})

    def do_POST(self):
        if self.path not in ("/api/chat", "/api/gemini"):
            self._json(404, {"error": "Unknown API route."})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 20_000_000:
                self._json(400, {"error": "Request body is empty or too large."})
                return
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if self.path == "/api/gemini":
                self._handle_gemini(payload)
                return
            if not payload.get("model") or not payload.get("messages"):
                self._json(400, {"error": "Model and messages are required."})
                return
            request = Request(
                f"{OLLAMA}/api/chat",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urlopen(request, timeout=180) as response:
                self._json(response.status, json.loads(response.read().decode("utf-8")))
        except HTTPError as error:
            try:
                details = json.loads(error.read().decode("utf-8"))
            except ValueError:
                details = {"error": str(error)}
            msg = details.get("error", {}).get("message") if isinstance(details.get("error"), dict) else details.get("error") or str(error)
            self._json(error.code, {"error": msg})
        except (URLError, TimeoutError):
            self._json(503, {"error": "Model endpoint is not responding. Check Ollama or your internet connection."})
        except (ValueError, UnicodeDecodeError):
            self._json(400, {"error": "Request body must be valid JSON."})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "4174"))
    print(f"FORGE Visual Task Factory: http://127.0.0.1:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
