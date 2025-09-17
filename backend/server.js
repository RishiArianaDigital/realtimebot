require('dotenv').config();
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const MadaraBot = require('./ai-bot');

const app = express();
const PORT = process.env.PORT || 3001;

// FastAPI server configuration
const FASTAPI_SERVER_URL = process.env.FASTAPI_SERVER_URL || 'http://localhost:8000';

// Middleware
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'], // Allow React dev server
  credentials: true
}));
app.use(express.json());

// ========================
// TWILIO CREDENTIALS - SET IN .env FILE
// ========================
// Get these from https://console.twilio.com/
// 1. Account SID from Dashboard
// 2. Create API Key: Console → Settings → API Keys → Create API Key
// 3. Set these in your .env file
const accountSid = process.env.TWILIO_ACCOUNT_SID || "YOUR_TWILIO_ACCOUNT_SID";
const apiKeySid = process.env.TWILIO_API_KEY_SID || "YOUR_TWILIO_API_KEY_SID";
const apiKeySecret = process.env.TWILIO_API_KEY_SECRET || "YOUR_TWILIO_API_KEY_SECRET";

// Validate credentials
if (accountSid === "YOUR_TWILIO_ACCOUNT_SID" ||
    apiKeySid === "YOUR_TWILIO_API_KEY_SID" ||
    apiKeySecret === "YOUR_TWILIO_API_KEY_SECRET") {
  console.warn('⚠️  WARNING: Please replace placeholder Twilio credentials with actual values');
  console.warn('📋 Set TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, and TWILIO_API_KEY_SECRET in .env file');
  console.warn('🔗 Get credentials from: https://console.twilio.com/');
}

// Initialize Twilio client
const AccessToken = twilio.jwt.AccessToken;
const VideoGrant = AccessToken.VideoGrant;

// Active bots tracking
const activeBots = new Map();

/**
 * Generate Twilio Access Token for Video
 *
 * @param {string} identity - Unique identifier for the participant
 * @param {string} roomName - Name of the video room to join
 * @returns {string} JWT access token for Twilio Video
 */
function generateAccessToken(identity, roomName) {
  try {
    // Create an access token which we will sign and return to the client
    const token = new AccessToken(accountSid, apiKeySid, apiKeySecret, {
      identity: identity,
      // Token expires in 1 hour (3600 seconds)
      ttl: 3600
    });

    // Create a Video grant which enables a client to use Video
    const videoGrant = new VideoGrant({
      room: roomName
    });

    // Add the grant to the token
    token.addGrant(videoGrant);

    // Serialize the token to a JWT string and return it
    return token.toJwt();

  } catch (error) {
    console.error('Error generating access token:', error);
    throw new Error('Failed to generate access token');
  }
}

/**
 * Automatically connect Madara bot to a room when a human participant joins
 * @param {string} roomName - Name of the room to connect bot to
 */
async function connectMadaraBot(roomName) {
  try {
    // Check if bot is already connected to this room
    if (activeBots.has(roomName)) {
      console.log(`🤖 Madara bot already connected to room: ${roomName}`);
      return;
    }

    console.log(`🚀 Auto-connecting Madara bot to room: ${roomName}`);

    // Generate token for the bot
    const botToken = generateAccessToken('Madara-Uchiha', roomName);

    // Create and connect the bot
    const madaraBot = new MadaraBot(botToken, roomName);
    const result = await madaraBot.connect();

    if (result.success) {
      // Store the bot instance
      activeBots.set(roomName, madaraBot);
      console.log(`✅ Madara bot successfully connected to room: ${roomName}`);
    } else {
      console.error(`❌ Failed to connect Madara bot to room: ${roomName}`, result.error);
    }
  } catch (error) {
    console.error(`❌ Error auto-connecting Madara bot to room ${roomName}:`, error);
  }
}

/**
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Twilio Video Token Server',
    version: '1.0.0',
    credentialsConfigured: accountSid !== "YOUR_TWILIO_ACCOUNT_SID",
    voiceServerUrl: FASTAPI_SERVER_URL
  });
});

/**
 * Get voice server configuration
 */
app.get('/voice-config', (req, res) => {
  res.json({
    success: true,
    fastApiServerUrl: FASTAPI_SERVER_URL,
    websocketUrl: FASTAPI_SERVER_URL.replace('http', 'ws'),
    features: {
      realtimeVoice: true,
      openaiIntegration: true,
      bargein: true,
      lowLatency: true
    }
  });
});

/**
 * Generate Twilio Access Token
 *
 * POST /get-token
 * Body: {
 *   identity: string (required) - Unique participant identifier
 *   roomName: string (required) - Room name to join
 * }
 *
 * Returns: {
 *   success: boolean,
 *   token: string,
 *   identity: string,
 *   roomName: string,
 *   expiresAt: string
 * }
 */
app.post('/get-token', (req, res) => {
  try {
    const { identity, roomName } = req.body;

    // Validation
    if (!identity) {
      return res.status(400).json({
        success: false,
        error: 'Identity is required',
        code: 'MISSING_IDENTITY'
      });
    }

    if (!roomName) {
      return res.status(400).json({
        success: false,
        error: 'Room name is required',
        code: 'MISSING_ROOM_NAME'
      });
    }

    // Sanitize inputs
    const sanitizedIdentity = identity.replace(/[^a-zA-Z0-9_-]/g, '');
    const sanitizedRoomName = roomName.replace(/[^a-zA-Z0-9_-]/g, '');

    if (!sanitizedIdentity || !sanitizedRoomName) {
      return res.status(400).json({
        success: false,
        error: 'Identity and room name must contain only alphanumeric characters, hyphens, and underscores',
        code: 'INVALID_CHARACTERS'
      });
    }

    // Check if credentials are configured
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({
        success: false,
        error: 'Twilio credentials not configured',
        code: 'CREDENTIALS_NOT_CONFIGURED',
        message: 'Please set TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, and TWILIO_API_KEY_SECRET in .env file'
      });
    }

    // Generate access token
    const token = generateAccessToken(sanitizedIdentity, sanitizedRoomName);
    const expiresAt = new Date(Date.now() + (60 * 60 * 1000)); // 1 hour from now

    console.log(`✅ Generated token for identity: ${sanitizedIdentity}, room: ${sanitizedRoomName}`);

    res.json({
      success: true,
      token: token,
      identity: sanitizedIdentity,
      roomName: sanitizedRoomName,
      expiresAt: expiresAt.toISOString()
    });

    // DISABLED: Auto-connect Madara bot to the room
    // This was causing multiple voice responses because both the Node.js bot
    // and the browser were connecting to the voice server simultaneously
    // connectMadaraBot(sanitizedRoomName).catch(error => {
    //   console.error('Error connecting Madara bot:', error);
    // });

  } catch (error) {
    console.error('Token generation error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      code: 'TOKEN_GENERATION_FAILED'
    });
  }
});

/**
 * Get available rooms (optional endpoint)
 *
 * GET /rooms
 *
 * Returns list of active rooms
 */
app.get('/rooms', async (req, res) => {
  try {
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({
        success: false,
        error: 'Twilio credentials not configured',
        code: 'CREDENTIALS_NOT_CONFIGURED'
      });
    }

    // Initialize Twilio client for API calls
    const client = twilio(apiKeySid, apiKeySecret, { accountSid: accountSid });

    // Get list of rooms
    const rooms = await client.video.v1.rooms.list({ status: 'in-progress', limit: 50 });

    res.json({
      success: true,
      rooms: rooms.map(room => ({
        sid: room.sid,
        uniqueName: room.uniqueName,
        status: room.status,
        type: room.type,
        duration: room.duration,
        participantCount: room.participantCount || 0,
        createdAt: room.dateCreated
      }))
    });

  } catch (error) {
    console.error('Error fetching rooms:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      code: 'ROOMS_FETCH_FAILED'
    });
  }
});

/**
 * Webhook endpoint for room events (optional)
 *
 * POST /webhook/room-events
 *
 * Handle Twilio room events like participant-connected, participant-disconnected
 */
app.post('/webhook/room-events', (req, res) => {
  try {
    const { StatusCallbackEvent, RoomName, RoomSid, ParticipantIdentity } = req.body;

    console.log('📋 Twilio webhook received:', StatusCallbackEvent);

    // ========================
    // Webhook handling for room events
    // ========================
    // Here you can process Twilio room events:
    // - room-created: Room has been created
    // - room-ended: Room has ended
    // - participant-connected: Someone joined
    // - participant-disconnected: Someone left
    // - recording-started: Recording began
    // - recording-completed: Recording finished

    switch (StatusCallbackEvent) {
      case 'room-created':
        console.log('🏠 Room created:', RoomName, RoomSid);
        break;

      case 'participant-connected':
        console.log('👤 Participant joined:', ParticipantIdentity, 'in room:', RoomName);
        break;

      case 'participant-disconnected':
        console.log('👋 Participant left:', ParticipantIdentity, 'from room:', RoomName);
        break;

      case 'room-ended':
        console.log('🔚 Room ended:', RoomName, RoomSid);
        break;

      case 'recording-started':
        console.log('🎥 Recording started in room:', RoomName);
        break;

      case 'recording-completed':
        console.log('📁 Recording completed for room:', RoomName);
        break;

      default:
        console.log('📨 Unhandled webhook event:', StatusCallbackEvent);
    }

    // Always respond with 200 to acknowledge webhook receipt
    res.status(200).json({ success: true });

  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * Update recording rules for a room by roomName
 * Helper to fetch room by uniqueName and apply rules
 */
async function updateRoomRecordingRulesByName(client, roomName, rules) {
  // Fetch room to get SID
  const room = await client.video.v1.rooms(roomName).fetch();
  // Update recording rules on the room by SID
  const result = await client.video.v1.rooms(room.sid).recordingRules.update({ rules });
  return { room, result };
}

/**
 * Start recording: include all tracks
 */
app.post('/rooms/:roomName/recordings/start', async (req, res) => {
  try {
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({ success: false, error: 'Twilio credentials not configured' });
    }

    const { roomName } = req.params;
    const client = twilio(apiKeySid, apiKeySecret, { accountSid: accountSid });

    const rules = [{ type: 'include', all: true }];
    const { room, result } = await updateRoomRecordingRulesByName(client, roomName, rules);

    console.log(`🎥 Recording started for room ${room.uniqueName} (${room.sid})`);
    res.json({ success: true, roomSid: room.sid, rules: result.rules });
  } catch (error) {
    console.error('Start recording error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Stop recording: exclude all tracks
 */
app.post('/rooms/:roomName/recordings/stop', async (req, res) => {
  try {
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({ success: false, error: 'Twilio credentials not configured' });
    }

    const { roomName } = req.params;
    const client = twilio(apiKeySid, apiKeySecret, { accountSid: accountSid });

    const rules = [{ type: 'exclude', all: true }];
    const { room, result } = await updateRoomRecordingRulesByName(client, roomName, rules);

    console.log(`⏹️ Recording stopped for room ${room.uniqueName} (${room.sid})`);
    res.json({ success: true, roomSid: room.sid, rules: result.rules });
  } catch (error) {
    console.error('Stop recording error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Generic recording rules update endpoint
 */
app.post('/rooms/:roomName/recording-rules', async (req, res) => {
  try {
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({ success: false, error: 'Twilio credentials not configured' });
    }

    const { roomName } = req.params;
    const { rules } = req.body;
    if (!Array.isArray(rules)) {
      return res.status(400).json({ success: false, error: 'rules must be an array' });
    }

    const client = twilio(apiKeySid, apiKeySecret, { accountSid: accountSid });
    const { room, result } = await updateRoomRecordingRulesByName(client, roomName, rules);

    console.log(`📝 Recording rules updated for room ${room.uniqueName} (${room.sid})`);
    res.json({ success: true, roomSid: room.sid, rules: result.rules });
  } catch (error) {
    console.error('Recording rules update error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});


/**
 * Error handling middleware
 */
app.use((error, req, res, next) => {
  console.error('Server error:', error);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
});

/**
 * 404 handler
 */
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    path: req.originalUrl
  });
});

// Start server
app.listen(PORT, () => {
  console.log('🚀 Twilio Video Token Server running on port', PORT);
  console.log('📡 API endpoints:');
  console.log(`   GET  http://localhost:${PORT}/health`);
  console.log(`   POST http://localhost:${PORT}/get-token`);
  console.log(`   GET  http://localhost:${PORT}/rooms`);
  console.log(`   POST http://localhost:${PORT}/webhook/room-events`);
  console.log(`   POST http://localhost:${PORT}/rooms/:roomName/recordings/start`);
  console.log(`   POST http://localhost:${PORT}/rooms/:roomName/recordings/stop`);
  console.log('');

  if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
    console.log('⚠️  SETUP REQUIRED:');
    console.log('   1. Get Twilio credentials from https://console.twilio.com/');
    console.log('   2. Account SID from Dashboard');
    console.log('   3. Create API Key: Console → Settings → API Keys');
    console.log('   4. Set environment variables in .env file:');
    console.log('      TWILIO_ACCOUNT_SID=your_account_sid');
    console.log('      TWILIO_API_KEY_SID=your_api_key_sid');
    console.log('      TWILIO_API_KEY_SECRET=your_api_key_secret');
    console.log('   5. Restart the server');
  } else {
    console.log('✅ Twilio credentials configured');
  }

});

module.exports = app;