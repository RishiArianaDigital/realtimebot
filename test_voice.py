#!/usr/bin/env python3
import asyncio
import websockets
import json

async def test_voice_response():
    uri = "ws://localhost:8000/media-stream/test_room/test_user"

    try:
        async with websockets.connect(uri) as websocket:
            print("✅ Connected to backend WebSocket")

            # Send a test speech text message
            test_message = {
                "event": "user_speech_text",
                "text": "hi"
            }

            await websocket.send(json.dumps(test_message))
            print("Sent message: hi")

            # Listen for responses
            audio_received = False
            for i in range(15):  # Wait up to 15 seconds
                try:
                    response = await asyncio.wait_for(websocket.recv(), timeout=1.0)
                    data = json.loads(response)
                    print(f"Response {i+1}: {data.get('event', 'unknown')}")

                    if data.get("event") == "bot_audio":
                        audio_data = data.get("audio_data", "")
                        print(f"✅ Got bot audio response! Length: {len(audio_data)} chars")
                        audio_received = True
                        break

                except asyncio.TimeoutError:
                    continue

            return audio_received

    except Exception as e:
        print(f"❌ Error: {e}")
        return False

if __name__ == "__main__":
    result = asyncio.run(test_voice_response())
    if result:
        print("🎉 SUCCESS: Voice response system is working!")
    else:
        print("❌ No audio response received")