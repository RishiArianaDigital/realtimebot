# 🔧 Debug Instructions - Meeting Room & Audio Controls

## Current Issues Fixed
1. ✅ Backend recording errors resolved
2. ✅ Deprecated Twilio API calls updated
3. ✅ Better error handling and logging added

## Steps to Debug Your Meeting Room Issue

### 1. Open Browser Developer Tools
1. Open Chrome/Firefox
2. Press `F12` or `Ctrl+Shift+I` (Windows) / `Cmd+Option+I` (Mac)
3. Go to the **Console** tab
4. Navigate to `http://localhost:3000`

### 2. Test Room Joining
1. Fill in the form:
   - **Your Name**: `Test User`
   - **Room Name**: `debug-room`
2. Click "Join Interview"
3. **Watch the console** for these messages:

**Expected Console Output:**
```
🚀🚀🚀 JOINROOM FUNCTION CALLED! 🚀🚀🚀
🚀 Starting joinRoom function
📊 Current state - identity: Test User, roomName: debug-room, roomState: disconnected
✅ Setting room state to connecting
🎥 Initializing camera and microphone...
✅ Camera track created successfully
✅ Audio track created successfully
✅ Local tracks initialized and stored
🎫 Getting access token...
✅ Access token received
🔄 Attempting to connect to Twilio with token and options...
🎉 Connected to room: debug-room
✅ Room state should now be connected
```

### 3. Check for Permission Issues
If you see these errors, it means browser permissions:

**Permission Denied Error:**
```
❌ Failed to initialize local tracks: NotAllowedError
Camera and microphone access denied. Please allow access and try again.
```

**Fix:** 
- Click the camera/microphone icon in browser address bar
- Allow camera and microphone access
- Refresh the page and try again

### 4. Check Backend Connection
In a separate terminal, test if backend is working:
```bash
curl http://localhost:3001/health
```

Expected response:
```json
{
  "status": "healthy",
  "credentialsConfigured": true
}
```

### 5. Test Token Generation
```bash
curl -X POST http://localhost:3001/get-token \
  -H "Content-Type: application/json" \
  -d '{"identity": "Test User", "roomName": "debug-room"}'
```

Expected response:
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "identity": "Test-User",
  "roomName": "debug-room"
}
```

## What You Should See When Working

### Before Joining Room:
- Join form with name and room name fields
- "Join Interview" button (blue, enabled)

### After Successfully Joining:
- Video grid appears with your camera feed
- Audio/video control buttons at bottom:
  - 🎤 Microphone (mute/unmute)
  - 📹 Camera (on/off)  
  - 💻 Screen share
  - 📞 Leave room (red)
- Transcription section at bottom
- AI bot connection message in chat

### If It's Not Working:

#### Symptom: Button says "Joining Room..." forever
- Check console for errors
- Likely camera/microphone permission issue
- Or backend connection problem

#### Symptom: No video grid appears
- Room connection failed
- Check console for Twilio connection errors
- Verify backend is running

#### Symptom: No audio controls
- Room didn't connect properly
- Check if `roomState` changed to 'connected' in console

## Quick Fix Commands

### Restart Everything:
```bash
# Kill all processes
pkill -f "node server.js"
pkill -f "react-scripts"

# Restart backend
cd backend && npm start

# In new terminal, restart frontend  
npm start
```

### Clear Browser Data:
1. Press `Ctrl+Shift+Delete` (Windows) / `Cmd+Shift+Delete` (Mac)
2. Clear "Cookies and site data" and "Cached images"
3. Refresh page

### Test in Incognito Mode:
- Open incognito/private window
- This bypasses any cached permission settings
- Try joining a room fresh

## Common Error Solutions

### "Camera and microphone access denied"
1. Click address bar camera icon
2. Set to "Allow"
3. Refresh page

### "Failed to join room: 20001"
- Invalid Twilio credentials
- Check backend `.env` file

### "Failed to join room: Network error"
- Backend not running
- Check `http://localhost:3001/health`

### No Video Shows
- Camera permission denied
- Camera being used by another app
- Try closing other video apps (Zoom, Teams, etc.)

## Expected File Structure
```
/Users/rishichowdary/Downloads/Zoom_Website/
├── backend/
│   ├── .env (with Twilio credentials)
│   ├── server.js
│   └── ai-bot.js
├── src/
│   ├── App.jsx
│   └── components/
│       └── TwilioRoom.jsx
└── package.json
```

## Next Steps
1. Try the debugging steps above
2. Share the console output if you see errors
3. Let me know which specific step fails

The fixes are in place - now we need to identify where the connection is failing!
