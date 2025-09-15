# 🚀 Twilio AI Interview Bot Integration Setup Guide

Complete setup guide for integrating Twilio Programmable Video with your AI Interview Platform.

## 📋 Prerequisites

1. **Twilio Account**: Sign up at [https://console.twilio.com/](https://console.twilio.com/)
2. **Node.js**: Version 16 or higher
3. **React**: Version 18 or higher
4. **Browser**: Chrome, Firefox, or Safari (WebRTC support required)

## 🔧 Setup Instructions

### Step 1: Create Twilio Account & Get Credentials

1. **Sign up for Twilio**: Go to [https://console.twilio.com/](https://console.twilio.com/)
2. **Get Account SID**:
   - From your Console Dashboard, copy your **Account SID**
3. **Create API Key**:
   - Navigate to **Settings** → **API Keys**
   - Click **Create API Key**
   - Choose **Standard** key type
   - Copy the **SID** and **Secret** (you'll only see the secret once!)

### Step 2: Configure Backend

1. Navigate to backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create environment file:
   ```bash
   cp .env.example .env
   ```

4. Edit `.env` with your Twilio credentials:
   ```env
   TWILIO_ACCOUNT_SID=your_account_sid_from_console
   TWILIO_API_KEY_SID=your_api_key_sid
   TWILIO_API_KEY_SECRET=your_api_key_secret
   PORT=3001
   NODE_ENV=development
   ```

5. Start the backend server:
   ```bash
   npm run dev
   ```

   ✅ **Success Output:**
   ```
   🚀 Twilio Video Token Server running on port 3001
   ✅ Twilio credentials configured
   🤖 Ready for AI Interview Bot integration
   ```

### Step 3: Configure Frontend

1. In the main project directory, install Twilio SDK:
   ```bash
   npm install
   ```

2. Start the React development server:
   ```bash
   npm start
   ```

3. Open [http://localhost:3000](http://localhost:3000)

### Step 4: Test the Integration

1. **Join a Room**:
   - Enter your name (e.g., "John Candidate")
   - Enter room name (e.g., "interview-room-123")
   - Click "Join Interview"

2. **Test Multiple Participants**:
   - Open a new browser tab/window
   - Join the same room with different identity (e.g., "AI Interview Bot")
   - You should see both video feeds

3. **Test Controls**:
   - Mute/unmute audio
   - Turn camera on/off
   - Share screen (if supported)
   - Leave room

## 🎯 **UI Behavior Overview**

### **Before Joining Room:**
```
┌─────────────────────────────────────────────────────────┐
│ 🎯 Interview Platform                    [Ready to Start] │
├─────────────────────────────────────────────────────────┤
│ Welcome to your virtual interview platform.             │
│ Join the video room below to begin your live interview. │
│                                                         │
│ ┌─ Join Interview Room ─────────────────────────────────┐ │
│ │  Your Name:    [________________]                     │ │
│ │  Room Name:    [________________]                     │ │
│ │               [Join Interview]                        │ │
│ └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

### **After Joining Room:**
```
┌─────────────────────────────────────────────────────────┐
│ Interview Room: interview-room-123        👥 2 participants │
├─────────────────────────────────────────────────────────┤
│ ┌─────────────────┐ ┌─────────────────┐                │
│ │   [Your Video]   │ │ [AI Bot Video]  │                │
│ │   John (You)     │ │ AI Bot 🤖      │                │
│ └─────────────────┘ └─────────────────┘                │
│                                                         │
│ 🎥 Live Interview Question              [Video Active]   │
│ Great! I can see you in the video...                    │
│                                                         │
│ ┌─ Live Coding Environment ─────────────────────────────┐ │
│ │  [Code Editor with syntax highlighting]              │ │
│ └─────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────┘
```

## 🎮 **API Endpoints**

### **Backend Server (http://localhost:3001)**

#### **POST /get-token**
Generate access token for joining room.

**Request:**
```json
{
  "identity": "John Candidate",
  "roomName": "interview-room-123"
}
```

**Response:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "identity": "John-Candidate",
  "roomName": "interview-room-123",
  "expiresAt": "2024-01-15T10:30:00.000Z"
}
```

#### **GET /health**
Server health check.

#### **GET /rooms**
List active rooms (optional).

#### **POST /connect-ai-bot**
Connect AI bot to room programmatically.

## 🤖 **OpenAI Integration Points**

The codebase is prepared for OpenAI integration with marked placeholders:

### **1. Audio Processing (TwilioRoom.jsx:attachTrack)**
```javascript
// TODO: AI INTEGRATION POINT - AUDIO PROCESSING
// This is where you can inject AI audio processing:
// 1. Get audio stream from track
// 2. Send to OpenAI Whisper for speech-to-text
// 3. Process conversation in real-time
// 4. Generate AI responses

const mediaStream = track.mediaStreamTrack;
// processAudioWithAI(mediaStream, participantSid);
```

### **2. Participant Events (TwilioRoom.jsx:addParticipant)**
```javascript
// TODO: AI INTEGRATION POINT
// When a participant joins:
// if (participant.identity === 'AI-Interview-Bot') {
//   initializeAIBot(participant);
// } else {
//   setupAudioAnalysis(participant);
// }
```

### **3. Webhook Processing (server.js:webhook)**
```javascript
// TODO: IMPLEMENT WEBHOOK HANDLING FOR AI INTEGRATION
// - When participant joins → trigger AI bot to join
// - When recording starts → begin AI analysis
// - When participant speaks → process audio with OpenAI
```

### **4. AI Bot Connection (server.js:connect-ai-bot)**
```javascript
// TODO: IMPLEMENT AI BOT CONNECTION
// const aiBot = new AIInterviewBot(botToken, roomName);
// await aiBot.connect();
// await aiBot.startInterview();
```

## 🔧 **Development & Testing**

### **Local Development**
```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
npm start

# Terminal 3 - Test multiple participants
# Open multiple browser tabs with different identities
```

### **Testing Checklist**
- [ ] Backend server starts successfully
- [ ] Frontend connects to backend
- [ ] Can join video rooms
- [ ] Video/audio tracks work
- [ ] Participant join/leave events work
- [ ] Media controls (mute/unmute) work
- [ ] Screen sharing works
- [ ] Room disconnection works properly
- [ ] Multiple participants can join same room

### **Production Deployment**

#### **Backend (Heroku/Railway/DigitalOcean)**
```bash
# Set environment variables
export TWILIO_ACCOUNT_SID=your_account_sid
export TWILIO_API_KEY_SID=your_api_key_sid
export TWILIO_API_KEY_SECRET=your_api_key_secret
export NODE_ENV=production
```

#### **Frontend (Vercel/Netlify)**
- Update API endpoint from `localhost:3001` to your deployed backend URL
- Ensure CORS is configured for your frontend domain

## 🚨 **Troubleshooting**

### **Common Issues:**

#### **1. "Twilio credentials not configured"**
- Ensure `.env` file exists in backend directory
- Check that all three credentials are set correctly
- Restart backend server after updating `.env`

#### **2. "Failed to join room"**
- Check browser console for detailed errors
- Ensure camera/microphone permissions are granted
- Try a different room name
- Check network connectivity

#### **3. "Cannot connect to backend"**
- Ensure backend is running on port 3001
- Check CORS configuration
- Verify frontend is making requests to correct URL

#### **4. Video/Audio not working**
- Grant camera/microphone permissions in browser
- Check if other applications are using camera/microphone
- Try refreshing the page
- Test in different browser

### **Debug Mode:**
```javascript
// Add to TwilioRoom.jsx for detailed logging
window.TwilioVideo = require('twilio-video');
window.TwilioVideo.Logger.setLevel('debug');
```

## 📚 **Useful Links**

- [Twilio Video Documentation](https://www.twilio.com/docs/video)
- [Twilio Console](https://console.twilio.com/)
- [React Twilio Video Guide](https://www.twilio.com/docs/video/javascript/v2/getting-started)
- [WebRTC Troubleshooting](https://webrtchacks.com/webrtc-debugging/)

## 🎉 **Next Steps**

1. **Test Basic Video Calls**: Get comfortable with joining/leaving rooms
2. **Connect AI Bot**: Use `/connect-ai-bot` endpoint to add AI participant
3. **Integrate OpenAI**: Add speech-to-text and intelligent responses
4. **Add Recording**: Implement conversation recording and analysis
5. **Deploy to Production**: Set up hosting and domain configuration

## 📞 **Support**

If you encounter issues:
1. Check browser console for error messages
2. Review server logs in terminal
3. Ensure all credentials are correctly configured
4. Test with a simple two-person room first
5. Verify WebRTC support in your browser

Ready to build the future of AI-powered interviews! 🚀