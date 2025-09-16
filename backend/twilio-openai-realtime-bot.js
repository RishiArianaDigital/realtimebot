const WebSocket = require('ws');

class TwilioOpenAIRealtimeBot {
  constructor(token, roomName, openaiApiKey) {
    this.token = token;
    this.roomName = roomName;
    this.identity = 'AI-Data-Interviewer';
    this.isConnected = false;
    this.openaiApiKey = openaiApiKey;

    // WebSocket connection to OpenAI Realtime API
    this.realtimeWs = null;
    this.isRealtimeConnected = false;

    // Audio processing
    this.audioBuffer = [];
    this.isProcessingAudio = false;
    this.currentResponse = null;
    this.accumulatedAudio = [];
    this.responseText = '';

    console.log('🚀 OpenAI Realtime Bot initialized for room:', roomName);
  }

  async connect() {
    try {
      console.log('🔗 Connecting OpenAI Realtime Bot...');

      // Initialize OpenAI Realtime WebSocket connection
      await this.initializeRealtimeConnection();

      this.isConnected = true;

      return {
        success: true,
        roomName: this.roomName,
        botIdentity: this.identity,
        features: [
          'Real-time WebSocket audio processing',
          'GPT-4o Realtime API',
          'Zero-latency voice responses',
          'Direct audio in/out'
        ]
      };

    } catch (error) {
      console.error('❌ Failed to connect OpenAI Realtime Bot:', error);
      this.isConnected = false;
      throw error;
    }
  }

  async initializeRealtimeConnection() {
    try {
      console.log('🌐 Connecting to OpenAI Realtime API...');

      // Connect to OpenAI Realtime WebSocket
      this.realtimeWs = new WebSocket('wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-10-01', {
        headers: {
          'Authorization': `Bearer ${this.openaiApiKey}`,
          'OpenAI-Beta': 'realtime=v1'
        }
      });

      return new Promise((resolve, reject) => {
        this.realtimeWs.on('open', () => {
          console.log('✅ OpenAI Realtime WebSocket connected');
          this.isRealtimeConnected = true;

          // Send session configuration
          this.sendSessionConfig();
          resolve();
        });

        this.realtimeWs.on('message', (data) => {
          this.handleRealtimeMessage(JSON.parse(data.toString()));
        });

        this.realtimeWs.on('error', (error) => {
          console.error('❌ OpenAI Realtime WebSocket error:', error);
          this.isRealtimeConnected = false;
          reject(error);
        });

        this.realtimeWs.on('close', () => {
          console.log('🔌 OpenAI Realtime WebSocket closed');
          this.isRealtimeConnected = false;
        });
      });

    } catch (error) {
      console.error('❌ Failed to initialize OpenAI Realtime connection:', error);
      throw error;
    }
  }

  sendSessionConfig() {
    const sessionConfig = {
      type: 'session.update',
      session: {
        modalities: ['text', 'audio'],
        instructions: `You are an interviewer for a Data Scientist role. Ask one question at a time, covering topics such as statistics, SQL, machine learning, Python, and problem solving. Keep questions concise and clear. Wait for the candidate's response before asking the next one. Do not answer your own questions. Stay professional and focused only on data science interviews. If the candidate says something unrelated to the interview, politely redirect them back to the interview question.`,
        voice: 'alloy',
        input_audio_format: 'pcm16',
        output_audio_format: 'pcm16',
        input_audio_transcription: {
          model: 'whisper-1'
        },
        turn_detection: {
          type: 'server_vad',
          threshold: 0.5,
          prefix_padding_ms: 300,
          silence_duration_ms: 200
        },
        tools: [],
        tool_choice: 'none',
        temperature: 0.7,
        max_response_output_tokens: 150
      }
    };

    this.sendRealtimeMessage(sessionConfig);
    console.log('📤 Sent session configuration to OpenAI Realtime API');
  }

  sendRealtimeMessage(message) {
    if (this.realtimeWs && this.isRealtimeConnected) {
      this.realtimeWs.send(JSON.stringify(message));
    } else {
      console.error('❌ Cannot send message: Realtime WebSocket not connected');
    }
  }

  handleRealtimeMessage(message) {
    console.log('📥 Realtime message:', message.type);

    switch (message.type) {
      case 'session.created':
        console.log('✅ OpenAI Realtime session created');
        // Send initial greeting
        this.sendInitialGreeting();
        break;

      case 'response.created':
        // Start new response
        this.accumulatedAudio = [];
        this.responseText = '';
        console.log('🎬 Starting new response');
        break;

      case 'response.audio.delta':
        // Real-time audio chunks from OpenAI
        this.handleAudioDelta(message.delta);
        break;

      case 'response.audio.done':
        console.log('🎵 Audio response completed');
        this.finalizeAudioResponse();
        break;

      case 'response.audio_transcript.delta':
        // Accumulate text transcript
        if (message.delta) {
          this.responseText += message.delta;
        }
        break;

      case 'response.audio_transcript.done':
        console.log('📄 Text transcript completed:', this.responseText);
        break;

      case 'response.text.delta':
        // Text response chunks
        console.log('📝 Text delta:', message.delta);
        break;

      case 'response.text.done':
        console.log('📄 Text response completed:', message.text);
        break;

      case 'input_audio_buffer.speech_started':
        console.log('🎤 Speech detected');
        break;

      case 'input_audio_buffer.speech_stopped':
        console.log('🔇 Speech ended');
        break;

      case 'conversation.item.input_audio_transcription.completed':
        console.log('📝 Transcription:', message.transcript);
        break;

      case 'error':
        console.error('❌ Realtime API error:', message.error);
        break;

      default:
        console.log('📨 Unhandled message type:', message.type);
    }
  }

  sendInitialGreeting() {
    const greetingMessage = {
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [
          {
            type: 'input_text',
            text: 'Start the interview with a professional greeting and ask the first Data Science interview question.'
          }
        ]
      }
    };

    this.sendRealtimeMessage(greetingMessage);

    // Trigger response generation
    this.sendRealtimeMessage({
      type: 'response.create',
      response: {
        modalities: ['text', 'audio']
      }
    });
  }

  // Process audio from frontend (convert to PCM16 and send to OpenAI)
  async processAudioTranscription(transcriptionText, participantName) {
    try {
      if (!transcriptionText || transcriptionText.trim().length < 3) {
        return null;
      }

      console.log(`🎤 Processing transcription: "${transcriptionText}"`);

      // Reset for new response
      this.accumulatedAudio = [];
      this.responseText = '';
      this.currentResponse = null;

      // Send text input to OpenAI Realtime
      const textMessage = {
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [
            {
              type: 'input_text',
              text: transcriptionText
            }
          ]
        }
      };

      this.sendRealtimeMessage(textMessage);

      // Trigger response generation
      this.sendRealtimeMessage({
        type: 'response.create',
        response: {
          modalities: ['text', 'audio']
        }
      });

      // Wait for response to complete (with timeout)
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          console.log('⏰ Response timeout, returning current data');
          resolve(this.getCurrentResponse());
        }, 5000); // 5 second timeout

        // Store resolver for when response completes
        this.currentResponse = {
          resolve,
          timeout,
          startTime: Date.now()
        };
      });

    } catch (error) {
      console.error('❌ Audio processing failed:', error);
      return {
        text: 'Sorry, there was an error processing your request.',
        audio: null,
        timestamp: new Date().toISOString(),
        realtime: true
      };
    }
  }

  // Send audio buffer directly to OpenAI Realtime (for future direct audio input)
  sendAudioBuffer(audioBuffer) {
    try {
      const audioMessage = {
        type: 'input_audio_buffer.append',
        audio: audioBuffer.toString('base64')
      };

      this.sendRealtimeMessage(audioMessage);
      console.log('🎵 Sent audio buffer to OpenAI Realtime');

    } catch (error) {
      console.error('❌ Failed to send audio buffer:', error);
    }
  }

  // Handle real-time audio chunks from OpenAI
  handleAudioDelta(audioDelta) {
    try {
      // Convert base64 audio delta to buffer
      const audioBuffer = Buffer.from(audioDelta, 'base64');

      console.log('🎵 Received audio delta, size:', audioBuffer.length);

      // Accumulate audio chunks for this response
      this.accumulatedAudio.push(audioBuffer);

    } catch (error) {
      console.error('❌ Failed to handle audio delta:', error);
    }
  }

  // Finalize and return the complete audio response
  finalizeAudioResponse() {
    try {
      if (!this.currentResponse) {
        console.log('⚠️ No current response to finalize');
        return;
      }

      console.log('🎯 Finalizing audio response');

      // Clear timeout
      clearTimeout(this.currentResponse.timeout);

      // Combine all audio chunks
      const totalAudioSize = this.accumulatedAudio.reduce((sum, buffer) => sum + buffer.length, 0);
      const combinedAudio = Buffer.concat(this.accumulatedAudio, totalAudioSize);

      console.log('🎵 Combined audio size:', totalAudioSize, 'bytes');
      console.log('📄 Response text:', this.responseText);

      // Create response object
      const response = {
        text: this.responseText || 'Audio response',
        audio: {
          format: 'pcm16',
          data: combinedAudio.toString('base64'),
          size: combinedAudio.length
        },
        timestamp: new Date().toISOString(),
        realtime: true,
        duration: Date.now() - this.currentResponse.startTime
      };

      // Resolve the promise
      this.currentResponse.resolve(response);
      this.currentResponse = null;

    } catch (error) {
      console.error('❌ Failed to finalize audio response:', error);
      if (this.currentResponse) {
        this.currentResponse.resolve(this.getCurrentResponse());
        this.currentResponse = null;
      }
    }
  }

  // Get current response (for timeouts or partial responses)
  getCurrentResponse() {
    const totalAudioSize = this.accumulatedAudio.reduce((sum, buffer) => sum + buffer.length, 0);

    if (totalAudioSize > 0) {
      const combinedAudio = Buffer.concat(this.accumulatedAudio, totalAudioSize);
      return {
        text: this.responseText || 'Audio response',
        audio: {
          format: 'pcm16',
          data: combinedAudio.toString('base64'),
          size: combinedAudio.length
        },
        timestamp: new Date().toISOString(),
        realtime: true,
        partial: true
      };
    }

    return {
      text: this.responseText || 'Processing...',
      audio: null,
      timestamp: new Date().toISOString(),
      realtime: true,
      partial: true
    };
  }

  getConversationAnalysis() {
    return {
      isActive: this.isConnected,
      realtimeConnected: this.isRealtimeConnected,
      lastUpdate: new Date().toISOString(),
      pipeline: 'REALTIME: Direct WebSocket to OpenAI',
      features: ['Zero-latency', 'Direct audio I/O', 'Server VAD']
    };
  }

  disconnect() {
    console.log('🔌 Disconnecting OpenAI Realtime Bot...');

    if (this.realtimeWs) {
      this.realtimeWs.close();
      this.realtimeWs = null;
    }

    this.isConnected = false;
    this.isRealtimeConnected = false;
    this.audioBuffer = [];
  }
}

module.exports = TwilioOpenAIRealtimeBot;