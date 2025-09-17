# OpenAI Realtime Voice Bot Integration

This implementation extends your existing React + Twilio Video site with **real-time voice capabilities** using **OpenAI Realtime API** via **WebRTC**, implemented with **FastAPI (Python)** as the server bridge.

## 🎯 **Overview**

The system now includes:
- **Frontend**: React app with Twilio Video and voice server integration
- **Backend**: Node.js server for Twilio token generation and enhanced bot management
- **FastAPI Voice Server**: Python server for OpenAI Realtime API integration via WebSocket

## 🏗️ **Architecture**

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   React Client  │    │   Node.js       │    │   FastAPI       │
│   (Port 3000)   │◄──►│   Server        │    │   Server        │
│                 │    │   (Port 3001)   │    │   (Port 8000)   │
│ • Video UI      │    │ • Token Gen     │    │ • OpenAI API    │
│ • Voice Status  │    │ • Bot Mgmt      │    │ • WebSocket     │
│ • WebSocket     │    │ • Voice Config  │    │ • Audio Stream  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │ Twilio Video API      │ Token Management      │ OpenAI Realtime
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Twilio Video   │    │  Enhanced Bot   │    │   OpenAI        │
│   Rooms         │    │  with Voice     │    │   Realtime API  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🚀 **Quick Start**

### **Prerequisites**
- Node.js 16+
- Python 3.8+
- Twilio account with Video API enabled
- OpenAI API key with Realtime API access

### **1. Environment Setup**
```bash
# Copy environment template
cp backend/.env.example backend/.env

# Edit .env with your credentials
nano backend/.env
```

Required environment variables:
```env
# Twilio (from console.twilio.com)
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_API_KEY_SID=your_api_key_sid
TWILIO_API_KEY_SECRET=your_api_key_secret

# OpenAI (from platform.openai.com)
OPENAI_API_KEY=sk-proj-your_openai_key
```

### **2. Install Dependencies**
```bash
# Install Node.js dependencies
cd backend
npm install

# Install Python dependencies
pip3 install -r requirements.txt

# Install React dependencies
cd ..
npm install
```

### **3. Start All Services**

**Option A - Use startup script:**
```bash
./start_servers.sh
```

**Option B - Start individually:**
```bash
# Terminal 1: FastAPI Server
cd backend
python3 realtime_voice_bot.py

# Terminal 2: Node.js Server
cd backend
node server.js

# Terminal 3: React Frontend
npm start
```

## 🎤 **Features**

### **Real-time Speech Recognition**
- Browser-based speech recognition
- Live transcription display
- Start/stop controls
- Clear transcription history

### **OpenAI Realtime Integration**
- WebRTC connection to OpenAI
- Low-latency audio streaming
- Voice activity detection
- Turn-based conversation

### **Smart Bot Behavior**
- Auto-joins when humans join rooms
- Only speaks when GPT responds
- No self-interruption
- Natural conversation flow

## 🎮 **How to Use**

### **1. Join a Meeting**
1. Open the React app (http://localhost:3000)
2. Enter your name and room number
3. Click "Join Meeting"
4. Audio starts **muted** for privacy

### **2. Test Speech Recognition**
1. Click the **green microphone** (🎙️) in the bottom panel
2. Speak clearly into your microphone
3. Watch your words appear in real-time
4. Click the **red microphone** (🎤) to stop

### **3. Interact with AI Bot**
1. The **Madara-Uchiha** bot joins automatically
2. Check the **AI status indicator** in the header:
   - 🟢 **AI Active**: Connected and ready
   - 🟡 **AI Connecting**: Establishing connection
   - 🔴 **AI Error**: Connection issues
   - ⚪ **AI Offline**: Bridge server not running

## 🔧 **API Endpoints**

### **Main Server (Port 3001)**
- `GET /health` - Server health check
- `POST /get-token` - Generate Twilio access token
- `GET /rooms` - List active rooms
- `POST /webhook/room-events` - Handle room events

### **OpenAI Bridge (Port 3003)**
- `GET /health` - Bridge health and OpenAI connection status

## 🛠️ **Development**

### **Running in Development Mode**
```bash
# Backend with auto-restart
cd backend
npm run dev:all

# Frontend with hot reload
cd ..
npm start
```

### **Testing Individual Components**
```bash
# Test Twilio server only
cd backend && npm run start

# Test OpenAI bridge only
cd backend && npm run start:bridge

# Test React app only
npm start
```

## 🔍 **Troubleshooting**

### **OpenAI Bridge Connection Issues**
```bash
# Check if bridge is running
curl http://localhost:3003/health

# Check OpenAI API key
echo $OPENAI_API_KEY

# Restart bridge
cd backend && npm run start:bridge
```

### **Twilio Connection Issues**
```bash
# Check Twilio credentials
curl http://localhost:3001/health

# Verify environment variables
cat .env | grep TWILIO
```

### **React App Issues**
```bash
# Clear cache and restart
rm -rf node_modules/.cache && npm start

# Check browser console for errors
# Open DevTools → Console tab
```

### **Common Errors**

#### **"AI Bot connection failed: Endpoint not found"**
- OpenAI bridge server (port 3003) is not running
- Start with: `cd backend && npm run start:bridge`

#### **"Failed to connect to Twilio"**
- Check Twilio credentials in `.env`
- Verify account has Video API enabled

#### **"Speech recognition not supported"**
- Use Chrome or Edge browser
- Check microphone permissions

## 📋 **Current Implementation Status**

### ✅ **Completed**
- [x] React UI with Twilio Video integration
- [x] Speech recognition with live transcription
- [x] OpenAI bridge server architecture
- [x] Bot auto-join functionality
- [x] Connection status indicators
- [x] Privacy-focused audio controls

### 🔄 **In Progress**
- [ ] Full WebRTC audio streaming (currently simulated)
- [ ] Real-time audio forwarding between Twilio ↔ OpenAI
- [ ] Voice activity detection for turn-taking

### 📅 **Future Enhancements**
- [ ] WebRTC peer connection for ultra-low latency
- [ ] Audio format optimization (PCM16)
- [ ] Advanced conversation management
- [ ] Multiple bot personalities
- [ ] Recording and analytics

## 🤝 **Contributing**

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 **License**

This project is licensed under the MIT License.

## 🆘 **Support**

For issues or questions:
1. Check the troubleshooting section above
2. Review browser console for errors
3. Check server logs for backend issues
4. Create an issue on GitHub with:
   - Error messages
   - Browser/OS information
   - Steps to reproduce

---

**🎯 Ready to test?** Start with `cd backend && npm run start:all` then open http://localhost:3000!
