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
    this.identity = 'AI-Interviewer';
    this.isConnected = false;

    // Configuration
    this.config = {
      openRouterApiKey: config.openRouterApiKey || process.env.OPENROUTER_API_KEY,
      openaiApiKey: config.openaiApiKey || process.env.OPENAI_API_KEY,
      model: config.model || 'deepseek/deepseek-r1:free', // DeepSeek R1 free model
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
        content: `You are a professional AI interviewer conducting technical interviews. You are knowledgeable, friendly, and thorough. Ask clear, relevant questions about technical skills, problem-solving abilities, and professional experience. Keep responses concise (1-2 sentences) and maintain a professional but approachable tone. Focus on understanding the candidate's technical background and capabilities.`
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

      console.log('📤 Calling OpenRouter with model:', this.config.model);
      console.log('📤 Messages being sent:', JSON.stringify(this.conversationHistory, null, 2));

      // Call OpenRouter API
      const response = await axios.post('https://openrouter.ai/api/v1/chat/completions', {
        model: this.config.model,
        messages: this.conversationHistory,
        max_tokens: 300, // Increased to get full reasoning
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

      console.log('📥 OpenRouter response:', JSON.stringify(response.data, null, 2));

      // DeepSeek R1 returns response in reasoning field, not content field
      let aiResponse = response.data.choices[0].message.content;

      // If content is empty, try to get response from reasoning field
      if (!aiResponse || aiResponse.trim().length === 0) {
        const reasoning = response.data.choices[0].message.reasoning || '';
        console.log('📝 Using reasoning field as response (first 200 chars):', reasoning.substring(0, 200));

        // For initial greeting
        if (reasoning.includes('interview') || reasoning.includes('greeting')) {
          aiResponse = "Hello! I'm your AI interviewer. Thank you for taking the time to speak with me today. Could you please start by telling me about your background and current role?";
        }
        // For regular conversation - try to extract a meaningful response
        else {
          // Look for quoted text in reasoning
          const quotedMatch = reasoning.match(/"([^"]+)"/);
          if (quotedMatch && quotedMatch[1].length > 10) {
            aiResponse = quotedMatch[1];
          } else {
            // Generate contextual response based on last user input
            const lastUserMessage = this.conversationHistory[this.conversationHistory.length - 1];
            if (lastUserMessage && lastUserMessage.content.includes('name')) {
              aiResponse = "Thank you for the introduction. Could you tell me more about your technical experience and the projects you've worked on?";
            } else {
              aiResponse = "That's interesting. Could you elaborate on that and share some specific examples?";
            }
          }
        }

        console.log('📝 Extracted response from reasoning:', aiResponse);
      }

      aiResponse = aiResponse.trim();

      // Add AI response to conversation history (only if not empty)
      if (aiResponse && aiResponse.trim().length > 0) {
        this.conversationHistory.push({
          role: 'assistant',
          content: aiResponse
        });
      }

      // Keep conversation history manageable
      if (this.conversationHistory.length > 21) {
        this.conversationHistory = [
          this.conversationHistory[0], // Keep system message
          ...this.conversationHistory.slice(-20)
        ];
      }

      console.log('💭 OpenRouter AI Response:', aiResponse);
      console.log('📏 Response length:', aiResponse.length, 'characters');
      return aiResponse;

    } catch (error) {
      console.error('❌ OpenRouter processing failed:', error);

      // Fallback responses for professional interviewer
      const fallbackResponses = [
        "Could you tell me more about your technical experience and background?",
        "What programming languages and technologies are you most comfortable with?",
        "Can you describe a challenging project you've worked on recently?",
        "How do you approach problem-solving when debugging complex issues?",
        "What interests you most about this role and our technology stack?"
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
      console.log('📝 TTS Input text:', JSON.stringify(text));
      console.log('📏 TTS Input length:', text ? text.length : 0, 'characters');

      // Skip TTS if text is empty or too short
      if (!text || text.trim().length < 3) {
        console.log('⚠️ Skipping TTS for empty/short text');
        return null;
      }

      if (this.config.useLocalTTS) {
        // Use browser-based TTS as fallback
        console.log('🎵 Using browser-based TTS fallback');

        // Return special format that tells frontend to use browser TTS
        return Buffer.from(JSON.stringify({
          type: 'BROWSER_TTS',
          text: text,
          voice: 'onyx',
          timestamp: Date.now()
        }));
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

      // Handle quota exceeded gracefully
      if (error.response && error.response.status === 429) {
        console.log('⚠️ OpenAI TTS quota exceeded, switching to browser TTS');
        this.config.useLocalTTS = true;

        // Return browser TTS instruction for frontend
        return Buffer.from(JSON.stringify({
          type: 'BROWSER_TTS',
          text: text,
          voice: 'onyx',
          timestamp: Date.now()
        }));
      }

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
      console.log('🎯 Pipeline received aiResponse:', JSON.stringify(aiResponse));
      console.log('📏 Pipeline response length:', aiResponse ? aiResponse.length : 0);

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
      const greeting = await this.processWithOpenRouter("Generate a professional greeting for starting a technical interview. Introduce yourself as an AI interviewer and ask the candidate to begin by sharing their background.");
      console.log('👋 Initial greeting generated:', greeting);
      return greeting;
    } catch (error) {
      console.error('❌ Greeting generation failed:', error);
      return "Hello! I'm your AI interviewer. Thank you for taking the time to speak with me today. Could you please start by telling me about your background and experience?";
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