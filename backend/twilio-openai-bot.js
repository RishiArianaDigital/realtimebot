const OpenAI = require('openai');

class TwilioOpenAIBot {
  constructor(token, roomName, openaiApiKey) {
    this.token = token;
    this.roomName = roomName;
    this.identity = 'Madara-Uchiha-AI';
    this.isConnected = false;

    // OpenAI client
    this.openai = new OpenAI({
      apiKey: openaiApiKey
    });

    // Conversation context for GPT
    this.conversationHistory = [
      {
        role: 'system',
        content: `You are Madara Uchiha, a legendary ninja who is now conducting professional interviews. You maintain the wisdom and intensity of Madara while being professional. Ask insightful interview questions about technical skills, problem-solving abilities, and experience. Keep responses concise (1-2 sentences) and engaging. Be direct but respectful.`
      }
    ];

    this.lastProcessedAudio = null;
    this.audioBuffer = [];

    console.log('🤖 Twilio-OpenAI Bot initialized for room:', roomName);
  }

  async connect() {
    try {
      console.log('✅ OpenAI Bot simulated connection for room:', this.roomName);
      this.isConnected = true;

      // Generate initial greeting
      await this.generateGreeting();

      return {
        success: true,
        roomName: this.roomName,
        botIdentity: this.identity,
        features: ['Real-time audio processing', 'GPT-4 responses', 'Text-to-speech']
      };

    } catch (error) {
      console.error('❌ Failed to initialize OpenAI Bot:', error);
      this.isConnected = false;
      throw error;
    }
  }

  async generateGreeting() {
    const greeting = await this.processWithGPT("Generate an initial greeting for starting an interview. The interviewer should introduce themselves as Madara Uchiha and ask the candidate to begin with their introduction.");

    console.log('🎙️ AI Greeting:', greeting);
    return greeting;
  }

  // Process audio from frontend transcription
  async processAudioTranscription(transcriptionText, participantName) {
    try {
      if (!transcriptionText || transcriptionText.trim().length < 5) {
        return null; // Skip very short transcriptions
      }

      console.log(`🎤 Processing audio from ${participantName}: ${transcriptionText}`);

      // Add to conversation history
      this.conversationHistory.push({
        role: 'user',
        content: `${participantName}: ${transcriptionText}`
      });

      // Generate AI response
      const aiResponse = await this.processWithGPT(transcriptionText);

      // Convert to speech
      if (aiResponse) {
        const audioData = await this.textToSpeech(aiResponse);
        return {
          text: aiResponse,
          audio: audioData,
          timestamp: new Date().toISOString()
        };
      }

      return null;

    } catch (error) {
      console.error('Error processing audio transcription:', error);
      return null;
    }
  }

  async processWithGPT(userInput) {
    try {
      console.log('🧠 Processing with GPT-4...');

      // Create a focused prompt for interview context
      const messages = [
        ...this.conversationHistory,
        {
          role: 'user',
          content: userInput
        }
      ];

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o', // Using GPT-4o (latest model)
        messages: messages,
        max_tokens: 150,
        temperature: 0.7,
        presence_penalty: 0.3,
        frequency_penalty: 0.3
      });

      const aiResponse = completion.choices[0].message.content.trim();

      // Add AI response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: aiResponse
      });

      // Keep conversation history manageable (last 20 messages)
      if (this.conversationHistory.length > 21) { // 1 system + 20 messages
        this.conversationHistory = [
          this.conversationHistory[0], // Keep system message
          ...this.conversationHistory.slice(-20)
        ];
      }

      console.log(`💭 AI Response: ${aiResponse}`);
      return aiResponse;

    } catch (error) {
      console.error('Error with GPT processing:', error);
      return "I apologize, but I'm having difficulty processing your response. Could you please repeat that?";
    }
  }

  async textToSpeech(text) {
    try {
      console.log('🔊 Converting text to speech...');

      const mp3 = await this.openai.audio.speech.create({
        model: 'tts-1',
        voice: 'onyx', // Deep voice suitable for Madara
        input: text,
        speed: 1.0
      });

      // Convert to base64 for transmission
      const buffer = Buffer.from(await mp3.arrayBuffer());
      const base64Audio = buffer.toString('base64');

      console.log('✅ Audio generated successfully');

      return {
        format: 'mp3',
        data: base64Audio,
        size: buffer.length
      };

    } catch (error) {
      console.error('Text-to-speech error:', error);
      return null;
    }
  }

  // Generate interview questions based on conversation context
  async generateInterviewQuestion() {
    try {
      const questionPrompt = "Based on our conversation so far, generate a thoughtful follow-up interview question that explores the candidate's skills, experience, or problem-solving approach. Keep it concise and professional.";

      const question = await this.processWithGPT(questionPrompt);
      return question;

    } catch (error) {
      console.error('Error generating interview question:', error);
      return "Tell me about a challenging project you've worked on recently and how you approached solving it.";
    }
  }

  getConversationAnalysis() {
    return {
      conversationHistory: this.conversationHistory.slice(1), // Exclude system message
      totalMessages: this.conversationHistory.length - 1,
      isActive: this.isConnected,
      lastUpdate: new Date().toISOString(),
      topics: this.extractTopics(),
      sentiment: 'neutral' // Could be enhanced with sentiment analysis
    };
  }

  extractTopics() {
    // Simple topic extraction from conversation
    const userMessages = this.conversationHistory
      .filter(msg => msg.role === 'user')
      .map(msg => msg.content.toLowerCase());

    const topics = [];
    const keywords = ['javascript', 'react', 'node', 'python', 'project', 'experience', 'skills', 'problem', 'challenge'];

    keywords.forEach(keyword => {
      if (userMessages.some(msg => msg.includes(keyword))) {
        topics.push(keyword);
      }
    });

    return topics;
  }

  disconnect() {
    console.log('🔌 Disconnecting OpenAI Bot...');
    this.isConnected = false;
    this.conversationHistory = [this.conversationHistory[0]]; // Keep only system message
    this.audioBuffer = [];
  }
}

module.exports = TwilioOpenAIBot;