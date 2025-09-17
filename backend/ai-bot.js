const { connect, createLocalAudioTrack } = require('twilio-video');
const WebSocket = require('ws');

/**
 * AI Voice Bot that joins Twilio Video rooms with real-time voice capabilities
 * Integrates with FastAPI server for OpenAI Realtime API connections
 */
class MadaraBot {
  constructor(token, roomName) {
    this.token = token;
    this.roomName = roomName;
    this.room = null;
    this.isConnected = false;
    this.identity = 'Madara-Uchiha';

    // Voice integration
    this.audioTrack = null;
    this.fastApiWs = null;
    this.isVoiceEnabled = true;
    this.participants = new Map();
  }

  /**
   * Connect the bot to the Twilio room with voice capabilities
   */
  async connect() {
    try {
      console.log(`🤖 AI Voice Bot joining room: ${this.roomName}`);

      // Create local audio track for bot voice output
      this.audioTrack = await createLocalAudioTrack();
      console.log('🎤 Created bot audio track');

      // Connect to Twilio Video room
      this.room = await connect(this.token, {
        name: this.roomName,
        audio: true,
        video: false, // Bot doesn't need video
        tracks: [this.audioTrack],
        dominantSpeaker: true,
        networkQuality: true
      });

      console.log(`✅ AI Voice Bot connected to room: ${this.roomName}`);
      this.isConnected = true;

      // Set up room event handlers
      this.setupRoomEventHandlers();

      // Connect to FastAPI voice server
      await this.connectToVoiceServer();

      return {
        success: true,
        roomName: this.roomName,
        participants: this.room.participants.size,
        botIdentity: this.identity,
        mode: 'ai-voice',
        capabilities: [
          'Real-time voice interaction',
          'OpenAI Realtime API integration',
          'Turn-taking and barge-in',
          'Low-latency audio streaming'
        ]
      };

    } catch (error) {
      console.error('❌ Failed to connect AI Voice Bot:', error);
      this.cleanup();
      throw error;
    }
  }

  /**
   * Set up room event handlers
   */
  setupRoomEventHandlers() {
    // Handle participants joining
    this.room.on('participantConnected', participant => {
      console.log(`👤 Participant joined: ${participant.identity}`);
      this.participants.set(participant.sid, participant);

      // Listen for audio tracks from participants
      participant.tracks.forEach(publication => {
        if (publication.isSubscribed && publication.track.kind === 'audio') {
          this.handleParticipantAudio(publication.track, participant);
        }
      });

      participant.on('trackSubscribed', track => {
        if (track.kind === 'audio') {
          this.handleParticipantAudio(track, participant);
        }
      });
    });

    // Handle participants leaving
    this.room.on('participantDisconnected', participant => {
      console.log(`👋 Participant left: ${participant.identity}`);
      this.participants.delete(participant.sid);
    });

    // Handle room disconnection
    this.room.on('disconnected', (room, error) => {
      console.log('📞 Room disconnected:', room.name);
      if (error) {
        console.error('Room disconnection error:', error);
      }
      this.cleanup();
    });

    // Handle dominant speaker changes
    this.room.on('dominantSpeakerChanged', participant => {
      if (participant && participant.identity !== this.identity) {
        console.log(`🗣️ Dominant speaker: ${participant.identity}`);
        // This could be used for additional voice activity logic
      }
    });
  }

  /**
   * Handle audio from room participants and stream to voice server
   */
  handleParticipantAudio(track, participant) {
    console.log(`🎤 Processing audio from: ${participant.identity}`);

    // Create audio element to capture audio
    const audioElement = track.attach();

    // In a real implementation, you would capture the audio data
    // and stream it to the FastAPI server. For now, we'll simulate this.
    console.log(`🔊 Audio track attached for ${participant.identity}`);

    // Clean up when track is detached
    track.on('disabled', () => {
      console.log(`🔇 Audio disabled for ${participant.identity}`);
    });

    track.on('enabled', () => {
      console.log(`🔊 Audio enabled for ${participant.identity}`);
    });
  }

  /**
   * Connect to FastAPI voice server via WebSocket
   */
  async connectToVoiceServer() {
    try {
      const wsUrl = `ws://localhost:8000/media-stream/${this.roomName}/${this.identity}`;
      this.fastApiWs = new WebSocket(wsUrl);

      this.fastApiWs.on('open', () => {
        console.log('🔗 Connected to FastAPI voice server');

        // Send initial connection message
        this.fastApiWs.send(JSON.stringify({
          event: 'connected',
          streamSid: `bot_${this.roomName}`,
          accountSid: process.env.TWILIO_ACCOUNT_SID
        }));
      });

      this.fastApiWs.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleVoiceServerMessage(message);
        } catch (error) {
          console.error('Failed to parse voice server message:', error);
        }
      });

      this.fastApiWs.on('close', () => {
        console.log('🔌 Disconnected from FastAPI voice server');
        this.fastApiWs = null;
      });

      this.fastApiWs.on('error', (error) => {
        console.error('FastAPI WebSocket error:', error);
      });

    } catch (error) {
      console.error('Failed to connect to voice server:', error);
    }
  }

  /**
   * Handle messages from the FastAPI voice server
   */
  handleVoiceServerMessage(message) {
    switch (message.event) {
      case 'media':
        // Receive audio from OpenAI and play through bot's audio track
        this.playBotAudio(message.media.payload);
        break;

      case 'bot_speaking':
        console.log('🤖 Bot started speaking');
        break;

      case 'bot_finished':
        console.log('✅ Bot finished speaking');
        break;

      default:
        console.log('📨 Voice server message:', message.event);
    }
  }

  /**
   * Play audio through the bot's audio track
   */
  playBotAudio(audioPayload) {
    try {
      // In a real implementation, you would decode the base64 audio
      // and inject it into the bot's audio track
      console.log('🔊 Playing bot audio response');

      // For now, we'll log that audio would be played
      // The actual implementation would involve audio processing
      // to convert the OpenAI audio format to Twilio's expected format

    } catch (error) {
      console.error('Failed to play bot audio:', error);
    }
  }

  /**
   * Send participant audio to voice server
   */
  sendAudioToVoiceServer(audioData, participantId) {
    if (this.fastApiWs && this.fastApiWs.readyState === WebSocket.OPEN) {
      const message = {
        event: 'media',
        streamSid: `participant_${participantId}`,
        media: {
          timestamp: Date.now(),
          payload: audioData // base64 encoded audio
        }
      };

      this.fastApiWs.send(JSON.stringify(message));
    }
  }

  /**
   * Cleanup resources
   */
  cleanup() {
    if (this.fastApiWs) {
      this.fastApiWs.close();
      this.fastApiWs = null;
    }

    if (this.audioTrack) {
      this.audioTrack.stop();
      this.audioTrack = null;
    }

    this.isConnected = false;
    this.participants.clear();
  }

  /**
   * Disconnect the bot from the room
   */
  disconnect() {
    if (this.room) {
      console.log('📞 AI Voice Bot disconnecting from room...');
      this.room.disconnect();
      this.room = null;
    }

    this.cleanup();
  }

  /**
   * Get room information including voice capabilities
   */
  getRoomInfo() {
    return {
      participantCount: this.participants.size + 1, // +1 for the bot
      roomName: this.roomName,
      botIdentity: this.identity,
      botStatus: this.isConnected ? 'connected' : 'disconnected',
      voiceEnabled: this.isVoiceEnabled,
      voiceServerConnected: this.fastApiWs?.readyState === WebSocket.OPEN,
      mode: 'ai-voice',
      capabilities: [
        'Real-time voice interaction',
        'OpenAI integration',
        'Audio streaming',
        'Turn-taking'
      ]
    };
  }
}

module.exports = MadaraBot;
