#!/usr/bin/env python3
"""
Simple audio server that connects to OpenAI Realtime API
for testing audio-to-audio functionality
"""

import os
import asyncio
import json
import base64
import logging
from datetime import datetime

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import websockets

# Load environment variables
load_dotenv('backend/.env')

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

if not OPENAI_API_KEY:
    raise ValueError("OPENAI_API_KEY environment variable is required")

# FastAPI app
app = FastAPI(title="Simple Audio Server", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SimpleAudioHandler:
    def __init__(self, frontend_ws: WebSocket):
        self.frontend_ws = frontend_ws
        self.openai_ws = None
        self.is_connected = False

    async def connect_to_openai(self):
        """Connect to OpenAI Realtime API"""
        try:
            self.openai_ws = await websockets.connect(
                "wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01",
                additional_headers={
                    "Authorization": f"Bearer {OPENAI_API_KEY}",
                    "OpenAI-Beta": "realtime=v1"
                }
            )
            self.is_connected = True
            logger.info("Connected to OpenAI Realtime API")

            # Configure session
            config = {
                "type": "session.update",
                "session": {
                    "modalities": ["text", "audio"],
                    "instructions": "You are a helpful voice assistant conducting an interview. Speak only in English. Keep responses short and conversational. Ask interview questions and provide feedback.",
                    "voice": "alloy",
                    "input_audio_format": "pcm16",
                    "output_audio_format": "pcm16",
                    "input_audio_transcription": {
                        "model": "whisper-1",
                        "language": "en"
                    },
                    "turn_detection": {
                        "type": "server_vad",
                        "threshold": 0.5,
                        "prefix_padding_ms": 300,
                        "silence_duration_ms": 200
                    }
                }
            }
            await self.openai_ws.send(json.dumps(config))

            # Start listening for OpenAI events
            asyncio.create_task(self._handle_openai_events())

        except Exception as e:
            logger.error(f"Failed to connect to OpenAI: {e}")
            raise

    async def _handle_openai_events(self):
        """Handle events from OpenAI"""
        try:
            async for message in self.openai_ws:
                event = json.loads(message)
                await self._process_openai_event(event)
        except websockets.exceptions.ConnectionClosed:
            logger.info("OpenAI connection closed")
            self.is_connected = False
        except Exception as e:
            logger.error(f"Error handling OpenAI events: {e}")

    async def _process_openai_event(self, event):
        """Process OpenAI events and forward to frontend"""
        event_type = event.get("type")

        # Forward event to frontend
        await self.frontend_ws.send_text(json.dumps({
            "type": "openai_event",
            "event": event
        }))

        # Handle audio responses
        if event_type == "response.audio.delta":
            audio_data = event.get("delta", "")
            if audio_data:
                # Send audio to frontend
                await self.frontend_ws.send_text(json.dumps({
                    "type": "audio",
                    "data": audio_data
                }))

    async def send_audio_to_openai(self, audio_data: str):
        """Send audio data to OpenAI"""
        try:
            if not self.is_connected:
                logger.warning("Not connected to OpenAI")
                return

            if not audio_data or len(audio_data) == 0:
                logger.warning("Empty audio data received, skipping")
                return

            # Send audio to OpenAI
            event = {
                "type": "input_audio_buffer.append",
                "audio": audio_data
            }
            await self.openai_ws.send(json.dumps(event))

        except Exception as e:
            logger.error(f"Error sending audio to OpenAI: {e}")
            self.is_connected = False

    async def disconnect(self):
        """Disconnect from OpenAI"""
        if self.openai_ws:
            await self.openai_ws.close()
            self.is_connected = False

@app.websocket("/simple-voice")
async def simple_voice_handler(websocket: WebSocket):
    """Handle simple voice WebSocket connections"""
    await websocket.accept()
    logger.info("Frontend connected to simple voice server")

    # Create audio handler
    handler = SimpleAudioHandler(websocket)

    try:
        # Connect to OpenAI
        await handler.connect_to_openai()

        # Handle frontend messages
        async for message in websocket.iter_text():
            try:
                data = json.loads(message)

                if data.get("type") == "audio":
                    # Forward audio to OpenAI
                    audio_data = data.get("data", "")
                    if audio_data and len(audio_data) > 0:
                        await handler.send_audio_to_openai(audio_data)
                        logger.info(f"Forwarded {len(audio_data)} chars of audio to OpenAI")
                    else:
                        logger.warning("Received empty audio data")

            except json.JSONDecodeError as e:
                logger.error(f"Failed to parse frontend message: {e}")
            except Exception as e:
                logger.error(f"Error handling frontend message: {e}")

    except WebSocketDisconnect:
        logger.info("Frontend disconnected")
    except Exception as e:
        logger.error(f"Simple voice handler error: {e}")
    finally:
        await handler.disconnect()

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "Simple Audio Server",
        "version": "1.0.0",
        "timestamp": datetime.now().isoformat()
    }

if __name__ == "__main__":
    logger.info("Starting Simple Audio Server...")
    logger.info("🎤 Direct OpenAI Realtime API integration")
    logger.info("🔊 Audio-to-audio testing server")

    uvicorn.run(
        "simple_audio_server:app",
        host="0.0.0.0",
        port=8003,
        log_level="info"
    )