require('dotenv').config();
const express = require('express');
const cors = require('cors');
const twilio = require('twilio');
const MadaraBot = require('./ai-bot');
const TwilioOpenAIBot = require('./twilio-openai-bot');
const TwilioOpenAIRealtimeBot = require('./twilio-openai-realtime-bot');
const FreeOpenRouterBot = require('./free-openrouter-bot');

const app = express();
const PORT = process.env.PORT || 3002;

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

// OpenAI Configuration
const openaiApiKey = process.env.OPENAI_API_KEY || "YOUR_OPENAI_API_KEY";

// OpenRouter Configuration
const openRouterApiKey = process.env.OPENROUTER_API_KEY || "YOUR_OPENROUTER_API_KEY";

// Validate credentials
if (accountSid === "YOUR_TWILIO_ACCOUNT_SID" ||
    apiKeySid === "YOUR_TWILIO_API_KEY_SID" ||
    apiKeySecret === "YOUR_TWILIO_API_KEY_SECRET") {
  console.warn('⚠️  WARNING: Please replace placeholder Twilio credentials with actual values');
  console.warn('📋 Set TWILIO_ACCOUNT_SID, TWILIO_API_KEY_SID, and TWILIO_API_KEY_SECRET in .env file');
  console.warn('🔗 Get credentials from: https://console.twilio.com/');
}

if (openaiApiKey === "YOUR_OPENAI_API_KEY") {
  console.warn('⚠️  WARNING: Please set OPENAI_API_KEY in .env file for TTS');
  console.warn('🔗 Get API key from: https://platform.openai.com/api-keys');
}

if (openRouterApiKey === "YOUR_OPENROUTER_API_KEY") {
  console.warn('⚠️  WARNING: Please set OPENROUTER_API_KEY in .env file for free LLM');
  console.warn('🔗 Get API key from: https://openrouter.ai/keys');
}

// Initialize Twilio client
const AccessToken = twilio.jwt.AccessToken;
const VideoGrant = AccessToken.VideoGrant;

// Store active AI bots
const activeBots = new Map();

// Helper function to get capabilities based on pipeline type
function getCapabilitiesForPipeline(pipelineType) {
  switch (pipelineType) {
    case 'FREE':
      return [
        'FREE Pipeline: Whisper STT → OpenRouter LLM → TTS',
        'OpenRouter free models (deepseek-r1:free)',
        'Real-time audio transcription with Whisper',
        'Text-to-speech AI responses',
        'Madara Uchiha interviewer personality',
        'Cost: $0 for LLM processing'
      ];
    case 'PREMIUM':
      return [
        'PREMIUM Pipeline: GPT-4o Realtime (direct audio)',
        'Real-time voice conversations',
        'Ultra-low latency audio processing',
        'Advanced conversation analysis',
        'Premium voice quality',
        'Cost: Higher but better performance'
      ];
    case 'BASIC':
    default:
      return [
        'BASIC Pipeline: Pre-programmed responses',
        'Simple text-based interactions',
        'Interview question patterns',
        'Basic conversation flow',
        'Cost: $0 total'
      ];
  }
}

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
 * This endpoint connects the Madara Uchiha AI bot to a Twilio room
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

    // Check if credentials are configured
    if (accountSid === "YOUR_TWILIO_ACCOUNT_SID") {
      return res.status(500).json({
        success: false,
        error: 'Twilio credentials not configured',
        code: 'CREDENTIALS_NOT_CONFIGURED'
      });
    }

    // Generate token for AI bot
    const aiIdentity = 'Madara-Uchiha';
    const botToken = generateAccessToken(aiIdentity, roomName);

    console.log(`🤖 Generated AI bot token for room: ${roomName}`);

    // Initialize Twilio client for creating room and participant
    const client = twilio(apiKeySid, apiKeySecret, { accountSid: accountSid });

    try {
      // First, ensure the room exists
      let room;
      try {
        room = await client.video.v1.rooms(roomName).fetch();
        console.log(`📺 Room ${roomName} already exists`);
      } catch (error) {
        if (error.code === 20404) {
          // Room doesn't exist, create it
          room = await client.video.v1.rooms.create({
            uniqueName: roomName,
            type: 'group'
          });
          console.log(`📺 Created new room: ${roomName}`);
        } else {
          throw error;
        }
      }

      // Check if AI bot is already in the room
      const participants = await client.video.v1.rooms(roomName).participants.list();
      const existingBot = participants.find(p => p.identity === aiIdentity);
      
      if (existingBot) {
        console.log(`🤖 Madara Uchiha already in room ${roomName}`);
        return res.json({
          success: true,
          message: 'AI bot already connected',
          roomName: roomName,
          roomSid: room.sid,
          botIdentity: aiIdentity,
          botStatus: 'already_connected',
          token: botToken
        });
      }

      // Note: Recording will be handled by room-level settings or manual start
      // Removing automatic recording creation as it's causing API errors
      console.log(`📺 Room ${roomName} created successfully. Recording can be started manually if needed.`);

      // =============================================
      // AI BOT PIPELINE SELECTION
      // =============================================
      // Choose between different AI processing pipelines:
      //
      // A) FREE PIPELINE: Whisper → OpenRouter free model → TTS
      //    - Uses OpenRouter free models (deepseek-r1:free, etc.)
      //    - Speech-to-text with Whisper
      //    - Text-to-speech for responses
      //    - Cost: $0 for LLM, small cost for Whisper/TTS
      //
      // B) PREMIUM PIPELINE: GPT-4o Realtime (direct audio in/out)
      //    - Direct audio streaming to/from GPT-4o Realtime
      //    - No intermediate STT/TTS steps
      //    - Cost: Higher, but better latency and quality
      //
      // C) BASIC PIPELINE: Simple text-based responses
      //    - No AI processing, pre-programmed responses
      //    - Cost: $0

      const useFreePipeline = openRouterApiKey !== "YOUR_OPENROUTER_API_KEY";
      const usePremiumPipeline = openaiApiKey !== "YOUR_OPENAI_API_KEY"; // Enable OpenAI GPT-4o pipeline
      const useRealtimePipeline = openaiApiKey !== "YOUR_OPENAI_API_KEY"; // Use WebSocket Realtime for fastest responses
      const useBasicPipeline = !useFreePipeline && !usePremiumPipeline;

      let madaraBot;
      let pipelineType = 'BASIC';

      if (useRealtimePipeline) {
        console.log('⚡ Using REALTIME pipeline: GPT-4o WebSocket for ultra-fast responses');
        madaraBot = new TwilioOpenAIRealtimeBot(botToken, roomName, openaiApiKey);
        pipelineType = 'REALTIME';
      } else if (usePremiumPipeline) {
        console.log('🚀 Using PREMIUM pipeline: GPT-4o with concise responses');
        madaraBot = new TwilioOpenAIBot(botToken, roomName, openaiApiKey);
        pipelineType = 'PREMIUM';
      } else if (useFreePipeline) {
        console.log('🔄 Using FREE pipeline: Whisper → OpenRouter → TTS');
        madaraBot = new FreeOpenRouterBot(botToken, roomName, {
          openRouterApiKey,
          openaiApiKey, // For TTS fallback
          model: 'deepseek/deepseek-r1:free' // DeepSeek R1 free model
        });
        pipelineType = 'FREE';
      } else {
        console.log('⚡ Using BASIC pipeline: Simple text responses');
        madaraBot = new MadaraBot(botToken, roomName);
        pipelineType = 'BASIC';
      }

      try {
        const connectionResult = await madaraBot.connect();
        
        // Store the bot instance
        activeBots.set(roomName, madaraBot);
        
        console.log(`✅ Madara Uchiha successfully connected to room: ${roomName}`);
        
        res.json({
          success: true,
          message: 'Madara Uchiha AI bot connected successfully',
          roomName: roomName,
          roomSid: room.sid,
          botIdentity: aiIdentity,
          botStatus: 'connected',
          connectionResult: connectionResult,
          capabilities: getCapabilitiesForPipeline(pipelineType),
          pipeline: pipelineType
        });
        
      } catch (botConnectionError) {
        console.error('Failed to connect AI bot:', botConnectionError);
        
        res.json({
          success: true,
          message: 'AI bot token generated but connection failed',
          roomName: roomName,
          roomSid: room.sid,
          botIdentity: aiIdentity,
          botStatus: 'connection_failed',
          token: botToken,
          error: botConnectionError.message,
          fallbackNote: 'Room recording is still active. Bot can be connected manually using the provided token.'
        });
      }

    } catch (twilioError) {
      console.error('Twilio API error:', twilioError);
      throw new Error(`Twilio operation failed: ${twilioError.message}`);
    }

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
 * Get AI bot status for a room
 *
 * GET /ai-bot-status/:roomName
 */
app.get('/ai-bot-status/:roomName', (req, res) => {
  try {
    const { roomName } = req.params;
    const bot = activeBots.get(roomName);
    
    if (!bot) {
      return res.json({
        success: true,
        roomName: roomName,
        botStatus: 'not_connected',
        isConnected: false
      });
    }
    
    const analysis = bot.getConversationAnalysis();
    
    res.json({
      success: true,
      roomName: roomName,
      botStatus: bot.isConnected ? 'connected' : 'disconnected',
      isConnected: bot.isConnected,
      botIdentity: bot.identity,
      analysis: analysis
    });
    
  } catch (error) {
    console.error('Error getting bot status:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Disconnect AI bot from room
 *
 * POST /disconnect-ai-bot
 * Body: { roomName: string }
 */
app.post('/disconnect-ai-bot', (req, res) => {
  try {
    const { roomName } = req.body;
    
    if (!roomName) {
      return res.status(400).json({
        success: false,
        error: 'Room name is required'
      });
    }
    
    const bot = activeBots.get(roomName);
    
    if (!bot) {
      return res.json({
        success: true,
        message: 'No AI bot was connected to this room',
        roomName: roomName
      });
    }
    
    bot.disconnect();
    activeBots.delete(roomName);
    
    console.log(`🤖 Madara Uchiha disconnected from room: ${roomName}`);
    
    res.json({
      success: true,
      message: 'AI bot disconnected successfully',
      roomName: roomName
    });
    
  } catch (error) {
    console.error('Error disconnecting bot:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Process audio transcription with OpenAI
 *
 * POST /process-audio
 * Body: {
 *   roomName: string,
 *   transcription: string,
 *   participantName: string
 * }
 */
app.post('/process-audio', async (req, res) => {
  try {
    const { roomName, transcription, participantName } = req.body;

    if (!roomName || !transcription) {
      return res.status(400).json({
        success: false,
        error: 'Room name and transcription are required'
      });
    }

    const bot = activeBots.get(roomName);

    if (!bot) {
      return res.status(404).json({
        success: false,
        error: 'No AI bot found for this room',
        roomName: roomName
      });
    }

    // Check if bot has OpenAI capabilities
    if (typeof bot.processAudioTranscription !== 'function') {
      return res.json({
        success: true,
        message: 'Basic bot connected - OpenAI processing not available',
        roomName: roomName
      });
    }

    // Process with OpenAI
    const aiResponse = await bot.processAudioTranscription(transcription, participantName || 'Participant');

    if (aiResponse) {
      res.json({
        success: true,
        roomName: roomName,
        aiResponse: {
          text: aiResponse.text,
          audio: aiResponse.audio,
          timestamp: aiResponse.timestamp
        },
        conversationLength: bot.conversationHistory ? bot.conversationHistory.length : 0
      });
    } else {
      res.json({
        success: true,
        roomName: roomName,
        message: 'Audio processed but no response generated'
      });
    }

  } catch (error) {
    console.error('Error processing audio:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * Get conversation analysis for a room
 *
 * GET /conversation-analysis/:roomName
 */
app.get('/conversation-analysis/:roomName', (req, res) => {
  try {
    const { roomName } = req.params;
    const bot = activeBots.get(roomName);
    
    if (!bot) {
      return res.status(404).json({
        success: false,
        error: 'No AI bot found for this room',
        roomName: roomName
      });
    }
    
    const analysis = bot.getConversationAnalysis();
    
    res.json({
      success: true,
      roomName: roomName,
      analysis: analysis,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error getting conversation analysis:', error);
    res.status(500).json({
      success: false,
      error: error.message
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
  console.log(`   POST http://localhost:${PORT}/process-audio`);
  console.log(`   GET  http://localhost:${PORT}/ai-bot-status/:roomName`);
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

  // Pipeline status
  if (openRouterApiKey !== "YOUR_OPENROUTER_API_KEY") {
    console.log('✅ FREE Pipeline enabled: Whisper → OpenRouter → TTS');
    console.log('🔄 Using OpenRouter free models (deepseek-r1:free)');
  } else if (openaiApiKey !== "YOUR_OPENAI_API_KEY") {
    console.log('⚠️  OpenAI configured but OpenRouter recommended for free usage');
    console.log('💡 Add OPENROUTER_API_KEY for $0 LLM processing');
  } else {
    console.log('⚠️  Setup required for AI features:');
    console.log('   🔄 FREE: Get OpenRouter key → https://openrouter.ai/keys');
    console.log('   💰 PREMIUM: Get OpenAI key → https://platform.openai.com/api-keys');
  }

  console.log('');
  console.log('🤖 AI Interview Bot Pipelines Available:');
  console.log('   🔄 FREE: Whisper STT → OpenRouter LLM → TTS ($0 for LLM)');
  console.log('   🚀 PREMIUM: GPT-4o Realtime (direct audio, higher cost)');
  console.log('   ⚡ BASIC: Simple responses (no AI, $0 total)');
});

module.exports = app;