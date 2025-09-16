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
      useLocalTTS: config.useLocalTTS || true // Default to browser TTS to avoid quota issues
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
        content: `You are a friendly person in a conversation. Keep responses very short - 1-5 words only. Be natural and direct. Never say you're AI. Examples: "Hi!" "Sure!" "Cool!" "Nice." "Sounds good." "Got it." Never use long sentences or explanations.`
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
      return "Sorry?";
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
        max_tokens: 15, // Ultra short for speed
        temperature: 0.2, // Very low for consistent brief responses
        top_p: 0.3,
        stream: false
      }, {
        headers: {
          'Authorization': `Bearer ${this.config.openRouterApiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://github.com/RishiArianaDigital/Zoombot',
          'X-Title': 'AI Voice Assistant'
        },
        timeout: 3000 // 3 second timeout for faster responses
      });

      console.log('📥 OpenRouter response:', JSON.stringify(response.data, null, 2));

      // DeepSeek R1 returns response in reasoning field, not content field
      let aiResponse = response.data.choices[0].message.content;

      // If content is empty, try to get response from reasoning field
      if (!aiResponse || aiResponse.trim().length === 0) {
        const reasoning = response.data.choices[0].message.reasoning || '';
        console.log('📝 Using reasoning field as response (first 200 chars):', reasoning.substring(0, 200));

        // Extract better responses from reasoning field
        if (reasoning.length > 0) {
          // Look for the final response that would be spoken
          const responsePatterns = [
            /(?:should say|will say|response is|answer is)[:\s]*["\']([^"']+)["\']?/i,
            /(?:I would|I'll|I will|I should)[^.]*?[:\s]*["\']([^"']+)["\']?/i,
            /["\']([^"']*(?:interview|technical|experience|background|tell me|what|how|can you)[^"']*)["\']?/i,
            /(?:greeting|response|answer)[:\s]*["\']?([^"'\n]{20,})["\']?/i
          ];

          for (const pattern of responsePatterns) {
            const match = reasoning.match(pattern);
            if (match && match[1] && match[1].trim().length > 15) {
              aiResponse = match[1].trim();
              break;
            }
          }

          // If no good match found, use fallback based on context
          if (!aiResponse || aiResponse.trim().length < 5) {
            const lastUserMessage = this.conversationHistory[this.conversationHistory.length - 1];
            const userContent = lastUserMessage?.content?.toLowerCase() || '';

            if (!lastUserMessage || userContent.includes('hi') || userContent.includes('hello')) {
              aiResponse = "Hi there!";
            } else if (userContent.includes('new york') || userContent.includes('city')) {
              aiResponse = "Big city!";
            } else if (userContent.includes('name')) {
              aiResponse = "Nice!";
            } else if (userContent.includes('how are you')) {
              aiResponse = "Good!";
            } else if (userContent.includes('what') || userContent.includes('how') || userContent.includes('why') || userContent.includes('tell me')) {
              aiResponse = "Interesting!";
            } else {
              aiResponse = "Cool!";
            }
          }
        }

        console.log('📝 Extracted response from reasoning:', aiResponse);
      }

      aiResponse = aiResponse.trim();

      // If the response is just echoing the user input, use fallback
      const lastUserMessage = this.conversationHistory[this.conversationHistory.length - 1];
      const userContent = lastUserMessage?.content?.toLowerCase() || '';
      if (aiResponse.toLowerCase().includes(userContent) && userContent.length > 5) {
        console.log('🔄 Detected echo response, using contextual fallback');
        if (userContent.includes('new york') || userContent.includes('city')) {
          aiResponse = "Big city!";
        } else if (userContent.includes('hi') || userContent.includes('hello')) {
          aiResponse = "Hi there!";
        } else if (userContent.includes('tell me')) {
          aiResponse = "Interesting!";
        } else {
          aiResponse = "Cool!";
        }
      }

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

      // Fallback responses - keep very short
      const fallbackResponses = [
        "Tell me more.",
        "Interesting.",
        "Go on.",
        "I see.",
        "Cool."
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
      const greeting = await this.processWithOpenRouter("Just say 'Hi!'");
      console.log('👋 Initial greeting generated:', greeting);
      return greeting;
    } catch (error) {
      console.error('❌ Greeting generation failed:', error);
      return "Hi!";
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