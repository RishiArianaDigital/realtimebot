# 🎯 Twilio AI Interview Bot - Backend Server

Express.js backend server for generating Twilio Video access tokens and handling room events.

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your Twilio credentials
nano .env

# Start development server
npm run dev
```

## 📡 API Endpoints

### 🔐 Generate Access Token
**POST** `/get-token`

Generate JWT access token for Twilio Video room access.

**Request Body:**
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

**Error Response:**
```json
{
  "success": false,
  "error": "Identity is required",
  "code": "MISSING_IDENTITY"
}
```

### ⚡ Health Check
**GET** `/health`

Server health status and configuration.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T08:30:00.000Z",
  "service": "Twilio Video Token Server",
  "version": "1.0.0",
  "credentialsConfigured": true
}
```

### 🏠 List Active Rooms
**GET** `/rooms`

Get list of active Twilio Video rooms.

**Response:**
```json
{
  "success": true,
  "rooms": [
    {
      "sid": "RM1234567890abcdef",
      "uniqueName": "interview-room-123",
      "status": "in-progress",
      "type": "group",
      "duration": 1800,
      "participantCount": 2,
      "createdAt": "2024-01-15T08:00:00.000Z"
    }
  ]
}
```

### 🤖 Connect AI Bot
**POST** `/connect-ai-bot`

Programmatically connect AI bot to a room.

**Request Body:**
```json
{
  "roomName": "interview-room-123"
}
```

**Response:**
```json
{
  "success": true,
  "message": "AI bot connection initiated",
  "roomName": "interview-room-123",
  "botIdentity": "AI-Interview-Bot",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

### 🎣 Webhook Handler
**POST** `/webhook/room-events`

Handle Twilio webhook events for room and participant events.

**Supported Events:**
- `room-created` - Room has been created
- `room-ended` - Room has ended
- `participant-connected` - Someone joined the room
- `participant-disconnected` - Someone left the room
- `recording-started` - Recording began
- `recording-completed` - Recording finished

## 🔧 Environment Variables

Create a `.env` file in the backend directory:

```env
# Required - Get from https://console.twilio.com/
TWILIO_ACCOUNT_SID=your_account_sid_from_console
TWILIO_API_KEY_SID=your_api_key_sid
TWILIO_API_KEY_SECRET=your_api_key_secret

# Optional
PORT=3001
NODE_ENV=development
TWILIO_WEBHOOK_SECRET=your_webhook_secret
```

## 🔐 Security Features

- **Input Sanitization**: Removes invalid characters from identity/room names
- **CORS Protection**: Configured for React frontend
- **JWT Token Security**: Short-lived tokens (1 hour expiration)
- **Environment Variable Protection**: Credentials never exposed to frontend
- **Error Handling**: Comprehensive error responses with codes

## 🤖 OpenAI Integration Ready

### Webhook Event Processing
```javascript
// In webhook handler - ready for AI integration
switch (StatusCallbackEvent) {
  case 'participant-connected':
    // TODO: If first human participant, connect AI bot
    // TODO: Initialize OpenAI conversation context
    break;

  case 'room-created':
    // TODO: Initialize AI bot for this room
    // TODO: Set up OpenAI session
    break;
}
```

### AI Bot Connection
```javascript
// In /connect-ai-bot endpoint
// TODO: IMPLEMENT AI BOT CONNECTION
// const aiBot = new AIInterviewBot(botToken, roomName);
// await aiBot.connect();
// await aiBot.startInterview();
```

### Suggested AI Integration Architecture
```javascript
// Example AI bot structure
class AIInterviewBot {
  constructor(token, roomName) {
    this.token = token;
    this.roomName = roomName;
    this.openai = new OpenAI(process.env.OPENAI_API_KEY);
  }

  async connect() {
    // Connect to Twilio room using token
    this.room = await twilioVideo.connect(this.token);

    // Set up audio processing
    this.setupAudioProcessing();
  }

  setupAudioProcessing() {
    // Process participant audio with OpenAI Whisper
    // Generate responses with GPT-4
    // Convert responses to speech with OpenAI TTS
  }
}
```

## 🔨 Development

### Install Dependencies
```bash
npm install
```

### Start Development Server (with auto-reload)
```bash
npm run dev
```

### Start Production Server
```bash
npm start
```

### Test Token Generation
```bash
curl -X POST http://localhost:3001/get-token \
  -H "Content-Type: application/json" \
  -d '{"identity": "Test User", "roomName": "test-room"}'
```

## 📊 Logging & Monitoring

The server provides detailed logging for:
- Token generation requests with identity/room info
- Webhook event processing
- Error tracking with stack traces
- Connection status and participant counts

Example log output:
```
🚀 Twilio Video Token Server running on port 3001
✅ Twilio credentials configured
✅ Generated token for identity: John-Candidate, room: interview-room-123
📋 Twilio webhook received: participant-connected
👤 Participant joined: John-Candidate in room: interview-room-123
```

## 🚀 Production Deployment

### Heroku
```bash
# Set environment variables
heroku config:set TWILIO_ACCOUNT_SID=your_account_sid
heroku config:set TWILIO_API_KEY_SID=your_api_key_sid
heroku config:set TWILIO_API_KEY_SECRET=your_api_key_secret

# Deploy
git push heroku main
```

### Railway
```bash
# Set environment variables in Railway dashboard
# Deploy via Git connection
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3001
CMD ["npm", "start"]
```

## 🔄 Integration with Frontend

The React frontend automatically connects to this backend for:

1. **Token Generation**: Frontend calls `/get-token` before joining rooms
2. **Room Management**: Backend tracks active rooms and participants
3. **Webhook Processing**: Real-time event handling for AI integration

### Frontend Usage Example:
```javascript
// In TwilioRoom.jsx
const getAccessToken = async (identity, roomName) => {
  const response = await fetch('http://localhost:3001/get-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identity, roomName })
  });

  const data = await response.json();
  return data.token;
};
```

## 🎯 Next Steps for AI Integration

1. **Set up OpenAI API**: Add OpenAI credentials to environment
2. **Implement Audio Processing**: Connect Whisper for speech-to-text
3. **Add GPT Integration**: Process conversations with GPT-4
4. **Implement TTS**: Convert AI responses to speech
5. **Add Real-time Features**: WebSocket for instant AI responses
6. **Set up Webhooks**: Configure Twilio to send events to your server

Ready to power the future of AI interviews! 🤖