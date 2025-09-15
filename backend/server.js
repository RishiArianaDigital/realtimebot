require('dotenv').config();
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');

const app = express();
const PORT = process.env.PORT || 3001;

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
 * Health check endpoint
 */
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Twilio Video Token Server',
    version: '1.0.0',
    credentialsConfigured: accountSid !== "YOUR_TWILIO_ACCOUNT_SID"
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
    const rooms = await client.video.rooms.list({ status: 'in-progress', limit: 50 });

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
    // TODO: IMPLEMENT WEBHOOK HANDLING FOR AI INTEGRATION
    // ========================
    // Here you can process Twilio room events:
    // - room-created: Room has been created
    // - room-ended: Room has ended
    // - participant-connected: Someone joined
    // - participant-disconnected: Someone left
    // - recording-started: Recording began
    // - recording-completed: Recording finished
    //
    // Example AI Integration:
    // - When participant joins → trigger AI bot to join
    // - When recording starts → begin AI analysis
    // - When participant speaks → process audio with OpenAI

    switch (StatusCallbackEvent) {
      case 'room-created':
        console.log('🏠 Room created:', RoomName, RoomSid);
        // TODO: Initialize AI bot for this room
        break;

      case 'participant-connected':
        console.log('👤 Participant joined:', ParticipantIdentity, 'in room:', RoomName);
        // TODO: If this is the first human participant, connect AI bot
        // TODO: Update participant count for AI context
        break;

      case 'participant-disconnected':
        console.log('👋 Participant left:', ParticipantIdentity, 'from room:', RoomName);
        // TODO: If all humans left, disconnect AI bot
        break;

      case 'room-ended':
        console.log('🔚 Room ended:', RoomName, RoomSid);
        // TODO: Save AI analysis results
        // TODO: Generate interview summary
        break;

      case 'recording-started':
        console.log('🎥 Recording started in room:', RoomName);
        // TODO: Begin AI audio/video analysis
        break;

      case 'recording-completed':
        console.log('📁 Recording completed for room:', RoomName);
        // TODO: Process recorded content with AI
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
 * Create or connect to a room programmatically (for AI bot)
 *
 * POST /connect-ai-bot
 * Body: {
 *   roomName: string (required)
 * }
 *
 * This endpoint can be used to programmatically connect an AI bot
 */
app.post('/connect-ai-bot', async (req, res) => {
  try {
    const { roomName } = req.body;

    if (!roomName) {
      return res.status(400).json({
        success: false,
        error: 'Room name is required',
        code: 'MISSING_ROOM_NAME'
      });
    }

    // Generate token for AI bot
    const aiIdentity = 'Madara Uchiha';
    const botToken = generateAccessToken(aiIdentity, roomName);

    console.log(`🤖 Generated AI bot token for room: ${roomName}`);

    // TODO: IMPLEMENT AI BOT CONNECTION
    // ========================
    // Here you would:
    // 1. Use the botToken to connect AI bot to the room
    // 2. Initialize OpenAI for audio processing
    // 3. Set up real-time audio/video analysis
    // 4. Begin AI interview conversation
    //
    // Example:
    // const aiBot = new AIInterviewBot(botToken, roomName);
    // await aiBot.connect();
    // await aiBot.startInterview();

    res.json({
      success: true,
      message: 'AI bot connection initiated',
      roomName: roomName,
      botIdentity: 'Madara Uchiha',
      token: botToken
    });

  } catch (error) {
    console.error('AI bot connection error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      code: 'AI_BOT_CONNECTION_FAILED'
    });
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
  console.log(`   POST http://localhost:${PORT}/connect-ai-bot`);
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

  console.log('');
  console.log('🤖 Ready for AI Interview Bot integration');
  console.log('💡 OpenAI integration points marked in code');
});

module.exports = app;