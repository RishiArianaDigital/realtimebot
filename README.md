# Zoom-like AI Voice Meeting App

This project provides a React meeting UI, a Node.js token/config server for Twilio Video, and a Python FastAPI bridge to OpenAI Realtime for low‑latency voice responses.

## Prerequisites
- Node.js 16+
- Python 3.10+ (recommended)
- macOS/Windows/Linux

## 1) Clone and install
```bash
# From repository root
npm install
cd backend
npm install
cd ..
```

## 2) Configure environment
Create `backend/.env` with:
```
# OpenAI
OPENAI_API_KEY=sk-...  # required

# Twilio (for video token server)
TWILIO_ACCOUNT_SID=AC...
TWILIO_API_KEY_SID=SK...
TWILIO_API_KEY_SECRET=...

# Optional: control voice intro on first unmute
VOICE_AUTO_INTRO=false
VOICE_INTRO_TEXT=Hi, I’m an AI assistant. How can I help you today?
```

## 3) Start the Node token server (port 3001)
```bash
cd backend
npm start
```
- Health: `http://localhost:3001/health`
- Token: `POST http://localhost:3001/get-token`
- Voice config: `GET http://localhost:3001/voice-config`

## 4) Start the Python FastAPI voice server (port 8000)
Create and use a venv, then install minimal deps (avoids PyAV build):
```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements_minimal.txt
OPENAI_API_KEY=$OPENAI_API_KEY ./venv/bin/python -m uvicorn realtime_voice_bot:app --host 127.0.0.1 --port 8000 --log-level info
```
- Health: `http://127.0.0.1:8000/health`

## 5) Start the React app (port 3000)
```bash
# From repo root
npm start
```
Open `http://localhost:3000`.

## How to use
1. Join a room (enter your name and room name).
2. Unmute your mic to speak; the bot will respond with streamed audio.
3. You no longer need the Transcribe button; recognition auto‑starts on unmute.

## Notes
- The backend streams only OpenAI `response.output_audio.delta` and paces chunks to avoid overlaps.
- Frontend audio playback is sequential with guards against duplicate onended events.
- Auto-greeting on unmute is OFF by default. Enable it by setting `VOICE_AUTO_INTRO=true` and customize with `VOICE_INTRO_TEXT`.

## Troubleshooting
- If the bot is silent, ensure `OPENAI_API_KEY` is valid in `backend/.env` and the FastAPI server logs show `OpenAI session created successfully`.
- If Node server warns about Twilio credentials, set them in `backend/.env`.
- If PyAV build errors appear, use `requirements_minimal.txt` as above.

## Scripts
- Node token server: `cd backend && npm start`
- FastAPI voice server: `cd backend && ./venv/bin/python -m uvicorn realtime_voice_bot:app --host 127.0.0.1 --port 8000`
- React app: `npm start`