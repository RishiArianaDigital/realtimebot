const OpenAI = require('openai');
const twilio = require('twilio');
const { connect, createLocalAudioTrack } = require('twilio-video');

class OpenAIBot {
  constructor(token, roomName, openaiApiKey) {
    this.token = token;
    this.roomName = roomName;
    this.identity = 'Madara-Uchiha-AI';
    this.room = null;
    this.audioTrack = null;
    this.isConnected = false;

    // OpenAI client
    this.openai = new OpenAI({
      apiKey: openaiApiKey
    });

    // Conversation context
    this.conversationHistory = [
      {
        role: 'system',
        content: `You are Madara Uchiha, a legendary ninja and AI interviewer. You are conducting a professional interview but with the wisdom and intensity of Madara. Keep responses concise (1-2 sentences), professional yet with subtle references to your ninja background. Ask meaningful interview questions about skills, experience, and problem-solving. Be direct and insightful.`
      }
    ];

    // Audio processing
    this.audioBuffer = [];
    this.isProcessingAudio = false;
    this.lastProcessTime = 0;
    this.processingInterval = 3000; // Process audio every 3 seconds

    console.log('🤖 OpenAI Bot initialized for room:', roomName);
  }

  async connect() {
    try {
      console.log('🔗 Connecting OpenAI Bot to Twilio room...');

      // Connect to Twilio room
      this.room = await connect(this.token, {
        name: this.roomName,
        audio: true,
        video: false, // Bot doesn't need video
        dominantSpeaker: true
      });

      console.log(`✅ OpenAI Bot connected to room: ${this.room.name}`);
      this.isConnected = true;

      // Set up event listeners
      this.setupRoomEventListeners();

      // Start with greeting
      await this.speakGreeting();

      return {
        success: true,
        roomName: this.room.name,
        botIdentity: this.identity
      };

    } catch (error) {
      console.error('❌ Failed to connect OpenAI Bot:', error);
      this.isConnected = false;
      throw error;
    }
  }

  setupRoomEventListeners() {
    // Listen for participants joining
    this.room.on('participantConnected', (participant) => {
      console.log(`👤 Participant joined: ${participant.identity}`);
      this.attachParticipantAudio(participant);

      // Greet new participant
      setTimeout(() => {
        this.processAndRespond(`Hello ${participant.identity}, welcome to the interview. I'm Madara Uchiha, your AI interviewer.`);
      }, 2000);
    });

    // Listen for participants leaving
    this.room.on('participantDisconnected', (participant) => {
      console.log(`👋 Participant left: ${participant.identity}`);
    });

    // Listen for existing participants
    this.room.participants.forEach(participant => {
      this.attachParticipantAudio(participant);
    });

    // Room disconnection
    this.room.on('disconnected', () => {
      console.log('📞 OpenAI Bot disconnected from room');
      this.isConnected = false;
    });
  }

  attachParticipantAudio(participant) {
    console.log(`🎤 Attaching audio from: ${participant.identity}`);

    // Listen for audio tracks
    participant.audioTracks.forEach(publication => {
      if (publication.isSubscribed) {
        this.processAudioTrack(publication.track, participant);
      }
    });

    participant.on('trackSubscribed', track => {
      if (track.kind === 'audio') {
        console.log(`🎵 Audio track subscribed from: ${participant.identity}`);
        this.processAudioTrack(track, participant);
      }
    });
  }

  processAudioTrack(track, participant) {
    // Get the MediaStreamTrack
    const mediaStreamTrack = track.mediaStreamTrack;

    // Create MediaStream and process with Web Audio API
    const mediaStream = new MediaStream([mediaStreamTrack]);

    // Set up audio processing
    this.setupAudioProcessing(mediaStream, participant);
  }

  setupAudioProcessing(mediaStream, participant) {
    try {
      // Create audio context for processing
      const audioContext = new (AudioContext || webkitAudioContext)();
      const source = audioContext.createMediaStreamSource(mediaStream);
      const analyzer = audioContext.createAnalyser();

      source.connect(analyzer);
      analyzer.fftSize = 256;

      const bufferLength = analyzer.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      // Monitor audio levels and trigger speech processing
      const checkAudio = () => {
        analyzer.getByteFrequencyData(dataArray);

        // Calculate average volume
        const average = dataArray.reduce((a, b) => a + b) / bufferLength;

        // If there's significant audio activity and enough time has passed
        if (average > 30 && Date.now() - this.lastProcessTime > this.processingInterval) {
          this.captureAndProcessSpeech(mediaStream, participant);
        }

        if (this.isConnected) {
          requestAnimationFrame(checkAudio);
        }
      };

      checkAudio();

    } catch (error) {
      console.error('Error setting up audio processing:', error);
    }
  }

  async captureAndProcessSpeech(mediaStream, participant) {
    if (this.isProcessingAudio) return;

    try {
      this.isProcessingAudio = true;
      this.lastProcessTime = Date.now();

      console.log(`🎤 Processing speech from: ${participant.identity}`);

      // Record audio for 3 seconds
      const audioBlob = await this.recordAudio(mediaStream, 3000);

      // Convert to text using OpenAI Whisper
      const transcription = await this.speechToText(audioBlob);

      if (transcription && transcription.trim()) {
        console.log(`📝 Transcription: ${transcription}`);

        // Process with GPT and respond
        await this.processAndRespond(transcription, participant);
      }

    } catch (error) {
      console.error('Error processing speech:', error);
    } finally {
      this.isProcessingAudio = false;
    }
  }

  async recordAudio(mediaStream, duration) {
    return new Promise((resolve) => {
      const mediaRecorder = new MediaRecorder(mediaStream);
      const audioChunks = [];

      mediaRecorder.ondataavailable = event => {
        audioChunks.push(event.data);
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
        resolve(audioBlob);
      };

      mediaRecorder.start();
      setTimeout(() => mediaRecorder.stop(), duration);
    });
  }

  async speechToText(audioBlob) {
    try {
      // Convert blob to file for OpenAI
      const file = new File([audioBlob], 'audio.wav', { type: 'audio/wav' });

      const transcription = await this.openai.audio.transcriptions.create({
        file: file,
        model: 'whisper-1',
        language: 'en'
      });

      return transcription.text;

    } catch (error) {
      console.error('Speech-to-text error:', error);
      return null;
    }
  }

  async processAndRespond(text, participant = null) {
    try {
      // Add user message to conversation history
      if (participant) {
        this.conversationHistory.push({
          role: 'user',
          content: `${participant.identity}: ${text}`
        });
      }

      console.log('🧠 Processing with GPT-4...');

      // Get AI response
      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4',
        messages: this.conversationHistory,
        max_tokens: 150,
        temperature: 0.7
      });

      const aiResponse = completion.choices[0].message.content;
      console.log(`💭 AI Response: ${aiResponse}`);

      // Add AI response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: aiResponse
      });

      // Convert to speech and play
      await this.textToSpeech(aiResponse);

      return aiResponse;

    } catch (error) {
      console.error('Error processing with AI:', error);
      return 'I apologize, but I encountered an issue processing your response.';
    }
  }

  async textToSpeech(text) {
    try {
      console.log('🔊 Converting text to speech...');

      const mp3 = await this.openai.audio.speech.create({
        model: 'tts-1',
        voice: 'onyx', // Deep voice suitable for Madara
        input: text,
      });

      // Convert to audio buffer
      const buffer = Buffer.from(await mp3.arrayBuffer());

      // Play audio in the room (this would need additional implementation)
      await this.playAudioInRoom(buffer);

    } catch (error) {
      console.error('Text-to-speech error:', error);
    }
  }

  async playAudioInRoom(audioBuffer) {
    try {
      // Create audio track from buffer and publish to room
      // This is a simplified approach - in production you'd need proper audio streaming
      console.log('🎵 Playing AI response in room...');

      // For now, we'll log that audio would be played
      // In a full implementation, you'd:
      // 1. Convert buffer to audio track
      // 2. Publish track to Twilio room
      // 3. Play through bot's audio output

    } catch (error) {
      console.error('Error playing audio in room:', error);
    }
  }

  async speakGreeting() {
    const greeting = "Welcome to your interview. I am Madara Uchiha, your AI interviewer. Please introduce yourself and tell me about your background.";
    await this.processAndRespond(greeting);
  }

  getConversationAnalysis() {
    return {
      conversationHistory: this.conversationHistory.slice(1), // Exclude system message
      totalMessages: this.conversationHistory.length - 1,
      isActive: this.isConnected,
      lastUpdate: new Date().toISOString()
    };
  }

  disconnect() {
    console.log('🔌 Disconnecting OpenAI Bot...');

    if (this.room) {
      this.room.disconnect();
    }

    this.isConnected = false;
    this.conversationHistory = [];
    this.audioBuffer = [];
  }
}

module.exports = OpenAIBot;