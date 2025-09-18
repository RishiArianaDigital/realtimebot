#!/usr/bin/env python3
"""
FastAPI server that bridges Twilio Media Streams with OpenAI Realtime API
using WebRTC for ultra-low latency voice interactions.
"""

import os
import asyncio
import json
import base64
import logging
from typing import Dict, Optional
from dataclasses import dataclass
from datetime import datetime
import hashlib
from collections import deque

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import openai
import websockets

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Configuration
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_API_KEY_SID = os.getenv("TWILIO_API_KEY_SID")
TWILIO_API_KEY_SECRET = os.getenv("TWILIO_API_KEY_SECRET")

# Optional: control auto-greeting behavior on first unmute
VOICE_AUTO_INTRO = os.getenv("VOICE_AUTO_INTRO", "false").lower() in ("1", "true", "yes", "on")
VOICE_INTRO_TEXT = os.getenv("VOICE_INTRO_TEXT", "Hi, I'm an AI assistant. How can I help you today?")

if not OPENAI_API_KEY:
    raise ValueError("OPENAI_API_KEY environment variable is required")

# Note: Do not initialize global OpenAI client at import time to avoid httpx/proxies issues
# for certain system Python environments. We use the WebSocket Realtime API directly.

# FastAPI app
app = FastAPI(title="Realtime Voice Bot", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001", "http://localhost:3002"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@dataclass
class VoiceSession:
    """Represents an active voice session between user and OpenAI Realtime API"""
    session_id: str
    room_name: str
    user_identity: str
    websocket: Optional[WebSocket] = None
    connection_id: Optional[str] = None
    openai_websocket: Optional[object] = None
    is_bot_speaking: bool = False
    created_at: datetime = None

# Active sessions tracking
active_sessions: Dict[str, VoiceSession] = {}

class OpenAIRealtimeClient:
    """Handles OpenAI Realtime API WebSocket connections and events"""

    def __init__(self, session: VoiceSession):
        self.session = session
        self.websocket = None
        self.is_connected = False
        # CRITICAL: Add bot speaking flag to prevent overlapping responses
        self.bot_is_speaking = False
        self.pending_requests = []  # Queue for user requests while bot is speaking

        # Track if a response is currently in-flight (created -> done)
        self.response_in_flight = False

        # CRITICAL: Audio chunk sequencing according to OpenAI Realtime API docs
        self.audio_chunks = []  # Buffer to store audio deltas for sequential processing
        self.is_sending_audio = False  # Flag to prevent concurrent audio sending

        # Deduplication buffers to prevent duplicate audio playback
        self.recent_chunk_hashes = set()
        self.recent_hash_order = deque(maxlen=1024)

    async def connect(self):
        """Connect to OpenAI Realtime API via WebSocket"""
        try:
            # OpenAI Realtime API endpoint (WebSocket, not WebRTC direct)
            # We'll use WebSocket for now and bridge to WebRTC
            self.websocket = await websockets.connect(
                "wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01",
                additional_headers={
                    "Authorization": f"Bearer {OPENAI_API_KEY}",
                    "OpenAI-Beta": "realtime=v1"
                }
            )
            self.is_connected = True
            logger.info(f"Connected to OpenAI Realtime API for session {self.session.session_id}")

            # Start listening for OpenAI events
            asyncio.create_task(self._handle_openai_events())

            # Send initial session configuration
            await self._configure_session()

        except Exception as e:
            logger.error(f"Failed to connect to OpenAI Realtime API: {e}")
            raise

    async def _configure_session(self):
        """Configure the OpenAI session for voice interaction"""
        config = {
            "type": "session.update",
            "session": {
                "modalities": ["text", "audio"],
                "instructions": "Keep responses very short - maximum 10-15 seconds. Be conversational but concise. Answer directly without elaboration unless asked for details.",
                "voice": "alloy",
                "input_audio_format": "pcm16",
                "output_audio_format": "pcm16",
                "input_audio_transcription": {
                    "model": "whisper-1"
                },
                "turn_detection": {
                    "type": "server_vad",
                    "threshold": 0.1,
                    "prefix_padding_ms": 50,
                    "silence_duration_ms": 100
                },
                "max_response_output_tokens": "inf",
                "tool_choice": "auto",
                "temperature": 0.8
            }
        }

        await self.websocket.send(json.dumps(config))
        logger.info("Sent session configuration to OpenAI")

    async def _handle_openai_events(self):
        """Handle events from OpenAI Realtime API"""
        try:
            async for message in self.websocket:
                try:
                    event = json.loads(message)
                    event_type = event.get("type", "unknown")
                    logger.info(f"🔔 OpenAI Event: {event_type}")

                    # Debug: Log all audio-related events
                    if "audio" in event_type.lower():
                        logger.info(f"🎵 Audio event details: {event}")

                    await self._process_openai_event(event)
                except json.JSONDecodeError as e:
                    logger.error(f"Failed to parse OpenAI event: {e}")
                except Exception as e:
                    logger.error(f"Error processing OpenAI event: {e}")
                    import traceback
                    logger.error(f"Full traceback: {traceback.format_exc()}")

        except websockets.exceptions.ConnectionClosed:
            logger.info("OpenAI WebSocket connection closed")
            self.is_connected = False
        except Exception as e:
            logger.error(f"OpenAI event handler error: {e}")
            self.is_connected = False

    async def _process_openai_event(self, event: dict):
        """Process individual OpenAI events"""
        event_type = event.get("type")
        # Remove duplicate logging since it's already logged in _handle_openai_events

        if event_type == "session.created":
            logger.info("OpenAI session created successfully")

        elif event_type == "conversation.item.created":
            logger.info("New conversation item created")
            # Log the conversation item content
            item = event.get("item", {})
            if item.get("type") == "message":
                content = item.get("content", [])
                for content_item in content:
                    if content_item.get("type") == "text":
                        text = content_item.get("text", "")
                        logger.info(f"💬 Conversation item text: '{text}'")

        elif event_type == "response.created":
            logger.info("OpenAI response started")
            self.bot_is_speaking = True
            self.response_in_flight = True
            self.session.is_bot_speaking = True

            # Notify frontend that bot started speaking
            if self.session.websocket:
                await self.session.websocket.send_text(json.dumps({
                    "event": "bot_speaking_started",
                    "timestamp": datetime.now().isoformat()
                }))

        elif event_type in ("response.output_audio.delta", "response.audio.delta"):
            # Buffer audio chunks for sequential processing according to OpenAI docs
            audio_data = event.get("delta") or event.get("audio")
            if audio_data and self.session.websocket:
                # Deduplicate exact duplicate deltas (defensive)
                try:
                    chunk_hash = hashlib.sha1(audio_data.encode("utf-8")).hexdigest()
                except Exception:
                    chunk_hash = audio_data[:32]

                if chunk_hash in self.recent_chunk_hashes:
                    logger.info("Skipped duplicate audio delta (dedup)")
                else:
                    if len(self.recent_hash_order) == self.recent_hash_order.maxlen:
                        popped = self.recent_hash_order.popleft()
                        self.recent_chunk_hashes.discard(popped)
                    self.recent_hash_order.append(chunk_hash)
                    self.recent_chunk_hashes.add(chunk_hash)

                    self.audio_chunks.append(audio_data)
                    logger.info(f"Buffered audio delta: {len(audio_data)} chars (total chunks: {len(self.audio_chunks)})")

                    # Predictive buffering: start sending as soon as we have a few chunks for lower latency
                    if len(self.audio_chunks) >= 2 and not self.is_sending_audio:
                        asyncio.create_task(self._start_sequential_audio_sending())
                    elif not self.is_sending_audio:
                        # Start immediately if we don't have chunks yet
                        asyncio.create_task(self._start_sequential_audio_sending())

        elif event_type in ("response.output_audio.done", "response.audio.done"):
            logger.info("OpenAI audio response completed")
            # Don't immediately set bot_is_speaking to False - wait for response.done

        elif event_type == "response.done":
            logger.info("OpenAI response fully completed")
            # Check if there's any text content in the response
            response = event.get("response", {})
            if "output" in response:
                for output_item in response["output"]:
                    if output_item.get("type") == "text":
                        text = output_item.get("text", "")
                        logger.info(f"📝 Response text: '{text}'")

            # Wait for any remaining audio chunks to be sent
            while self.is_sending_audio and self.audio_chunks:
                await asyncio.sleep(0.1)

            self.bot_is_speaking = False
            self.response_in_flight = False
            self.session.is_bot_speaking = False
            self.audio_chunks.clear()  # Clear any remaining chunks
            self.is_sending_audio = False
            self.recent_chunk_hashes.clear()
            self.recent_hash_order.clear()

            # Clear any residual input audio buffer to avoid unintended follow-ups
            try:
                await self.websocket.send(json.dumps({"type": "input_audio_buffer.clear"}))
            except Exception:
                pass

            # Notify frontend that bot finished speaking
            if self.session.websocket:
                await self.session.websocket.send_text(json.dumps({
                    "event": "bot_speaking_stopped",
                    "timestamp": datetime.now().isoformat()
                }))

            # Process any pending requests that came in while bot was speaking
            await self._process_pending_requests()

        elif event_type == "input_audio_buffer.speech_started":
            logger.info("🗣️ User started speaking - OpenAI will handle interruption automatically")
            # Let OpenAI Realtime API handle interruption naturally with server_vad

        elif event_type == "input_audio_buffer.speech_stopped":
            logger.info("User stopped speaking")

        elif event_type == "conversation.item.input_audio_transcription.completed":
            transcript = event.get("transcript", "")
            logger.info(f"User speech transcribed: {transcript}")

        elif event_type == "error":
            error_info = event.get("error", {})
            logger.error(f"OpenAI API error: {error_info}")

    async def _start_sequential_audio_sending(self):
        """Start sequential audio sending to prevent parallel playback"""
        if self.is_sending_audio:
            return  # Already sending

        self.is_sending_audio = True
        logger.info("Starting sequential audio sending")

        try:
            chunk_count = 0
            # Continue until we've processed all chunks AND bot is done speaking
            while True:
                if self.audio_chunks:
                    # Send the next chunk
                    audio_data = self.audio_chunks.pop(0)
                    chunk_count += 1
                    await self._send_audio_to_twilio(audio_data)
                    logger.info(f"Sent audio chunk #{chunk_count}, remaining: {len(self.audio_chunks)}")

                    # Dynamic delay based on conversation flow for natural pacing
                    optimal_delay = self._calculate_optimal_pause(len(audio_data))
                    await asyncio.sleep(optimal_delay)
                elif self.bot_is_speaking:
                    # Wait for more chunks if bot is still speaking
                    await asyncio.sleep(0.01)
                else:
                    # No more chunks and bot is done speaking
                    break

            logger.info(f"Sequential audio sending completed - sent {chunk_count} total chunks")

        except Exception as e:
            logger.error(f"Error in sequential audio sending: {e}")
        finally:
            self.is_sending_audio = False

    async def _send_audio_to_twilio(self, audio_data: str):
        """Send OpenAI audio data to browser for playback"""
        try:
            if self.session.websocket:
                # Send raw base64 audio data to browser for Web Audio API playback
                audio_message = {
                    "event": "bot_audio",
                    "audio_data": audio_data,  # OpenAI sends base64-encoded PCM16 audio
                    "format": "pcm16",
                    "sample_rate": 24000,
                    "timestamp": datetime.now().isoformat()
                }

                await self.session.websocket.send_text(json.dumps(audio_message))

        except Exception as e:
            logger.error(f"Failed to send audio to browser: {e}")
            # Stop sending further chunks to a closed browser connection
            self.audio_chunks.clear()
            self.is_sending_audio = False
            self.bot_is_speaking = False
            self.response_in_flight = False

    async def _handle_barge_in(self):
        """Handle user interruption (barge-in)"""
        try:
            # Send interrupt signal to OpenAI
            interrupt_event = {
                "type": "response.cancel"
            }
            await self.websocket.send(json.dumps(interrupt_event))

            # Clear audio buffers immediately on interruption
            self.bot_is_speaking = False
            self.response_in_flight = False
            self.session.is_bot_speaking = False
            self.audio_chunks.clear()
            self.is_sending_audio = False

            # Clear input buffer to avoid follow-up detections
            try:
                await self.websocket.send(json.dumps({"type": "input_audio_buffer.clear"}))
            except Exception:
                pass

            logger.info("Sent interrupt signal to OpenAI and cleared audio buffers")

        except Exception as e:
            logger.error(f"Failed to handle barge-in: {e}")

    def _calculate_optimal_pause(self, chunk_size: int) -> float:
        """Calculate natural pause based on audio chunk characteristics for ChatGPT-like flow"""
        if chunk_size < 8000:  # Small chunk - quick response
            return 0.01
        elif chunk_size < 15000:  # Medium chunk - normal pace
            return 0.02
        else:  # Large chunk - slight pause for natural rhythm
            return 0.025

    async def send_audio(self, audio_data: bytes):
        """Send user audio to OpenAI Realtime API"""
        try:
            if not self.is_connected:
                logger.warning("Not connected to OpenAI, cannot send audio")
                return

            # Encode audio data for OpenAI
            encoded_audio = base64.b64encode(audio_data).decode('utf-8')
            logger.info(f"🎤 Sending {len(audio_data)} bytes audio to OpenAI")

            # Send audio input buffer append event
            event = {
                "type": "input_audio_buffer.append",
                "audio": encoded_audio
            }

            await self.websocket.send(json.dumps(event))

        except Exception as e:
            logger.error(f"Failed to send audio to OpenAI: {e}")

    async def _process_pending_requests(self):
        """Process any user requests that were queued while bot was speaking"""
        if self.pending_requests:
            logger.info(f"Processing {len(self.pending_requests)} pending requests")

            # Process only the latest request to avoid overwhelming the bot
            latest_request = self.pending_requests[-1]
            self.pending_requests.clear()

            await self._send_user_message(latest_request)

    async def _send_user_message(self, text: str):
        """Send a user message to OpenAI and trigger response"""
        try:
            # If a response is already in-flight, queue and return
            if self.response_in_flight or self.bot_is_speaking:
                self.pending_requests.append(text)
                logger.info(f"Response in flight, queued user request: {text}")
                return

            text_message = {
                "type": "conversation.item.create",
                "item": {
                    "type": "message",
                    "role": "user",
                    "content": [{"type": "input_text", "text": text}]
                }
            }
            await self.websocket.send(json.dumps(text_message))

            # Trigger response generation (ensure audio+text output modalities)
            response_trigger = {
                "type": "response.create",
                "response": {
                    "modalities": ["audio", "text"]
                }
            }
            await self.websocket.send(json.dumps(response_trigger))

            logger.info(f"Sent user message to OpenAI: {text}")

        except Exception as e:
            logger.error(f"Failed to send user message: {e}")

    async def disconnect(self):
        """Disconnect from OpenAI Realtime API"""
        try:
            if self.websocket:
                await self.websocket.close()
                self.is_connected = False
                logger.info("Disconnected from OpenAI Realtime API")
        except Exception as e:
            logger.error(f"Error disconnecting from OpenAI: {e}")

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "Realtime Voice Bot",
        "version": "1.0.0",
        "timestamp": datetime.now().isoformat(),
        "openai_configured": bool(OPENAI_API_KEY),
        "twilio_configured": bool(TWILIO_ACCOUNT_SID and TWILIO_API_KEY_SID)
    }

@app.websocket("/media-stream/{room_name}/{user_identity}")
async def media_stream_handler(websocket: WebSocket, room_name: str, user_identity: str):
    """Handle Twilio Media Stream WebSocket connections"""
    await websocket.accept()
    session_id = f"{room_name}_{user_identity}_{datetime.now().timestamp()}"

    logger.info(f"New media stream connection: {session_id}")

    # Create voice session
    session = VoiceSession(
        session_id=session_id,
        room_name=room_name,
        user_identity=user_identity,
        websocket=websocket,
        created_at=datetime.now()
    )

    # Store session
    active_sessions[session_id] = session

    # Initialize OpenAI client
    openai_client = OpenAIRealtimeClient(session)

    try:
        # Connect to OpenAI Realtime API
        await openai_client.connect()

        # Handle Twilio Media Stream messages
        async for message in websocket.iter_text():
            try:
                data = json.loads(message)
                await _handle_twilio_media_event(data, session, openai_client)

            except json.JSONDecodeError as e:
                logger.error(f"Failed to parse Twilio message: {e}")
            except Exception as e:
                logger.error(f"Error handling Twilio message: {e}")

    except WebSocketDisconnect:
        logger.info(f"Media stream disconnected: {session_id}")
    except Exception as e:
        logger.error(f"Media stream error: {e}")
    finally:
        # Cleanup
        await openai_client.disconnect()
        if session_id in active_sessions:
            del active_sessions[session_id]

async def _handle_twilio_media_event(data: dict, session: VoiceSession, openai_client: OpenAIRealtimeClient):
    """Handle different types of Twilio Media Stream events"""
    event = data.get("event")

    if event == "connected":
        logger.info(f"Twilio Media Stream connected for session {session.session_id}")

    elif event == "start":
        logger.info(f"Media stream started for session {session.session_id}")

    elif event == "media":
        # Receive audio from Twilio and forward to OpenAI
        media = data.get("media", {})
        payload = media.get("payload")

        if payload:
            try:
                # Decode audio from Twilio (base64 -> PCM)
                audio_bytes = base64.b64decode(payload)
                logger.info(f"Received audio data: {len(audio_bytes)} bytes")

                # Always send user audio to OpenAI for interruption detection
                # OpenAI Realtime API handles echo cancellation internally
                await openai_client.send_audio(audio_bytes)

            except Exception as e:
                logger.error(f"Failed to process audio media: {e}")

    elif event == "stop":
        logger.info(f"Media stream stopped for session {session.session_id}")

    # Handle user audio state changes from frontend
    elif event == "user_audio_state":
        enabled = data.get("enabled", False)
        logger.info(f"User audio state changed: {'enabled' if enabled else 'disabled'}")

        # Optional intro greeting on first unmute (disabled by default)
        if VOICE_AUTO_INTRO and enabled and not session.is_bot_speaking:
            if openai_client.is_connected and not getattr(session, 'intro_sent', False):
                try:
                    logger.info("Triggering intro OpenAI response (VOICE_AUTO_INTRO=true)...")
                    test_message = {
                        "type": "conversation.item.create",
                        "item": {
                            "type": "message",
                            "role": "user",
                            "content": [{"type": "input_text", "text": VOICE_INTRO_TEXT}]
                        }
                    }
                    await openai_client.websocket.send(json.dumps(test_message))

                    if not openai_client.response_in_flight and not openai_client.bot_is_speaking:
                        response_trigger = {
                            "type": "response.create",
                            "response": {
                                "modalities": ["audio", "text"]
                            }
                        }
                        await openai_client.websocket.send(json.dumps(response_trigger))

                    session.intro_sent = True
                except Exception as e:
                    logger.error(f"Failed to trigger intro: {e}")

    # Handle user speech text from browser
    elif event == "user_speech_text":
        text = data.get("text", "").strip()
        if text and openai_client.is_connected:
            logger.info(f"Processing user speech text: {text}")

            # CRITICAL FIX: Check if bot is currently speaking
            if openai_client.bot_is_speaking:
                # Queue the request instead of processing immediately
                openai_client.pending_requests.append(text)
                logger.info(f"Bot is speaking, queued user request: {text} (queue size: {len(openai_client.pending_requests)})")
            else:
                # Bot is not speaking, process immediately
                await openai_client._send_user_message(text)

@app.get("/sessions")
async def get_active_sessions():
    """Get list of active voice sessions"""
    return {
        "active_sessions": len(active_sessions),
        "sessions": [
            {
                "session_id": session.session_id,
                "room_name": session.room_name,
                "user_identity": session.user_identity,
                "is_bot_speaking": session.is_bot_speaking,
                "created_at": session.created_at.isoformat() if session.created_at else None
            }
            for session in active_sessions.values()
        ]
    }

@app.post("/sessions/{session_id}/interrupt")
async def interrupt_session(session_id: str):
    """Manually interrupt bot speech in a session"""
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    session = active_sessions[session_id]
    if session.is_bot_speaking:
        # This would trigger the barge-in logic
        session.is_bot_speaking = False
        logger.info(f"Manually interrupted session {session_id}")
        return {"success": True, "message": "Session interrupted"}

    return {"success": False, "message": "Bot was not speaking"}

if __name__ == "__main__":
    # Check required environment variables
    missing_vars = []
    if not OPENAI_API_KEY:
        missing_vars.append("OPENAI_API_KEY")
    if not TWILIO_ACCOUNT_SID:
        missing_vars.append("TWILIO_ACCOUNT_SID")
    if not TWILIO_API_KEY_SID:
        missing_vars.append("TWILIO_API_KEY_SID")
    if not TWILIO_API_KEY_SECRET:
        missing_vars.append("TWILIO_API_KEY_SECRET")

    if missing_vars:
        logger.error(f"Missing required environment variables: {', '.join(missing_vars)}")
        logger.error("Please set these in your .env file")
        exit(1)

    logger.info("Starting Realtime Voice Bot server...")
    logger.info("🤖 OpenAI Realtime API integration enabled")
    logger.info("📞 Twilio Media Streams integration enabled")
    logger.info("🎯 WebRTC-like low-latency voice responses")

    uvicorn.run(
        "realtime_voice_bot:app",
        host="0.0.0.0",
        port=8000,
        log_level="info",
        reload=True
    )