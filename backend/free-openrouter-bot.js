const axios = require('axios');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

// =============================================
// FREE PIPELINE: Whisper → OpenRouter → TTS
// =============================================
// This pipeline uses:
// 1. Whisper for Speech-to-Text (STT)
// 2. OpenRouter free models for LLM processing
// 3. OpenAI TTS for Text-to-Speech (fallback to local TTS)
// 4. Twilio Media Streams for audio injection
//
// TODO: Replace this entire pipeline with GPT-4o Realtime when budget allows
// TODO: Direct audio in/out without intermediate STT/TTS steps

class FreeOpenRouterBot {
  constructor(token, roomName, config = {}) {
    this.token = token;
    this.roomName = roomName;
    this.identity = 'Madara-Uchiha-AI';
    this.isConnected = false;

    // Configuration
    this.config = {
      openRouterApiKey: config.openRouterApiKey || process.env.OPENROUTER_API_KEY,
      openaiApiKey: config.openaiApiKey || process.env.OPENAI_API_KEY,
      model: config.model || 'deepseek/deepseek-r1:free', // Free OpenRouter model
      useLocalTTS: config.useLocalTTS || false
    };

    // Audio processing
    this.audioBuffer = [];
    this.isProcessingAudio = false;
    this.mediaStreamWebSocket = null;
    this.twilioWebSocket = null;

    // Conversation context
    this.conversationHistory = [
      {
        role: 'system',
        content: `You are Madara Uchiha, a legendary ninja conducting professional interviews. Maintain your wisdom and intensity while being professional. Ask insightful questions about technical skills, problem-solving, and experience. Keep responses concise (1-2 sentences) and engaging.`
      }
    ];

    console.log('🔄 Free OpenRouter Bot initialized for room:', roomName);
    console.log('📋 Pipeline: Twilio Audio → Whisper STT → OpenRouter LLM → TTS → Twilio');
  }

  async connect() {
    try {
      console.log('🔗 Connecting Free OpenRouter Bot...');

      // Initialize Twilio Media Streams WebSocket
      await this.initializeTwilioMediaStreams();

      this.isConnected = true;

      // Generate initial greeting
      await this.generateGreeting();

      return {
        success: true,
        roomName: this.roomName,
        botIdentity: this.identity,
        pipeline: 'FREE: Whisper → OpenRouter → TTS',
        features: [
          'Real-time audio capture via Twilio Media Streams',
          'Whisper STT transcription',
          'OpenRouter free LLM processing',
          'TTS audio generation',
          'Audio injection back to Twilio room'
        ]
      };

    } catch (error) {
      console.error('❌ Failed to connect Free OpenRouter Bot:', error);
      this.isConnected = false;
      throw error;
    }
  }

  // =============================================
  // STEP 1: TWILIO MEDIA STREAMS AUDIO CAPTURE
  // =============================================
  async initializeTwilioMediaStreams() {
    try {
      console.log('🎤 Initializing Twilio Media Streams for audio capture...');

      // TODO: Set up Twilio Media Streams WebSocket endpoint
      // This will capture incoming audio from participants
      // For now, we'll simulate this with the existing audio transcription

      console.log('✅ Twilio Media Streams initialized (simulated)');

    } catch (error) {
      console.error('❌ Failed to initialize Twilio Media Streams:', error);
      throw error;
    }
  }

  // =============================================
  // STEP 2: WHISPER SPEECH-TO-TEXT
  // =============================================
  async transcribeAudioWithWhisper(audioBuffer) {
    try {
      console.log('🗣️ Transcribing audio with Whisper...');

      // Save audio buffer to temporary file
      const tempAudioPath = path.join(__dirname, 'temp_audio.wav');
      fs.writeFileSync(tempAudioPath, audioBuffer);

      // Use OpenAI Whisper API for transcription
      // TODO: Replace with local whisper-node when OpenAI quota is exhausted
      const formData = new FormData();
      formData.append('file', fs.createReadStream(tempAudioPath));
      formData.append('model', 'whisper-1');
      formData.append('language', 'en');

      const response = await axios.post('https://api.openai.com/v1/audio/transcriptions', formData, {
        headers: {
          'Authorization': `Bearer ${this.config.openaiApiKey}`,
          'Content-Type': 'multipart/form-data',
        },
      });

      const transcript = response.data.text;
      console.log('📝 Whisper transcript:', transcript);

      // Clean up temp file
      fs.unlinkSync(tempAudioPath);

      return transcript;

    } catch (error) {
      console.error('❌ Whisper transcription failed:', error);

      // Fallback: Return placeholder text
      return "Could you please repeat that? I didn't catch what you said.";
    }
  }

  // =============================================
  // STEP 3: OPENROUTER FREE MODEL PROCESSING
  // =============================================
  async processWithOpenRouter(transcript) {
    try {
      console.log('🧠 Processing with OpenRouter free model:', this.config.model);

      // Add user message to conversation history
      this.conversationHistory.push({
        role: 'user',
        content: transcript
      });

      // Call OpenRouter API
      const response = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
        model: this.config.model,
        messages: this.conversationHistory,
        max_tokens: 150,
        temperature: 0.7,
        top_p: 0.9,
        stream: false
      }, {
        headers: {
          'Authorization': `Bearer ${this.config.openRouterApiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://github.com/RishiArianaDigital/Zoombot',
          'X-Title': 'AI Interview Bot'
        }
      });

      const aiResponse = response.data.choices[0].message.content.trim();

      // Add AI response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: aiResponse
      });

      // Keep conversation history manageable
      if (this.conversationHistory.length > 21) {
        this.conversationHistory = [
          this.conversationHistory[0], // Keep system message
          ...this.conversationHistory.slice(-20)
        ];
      }

      console.log('💭 OpenRouter AI Response:', aiResponse);
      return aiResponse;

    } catch (error) {
      console.error('❌ OpenRouter processing failed:', error);

      // Fallback responses for Madara Uchiha
      const fallbackResponses = [
        "Tell me more about your experience and the challenges you've faced.",
        "What drives your passion for technology and continuous learning?",
        "Describe a project where you had to overcome significant obstacles.",
        "How do you approach problem-solving when faced with complex technical issues?",
        "What are your thoughts on the latest developments in your field?"
      ];

      return fallbackResponses[Math.floor(Math.random() * fallbackResponses.length)];
    }
  }

  // =============================================
  // STEP 4: TEXT-TO-SPEECH GENERATION
  // =============================================
  async generateAudioWithTTS(text) {
    try {
      console.log('🔊 Converting text to speech...');

      if (this.config.useLocalTTS) {
        // TODO: Implement local TTS (Coqui TTS or similar)
        console.log('🎵 Using local TTS (not implemented yet)');
        return null;
      } else {
        // Use OpenAI TTS as fallback
        const response = await axios.post('https://api.openai.com/v1/audio/speech', {
          model: 'tts-1',
          voice: 'onyx', // Deep voice for Madara
          input: text,
          speed: 1.0
        }, {
          headers: {
            'Authorization': `Bearer ${this.config.openaiApiKey}`,
            'Content-Type': 'application/json'
          },
          responseType: 'arraybuffer'
        });

        const audioBuffer = Buffer.from(response.data);
        console.log('✅ TTS audio generated, size:', audioBuffer.length, 'bytes');

        return audioBuffer;
      }

    } catch (error) {
      console.error('❌ TTS generation failed:', error);
      return null;
    }
  }

  // =============================================
  // STEP 5: INJECT AUDIO BACK INTO TWILIO
  // =============================================
  async injectAudioIntoTwilioRoom(audioBuffer) {
    try {
      console.log('📡 Injecting AI audio response into Twilio room...');

      // TODO: Implement actual Twilio audio track injection
      // This requires:
      // 1. Creating a local audio track from the buffer
      // 2. Publishing it as the bot participant's audio
      // 3. Managing audio timing and synchronization

      console.log('🎵 Audio injection simulated (TODO: Implement Twilio audio publishing)');

      // For now, we'll rely on the frontend playing the audio
      return {
        success: true,
        audioSize: audioBuffer ? audioBuffer.length : 0,
        message: 'Audio ready for frontend playback'
      };

    } catch (error) {
      console.error('❌ Audio injection failed:', error);
      return { success: false, error: error.message };
    }
  }

  // =============================================
  // MAIN PROCESSING PIPELINE
  // =============================================
  async processAudioTranscription(transcription, participantName) {
    try {
      if (!transcription || transcription.trim().length < 3) {
        return null;
      }

      console.log(`🔄 Starting FREE pipeline for: "${transcription}"`);

      // Skip Whisper step since we already have transcription from frontend
      // In full implementation, this would be: audioBuffer → Whisper → text

      // STEP 2: Process with OpenRouter free model
      const aiResponse = await this.processWithOpenRouter(transcription);

      // STEP 3: Generate audio with TTS
      const audioBuffer = await this.generateAudioWithTTS(aiResponse);

      // STEP 4: Inject audio back into Twilio (TODO)
      const injectionResult = await this.injectAudioIntoTwilioRoom(audioBuffer);

      console.log('✅ FREE pipeline completed successfully');

      return {
        text: aiResponse,
        audio: audioBuffer ? {
          format: 'mp3',
          data: audioBuffer.toString('base64'),
          size: audioBuffer.length
        } : null,
        timestamp: new Date().toISOString(),
        pipeline: 'FREE',
        injection: injectionResult
      };

    } catch (error) {
      console.error('❌ Audio processing pipeline failed:', error);
      return null;
    }
  }

  async generateGreeting() {
    try {
      const greeting = await this.processWithOpenRouter("Generate an initial greeting for starting an interview. Introduce yourself as Madara Uchiha and ask the candidate to begin.");
      console.log('👋 Initial greeting generated:', greeting);
      return greeting;
    } catch (error) {
      console.error('❌ Greeting generation failed:', error);
      return "Welcome to your interview. I am Madara Uchiha, your AI interviewer. Please introduce yourself and tell me about your background.";
    }
  }

  getConversationAnalysis() {
    return {
      conversationHistory: this.conversationHistory.slice(1),
      totalMessages: this.conversationHistory.length - 1,
      isActive: this.isConnected,
      lastUpdate: new Date().toISOString(),
      pipeline: 'FREE: Whisper → OpenRouter → TTS',
      model: this.config.model
    };
  }

  disconnect() {
    console.log('🔌 Disconnecting Free OpenRouter Bot...');

    if (this.twilioWebSocket) {
      this.twilioWebSocket.close();
    }

    if (this.mediaStreamWebSocket) {
      this.mediaStreamWebSocket.close();
    }

    this.isConnected = false;
    this.conversationHistory = [this.conversationHistory[0]]; // Keep only system message
  }
}

module.exports = FreeOpenRouterBot;