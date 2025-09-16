import React, { useState, useEffect, useRef, useCallback } from 'react';
import { connect, createLocalVideoTrack, createLocalAudioTrack } from 'twilio-video';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Users,
  Loader2,
  AlertCircle,
  Monitor,
  MonitorOff
} from 'lucide-react';

const TwilioRoom = ({ onParticipantsChange, onRoomJoined, onRoomLeft, onMessageReceived }) => {
  // Connection state
  const [roomState, setRoomState] = useState('disconnected'); // disconnected, connecting, connected
  const [room, setRoom] = useState(null);
  const [participants, setParticipants] = useState(() => new Map());
  const [dominantSpeaker, setDominantSpeaker] = useState(null);
  const [audioTranscription, setAudioTranscription] = useState('');
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef(null);
  const [error, setError] = useState(null);
  const shouldListenRef = useRef(false);
  const isStartingRecognitionRef = useRef(false);
  const lastRecognitionStartAtRef = useRef(0);
  const lastRecognitionEndAtRef = useRef(0);

  // Local participant state
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Media tracks
  const [localVideoTrack, setLocalVideoTrack] = useState(null);
  const [localAudioTrack, setLocalAudioTrack] = useState(null);
  const [screenTrack, setScreenTrack] = useState(null);
  const [isAIBotConnected, setIsAIBotConnected] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  // Form state for joining
  const [identity, setIdentity] = useState('');
  const [roomName, setRoomName] = useState('');

  // Refs
  const localVideoRef = useRef();
  const remoteVideosRef = useRef(new Map());

  // ========================
  // AI BOT PLACEHOLDER HANDLERS (for local grid)
  // ========================

  const addBotPlaceholderParticipant = useCallback(() => {
    setParticipants(prev => {
      if (prev.has('AI-BOT-MADARA')) return prev;
      const newMap = new Map(prev);
      newMap.set('AI-BOT-MADARA', {
        identity: 'Madara Uchiha',
        sid: 'AI-BOT-MADARA',
        isAIBot: true,
        state: 'connected',
        audioTracks: new Map(),
        videoTracks: new Map()
      });
      return newMap;
    });
  }, []);

  const removeBotPlaceholderParticipant = useCallback(() => {
    setParticipants(prev => {
      if (!prev.has('AI-BOT-MADARA')) return prev;
      const newMap = new Map(prev);
      newMap.delete('AI-BOT-MADARA');
      return newMap;
    });
  }, []);

  // ========================
  // MEDIA TRACK MANAGEMENT
  // ========================

  // Initialize local media tracks
  const initializeLocalTracks = async () => {
    try {
      console.log('🎥 Initializing camera and microphone...');
      
      // Request camera permission first
      const videoTrack = await createLocalVideoTrack({
        width: 640,
        height: 480,
        frameRate: 24
      });
      console.log('✅ Camera track created successfully');

      // Request microphone permission
      const audioTrack = await createLocalAudioTrack();
      console.log('✅ Audio track created successfully');

      setLocalVideoTrack(videoTrack);
      setLocalAudioTrack(audioTrack);

      console.log('✅ Local tracks initialized and stored');

      return { videoTrack, audioTrack };

    } catch (error) {
      console.error('❌ Failed to initialize local tracks:', error);
      
      // Provide more specific error messages
      if (error.name === 'NotAllowedError') {
        throw new Error('Camera and microphone access denied. Please allow access and try again.');
      } else if (error.name === 'NotFoundError') {
        throw new Error('Camera or microphone not found. Please check your devices.');
      } else if (error.name === 'NotReadableError') {
        throw new Error('Camera or microphone is being used by another application.');
      }
      
      throw error;
    }
  };

  // Clean up local tracks
  const cleanupLocalTracks = () => {
    if (localVideoTrack) {
      localVideoTrack.stop();
      localVideoTrack.detach();
      setLocalVideoTrack(null);
    }

    if (localAudioTrack) {
      localAudioTrack.stop();
      localAudioTrack.detach();
      setLocalAudioTrack(null);
    }

    if (screenTrack) {
      screenTrack.stop();
      screenTrack.detach();
      setScreenTrack(null);
      setIsScreenSharing(false);
    }
  };

  // ========================
  // PARTICIPANT MANAGEMENT
  // ========================

  // Add participant to state
  const addParticipant = (participant) => {
    console.log(`👤 Participant connected: ${participant.identity}`);

    setParticipants(prevParticipants => {
      const newParticipants = new Map(prevParticipants);
      newParticipants.set(participant.sid, participant);
      return newParticipants;
    });

    // Attach existing tracks
    participant.tracks.forEach(publication => {
      if (publication.isSubscribed) {
        attachTrack(publication.track, participant.sid);
      }
    });

    // Listen for new tracks
    participant.on('trackSubscribed', track => {
      console.log(`📹 Track subscribed: ${track.kind} from ${participant.identity}`);
      attachTrack(track, participant.sid);
    });

    participant.on('trackUnsubscribed', track => {
      console.log(`📹 Track unsubscribed: ${track.kind} from ${participant.identity}`);
      detachTrack(track, participant.sid);
    });

    // TODO: AI INTEGRATION POINT
    // ========================
    // When a participant joins, this is where you can:
    // 1. Detect if it's the AI bot joining
    // 2. Initialize AI audio processing for human participants
    // 3. Begin real-time conversation analysis
    // 4. Set up OpenAI speech-to-text for the participant's audio
    //
    // Example:
    // if (participant.identity === 'AI-Interview-Bot') {
    //   initializeAIBot(participant);
    // } else {
    //   setupAudioAnalysis(participant);
    // }
  };

  // Remove participant from state
  const removeParticipant = (participant) => {
    console.log(`👋 Participant disconnected: ${participant.identity}`);

    setParticipants(prevParticipants => {
      const newParticipants = new Map(prevParticipants);
      newParticipants.delete(participant.sid);
      return newParticipants;
    });

    // Clean up video elements
    if (remoteVideosRef.current.has(participant.sid)) {
      const videoElement = remoteVideosRef.current.get(participant.sid);
      if (videoElement.parentNode) {
        videoElement.parentNode.removeChild(videoElement);
      }
      remoteVideosRef.current.delete(participant.sid);
    }

    // TODO: AI INTEGRATION POINT
    // ========================
    // When a participant leaves:
    // 1. Clean up AI processing resources
    // 2. Save conversation analysis
    // 3. Update interview context
  };

  // Attach track to DOM
  const attachTrack = (track, participantSid) => {
    try {
      if (track.kind === 'video') {
        let videoElement = remoteVideosRef.current.get(participantSid);

        if (!videoElement) {
          videoElement = document.createElement('video');
          videoElement.className = 'w-full h-full object-cover rounded-lg';
          videoElement.autoplay = true;
          videoElement.playsInline = true; // Important for mobile
          videoElement.muted = true; // Prevent audio feedback
          remoteVideosRef.current.set(participantSid, videoElement);
        }

        track.attach(videoElement);
      } else if (track.kind === 'audio') {
        track.attach();

        // TODO: AI INTEGRATION POINT - AUDIO PROCESSING
        // ========================
        // This is where you can inject AI audio processing:
        // 1. Get audio stream from track
        // 2. Send to OpenAI Whisper for speech-to-text
        // 3. Process conversation in real-time
        // 4. Generate AI responses
        //
        // Example:
        // const mediaStream = track.mediaStreamTrack;
        // processAudioWithAI(mediaStream, participantSid);
        console.log('🎤 Audio track attached - ready for AI processing');
      }
    } catch (error) {
      console.error('Error attaching track:', error);
    }
  };

  // Detach track from DOM
  const detachTrack = (track, participantSid) => {
    try {
      track.detach();

      if (track.kind === 'video') {
        const videoElement = remoteVideosRef.current.get(participantSid);
        if (videoElement && videoElement.parentNode) {
          videoElement.parentNode.removeChild(videoElement);
        }
        remoteVideosRef.current.delete(participantSid);
      }
    } catch (error) {
      console.error('Error detaching track:', error);
    }
  };

  // ========================
  // OPENAI AUDIO PROCESSING
  // ========================

  const processAudioWithOpenAI = useCallback(async (transcriptionText) => {
    try {
      console.log('🤖 Sending audio to OpenAI for processing:', transcriptionText);

      const response = await fetch('http://localhost:3001/process-audio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomName: room?.name,
          transcription: transcriptionText,
          participantName: identity
        }),
      });

      const data = await response.json();

      if (data.success && data.aiResponse) {
        console.log('🎙️ AI Response received:', data.aiResponse.text);

        // AI messages removed from chat - keeping chat empty for now
        // if (onMessageReceived) {
        //   onMessageReceived({
        //     id: Date.now(),
        //     sender: "AI Assistant",
        //     message: data.aiResponse.text,
        //     timestamp: new Date(),
        //   });
        // }

        // Play AI audio response
        if (data.aiResponse.audio) {
          console.log('🎵 Received AI audio response, triggering playback...');
          playAIAudioResponse(data.aiResponse.audio, data.aiResponse.text);
        } else {
          console.log('⚠️ No audio data received from AI response');
          // Fallback: try browser TTS so the user hears something
          await playBrowserTTS(data.aiResponse.text);
        }
      }

    } catch (error) {
      console.error('Error processing audio with OpenAI:', error);
    }
  }, [room, identity, onMessageReceived]);

  // ========================
  // AUDIO TRANSCRIPTION
  // ========================

  const startAudioTranscription = useCallback(() => {
    console.log('🎤 startAudioTranscription called - Room:', !!room, 'State:', roomState, 'IsListening:', isListening);

    // Only allow transcription when connected to a room
    if (!room || roomState !== 'connected') {
      console.log('❌ Transcription blocked: not connected to a room. Room:', !!room, 'State:', roomState);
      return;
    }

    // Don't start if already listening
    if (isListening) {
      console.log('⚠️ Already listening, skipping start');
      return;
    }

    // Guard against double-starts in quick succession
    if (isStartingRecognitionRef.current || recognitionRef.current) {
      console.log('⚠️ Recognition is starting or already active, skipping');
      return;
    }

    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();

      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1;
      // Remove serviceURI as it's deprecated and can cause issues
      // recognition.serviceURI = 'wss://www.google.com/speech-api/v2/recognize';

      recognition.onstart = () => {
        setIsListening(true);
        isStartingRecognitionRef.current = false;
        lastRecognitionStartAtRef.current = Date.now();
        console.log('🎤 Audio transcription started');
      };

      recognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript + ' ';
          } else {
            interimTranscript += transcript;
          }
        }

        if (finalTranscript) {
          // Remove trailing interim line before appending the finalized text to avoid duplicates
          setAudioTranscription(prev => {
            const lines = prev.split('\n');
            if (lines.length && lines[lines.length - 1].startsWith('...')) {
              lines.pop();
            }
            const base = lines.join('\n');
            const separator = base ? (base.endsWith('\n') ? '' : '\n') : '';
            return base + separator + finalTranscript.trim() + ' ';
          });
          console.log('🗣️ You said:', finalTranscript);

          // Send to OpenAI for processing if we're in a room (non-blocking)
          if (room && finalTranscript.trim().length > 2) {
            console.log('✅ Sending to AI - Room exists:', !!room, 'Text length:', finalTranscript.trim().length);
            // Process in background without blocking transcription
            setTimeout(() => processAudioWithOpenAI(finalTranscript.trim()), 10);
          } else {
            console.log('❌ Not sending to AI - Room:', !!room, 'Text length:', finalTranscript.trim().length);
          }
        }

        // Show interim results for faster feedback (single rolling line)
        if (interimTranscript && !finalTranscript) {
          setAudioTranscription(prev => {
            const lines = prev.split('\n');
            const lastLine = lines[lines.length - 1] || '';
            if (lastLine.startsWith('...')) {
              lines[lines.length - 1] = '...' + interimTranscript;
            } else {
              lines.push('...' + interimTranscript);
            }
            return lines.join('\n');
          });
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        isStartingRecognitionRef.current = false;

        // Do not auto-restart on network errors
        if (event.error === 'network') {
          recognitionRef.current = null;
          shouldListenRef.current = false;
          return;
        }

        // For certain errors, don't auto-restart
        if (['not-allowed', 'service-not-allowed', 'bad-grammar', 'language-not-supported'].includes(event.error)) {
          recognitionRef.current = null;
          shouldListenRef.current = false;
          return;
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        lastRecognitionEndAtRef.current = Date.now();
        console.log('🔇 Audio transcription ended');

        // Auto-restart only if user explicitly requested and still connected
        setTimeout(() => {
          // Cooldown to avoid flapping
          const timeSinceEnd = Date.now() - lastRecognitionEndAtRef.current;
          if (shouldListenRef.current && room && roomState === 'connected' && timeSinceEnd > 1500) {
            console.log('🔄 Auto-restarting speech recognition after end');
            startAudioTranscription();
          }
        }, 700);
      };

      recognitionRef.current = recognition;
      isStartingRecognitionRef.current = true;
      recognition.start();
      shouldListenRef.current = true;
    } else {
      console.warn('Speech Recognition not supported in this browser');
    }
  }, [room, roomState, isListening, processAudioWithOpenAI]);

  const stopAudioTranscription = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
    shouldListenRef.current = false;
    isStartingRecognitionRef.current = false;
    recognitionRef.current = null;
  };

  const playAIAudioResponse = async (audioData, textFallback) => {
    try {
      console.log('🔊 Playing AI audio response...');

      // Decode base64 data
      const binaryString = window.atob(audioData.data);

      // Check if this is browser TTS instruction
      try {
        const browserTTSData = JSON.parse(binaryString);
        console.log('📦 Parsed audio data:', browserTTSData);
        if (browserTTSData.type === 'BROWSER_TTS') {
          console.log('🎵 Detected browser TTS instruction, triggering playback...');
          await playBrowserTTS(browserTTSData.text, browserTTSData.voice);
          return;
        }
      } catch (e) {
        console.log('📦 Not JSON data, treating as regular audio');
      }

      // Regular audio handling
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const audioBlob = new Blob([bytes], { type: 'audio/mpeg' });

      // Create audio URL and play
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);

      // Pause recognition while audio plays to prevent echo/feedback loops from TTS
      const wasListening = isListening;
      if (wasListening) {
        try { recognitionRef.current?.stop(); } catch (_) {}
        shouldListenRef.current = true; // indicate we want to resume after
      }

      audio.play().then(() => {
        console.log('✅ AI audio response playing');
      }).catch(async error => {
        console.error('Error playing AI audio:', error);
        // If playback blocked or failed, fallback to browser TTS if text available
        if (audioData.text || textFallback) {
          console.log('🛟 Falling back to browser TTS for AI response');
          await playBrowserTTS(audioData.text || textFallback);
        }
      });

      // Clean up URL after playing
      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        // Attempt to resume recognition after audio completes
        setTimeout(() => {
          if (shouldListenRef.current && room && roomState === 'connected' && !isListening) {
            startAudioTranscription();
          }
        }, 500);
      };

    } catch (error) {
      console.error('Error playing AI audio response:', error);
    }
  };

  const playBrowserTTS = async (text, voice) => {
    try {
      console.log('🎵 Starting browser TTS with text:', text.substring(0, 100) + '...');

      if (!window.speechSynthesis) {
        console.error('❌ Speech synthesis not supported in this browser');
        alert('Text-to-speech is not supported in your browser. Please use Chrome, Safari, or Edge.');
        return;
      }

      // Cancel any existing speech
      window.speechSynthesis.cancel();

      // Clean text for TTS (remove markdown, stage directions, and dramatic formatting)
      const cleanText = text
        .replace(/\*\*(.+?)\*\*/g, '$1') // Remove bold markdown
        .replace(/\*(.+?)\*/g, '$1')     // Remove italic markdown
        .replace(/\(.*?\)/g, '')         // Remove parenthetical directions
        .replace(/\[.*?\]/g, '')         // Remove square bracket directions
        .replace(/_{2,}/g, '')           // Remove underscores
        .replace(/—/g, '-')              // Replace em dashes
        .replace(/\n+/g, ' ')            // Replace newlines with spaces
        .replace(/\s+/g, ' ')            // Normalize multiple spaces
        .trim();

      console.log('🧹 Cleaned text for TTS:', cleanText);

      if (!cleanText) {
        console.error('❌ No text to speak after cleaning');
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);

      // Pause recognition while speaking to avoid echo and flapping
      const wasListening = isListening;
      if (wasListening) {
        try { recognitionRef.current?.stop(); } catch (_) {}
        shouldListenRef.current = true;
      }

      // Wait for voices to load (important for some browsers)
      const loadVoices = () => {
        return new Promise((resolve) => {
          const voices = window.speechSynthesis.getVoices();
          if (voices.length > 0) {
            resolve(voices);
          } else {
            window.speechSynthesis.onvoiceschanged = () => {
              resolve(window.speechSynthesis.getVoices());
            };
          }
        });
      };

      const voices = await loadVoices();
      console.log('🎤 Available voices:', voices.map(v => v.name));

      // Find best voice for professional interviewer
      const professionalVoice = voices.find(v =>
        v.name.toLowerCase().includes('samantha') ||
        v.name.toLowerCase().includes('alex') ||
        v.name.toLowerCase().includes('daniel') ||
        v.name.toLowerCase().includes('karen') ||
        v.name.toLowerCase().includes('victoria') ||
        v.name.toLowerCase().includes('fiona') ||
        (v.lang.startsWith('en') && v.name.toLowerCase().includes('male'))
      );

      if (professionalVoice) {
        utterance.voice = professionalVoice;
        console.log('🎭 Using professional voice:', professionalVoice.name);
      } else {
        // Fallback to any English voice
        const englishVoice = voices.find(v => v.lang.startsWith('en'));
        if (englishVoice) {
          utterance.voice = englishVoice;
          console.log('🎭 Using English voice:', englishVoice.name);
        } else {
          console.log('🎭 Using default voice');
        }
      }

      utterance.pitch = 1.0;  // Normal pitch for professional tone
      utterance.rate = 0.95;  // Slightly slower for clarity
      utterance.volume = 1.0;

      utterance.onstart = () => {
        console.log('✅ Browser TTS started speaking');
      };

      utterance.onend = () => {
        console.log('✅ Browser TTS completed speaking');
        // Try to resume recognition shortly after TTS completes
        setTimeout(() => {
          if (shouldListenRef.current && room && roomState === 'connected' && !isListening) {
            startAudioTranscription();
          }
        }, 500);
      };

      utterance.onerror = (error) => {
        console.error('❌ Browser TTS error:', error);
      };

      // Force speech synthesis to start
      setTimeout(() => {
        console.log('🗣️ Attempting to speak...');

        // Check if speech synthesis is ready
        if (window.speechSynthesis.speaking) {
          console.log('⚠️ Speech synthesis already speaking, canceling first');
          window.speechSynthesis.cancel();
          setTimeout(() => {
            window.speechSynthesis.speak(utterance);
          }, 100);
        } else {
          window.speechSynthesis.speak(utterance);
        }

        // Double-check after a moment
        setTimeout(() => {
          if (!window.speechSynthesis.speaking) {
            console.error('❌ Speech synthesis failed to start - may need user interaction');
            console.log('💡 Try clicking the "Test TTS" button first to enable audio');
          }
        }, 500);
      }, 100);

    } catch (error) {
      console.error('❌ Error with browser TTS:', error);
    }
  };

  // ========================
  // AI BOT AUTO-JOIN
  // ========================

  const connectMadaraBot = async (roomName) => {
    try {
      console.log('🤖 Connecting Madara Uchiha AI Bot to room:', roomName);

      // Add placeholder immediately for better UX
      addBotPlaceholderParticipant();
      setIsAIBotConnected(true);

      const response = await fetch('http://localhost:3001/connect-ai-bot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          roomName: roomName
        }),
      });

      const data = await response.json();

      if (data.success) {
        setIsAIBotConnected(true);
        addBotPlaceholderParticipant();
        console.log('✅ Madara Uchiha AI Bot connected successfully');
        console.log('🤖 Bot capabilities:', data.capabilities);
        console.log('🎯 Bot status:', data.botStatus);
        
        // System messages removed from chat - keeping chat empty for now
        // if (onMessageReceived) {
        //   onMessageReceived({
        //     id: Date.now(),
        //     sender: "System",
        //     message: `🤖 ${data.botIdentity} AI Assistant has joined the room.`,
        //     timestamp: new Date(),
        //   });
        // }

        // Start polling for bot status and messages
        startBotStatusPolling(roomName);
      } else {
        console.error('Failed to connect AI bot:', data.error);
        setError(`AI Bot connection failed: ${data.error}`);
        setIsAIBotConnected(false);
        removeBotPlaceholderParticipant();
      }
    } catch (error) {
      console.error('Error connecting Madara bot:', error);
      setError(`Failed to connect AI bot: ${error.message}`);
      setIsAIBotConnected(false);
      removeBotPlaceholderParticipant();
    }
  };

  // Poll for AI bot status and conversation updates
  const startBotStatusPolling = (roomName) => {
    const pollInterval = setInterval(async () => {
      try {
        const response = await fetch(`http://localhost:3001/ai-bot-status/${roomName}`);
        const data = await response.json();
        
        if (data.success && data.isConnected) {
          setIsAIBotConnected(true);
          addBotPlaceholderParticipant();
          // Check for new AI messages
          const analysis = data.analysis;
          
          // Suppress AI chat messages in the chat panel per request
        } else if (!data.isConnected) {
          // Bot disconnected, stop polling
          clearInterval(pollInterval);
          setIsAIBotConnected(false);
          removeBotPlaceholderParticipant();
        }
      } catch (error) {
        console.error('Error polling bot status:', error);
      }
    }, 3000); // Poll every 3 seconds for faster updates

    // Store interval to clear it later
    window.botPollingInterval = pollInterval;
  };

  // ========================
  // ROOM CONNECTION
  // ========================

  // Get access token from backend
  const getAccessToken = async (identity, roomName) => {
    try {
      const response = await fetch('http://localhost:3001/get-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          identity: identity,
          roomName: roomName
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to get access token');
      }

      return data.token;
    } catch (error) {
      console.error('Error getting access token:', error);
      throw error;
    }
  };

  // Join room
  const joinRoom = async () => {
    console.log('🚀🚀🚀 JOINROOM FUNCTION CALLED! 🚀🚀🚀');
    console.log('🚀 Starting joinRoom function');
    console.log('📊 Current state - identity:', identity, 'roomName:', roomName, 'roomState:', roomState);
    
    if (!identity.trim() || !roomName.trim()) {
      setError('Please provide both identity and room name');
      return;
    }

    // Prevent duplicate joins
    if (roomState === 'connecting' || roomState === 'connected') {
      console.log('⚠️ Already connecting or connected to room, state:', roomState);
      return;
    }

    try {
      console.log('✅ Setting room state to connecting');
      setRoomState('connecting');
      setError(null);

      // Initialize local tracks
      const { videoTrack, audioTrack } = await initializeLocalTracks();

      // Get access token
      console.log('🎫 Getting access token...');
      const token = await getAccessToken(identity.trim(), roomName.trim());
      console.log('✅ Access token received');

      // Connect to room
      const connectOptions = {
        name: roomName.trim(),
        audio: true,
        video: true,
        dominantSpeaker: true,
        networkQuality: true,
        preferredVideoCodecs: ['VP8'],
        preferredAudioCodecs: ['opus'],
        tracks: [audioTrack, videoTrack]
      };

      console.log('🔄 Attempting to connect to Twilio with token and options...');
      console.log('🔧 Connect options:', connectOptions);
      console.log('🎫 Token preview:', token.substring(0, 50) + '...');

      const connectedRoom = await connect(token, connectOptions);
      console.log('🔗 Twilio connect returned room object:', connectedRoom);

      console.log(`🎉 Connected to room: ${connectedRoom.name}`);
      console.log('📊 Room stats:', { name: connectedRoom.name, sid: connectedRoom.sid, state: connectedRoom.state });
      console.log('👥 Existing participants in room:', connectedRoom.participants.size);
      console.log('✅ Setting room state to connected');

      // Set both room and state together for immediate effect
      setRoom(connectedRoom);
      setRoomState('connected');

      console.log('✅ Room state should now be connected');
      console.log('🔍 Room object set:', !!connectedRoom);

      // Add existing participants
      connectedRoom.participants.forEach(addParticipant);

      // Set up room event listeners
      connectedRoom.on('participantConnected', addParticipant);
      connectedRoom.on('participantDisconnected', removeParticipant);
      connectedRoom.on('dominantSpeakerChanged', participant => {
        console.log('🗣️ Dominant speaker changed:', participant?.identity || 'none');
        setDominantSpeaker(participant);
      });

      connectedRoom.on('disconnected', (room, error) => {
        console.log('📞 Disconnected from room:', room.name, error);
        handleRoomDisconnected();
      });

      // Attach local video after successful room connection
      if (localVideoRef.current && videoTrack) {
        try {
          videoTrack.attach(localVideoRef.current);
          console.log('✅ Local video attached to DOM');
        } catch (error) {
          console.log('Error attaching local video:', error.message);
        }
      }

      // Enable audio context immediately
      if (window.speechSynthesis) {
        try {
          window.speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); // Minimal utterance to enable audio
          console.log('✅ Audio context enabled');
        } catch (e) {
          console.log('⚠️ Audio context enable failed:', e);
        }
      }

      // Speech recognition will be started by a guarded effect when connected

      // Auto-join AI bot immediately (non-blocking)
      setTimeout(() => connectMadaraBot(roomName.trim()), 100);

      // Notify parent component
      if (onRoomJoined) {
        onRoomJoined({
          roomName: connectedRoom.name,
          identity: identity,
          participants: connectedRoom.participants.size
        });
      }

    } catch (error) {
      console.error('❌ Failed to join room:', error);
      console.error('❌ Error details:', error.stack);
      console.error('❌ Error name:', error.name);
      console.error('❌ Room state was:', roomState);
      console.error('❌ Error occurred during step:', error.code || 'unknown');

      // Check if it's a Twilio-specific error
      if (error.code) {
        console.error('🚨 Twilio Error Code:', error.code);
      }

      setError(`Failed to join room: ${error.message}`);
      setRoomState('disconnected');
      cleanupLocalTracks();
    }
  };

  // Leave room
  const leaveRoom = () => {
    if (room && room.state !== 'disconnected') {
      try { room.disconnect(); } catch (_) {}
    }
    stopAudioTranscription();
    handleRoomDisconnected();
  };

  // Handle room disconnection
  const handleRoomDisconnected = () => {
    cleanupLocalTracks();
    setRoom(null);

    // Reset participants to empty list
    setParticipants(new Map());

    setDominantSpeaker(null);
    setRoomState('disconnected');
    remoteVideosRef.current.clear();
    
    // Clear bot polling interval when leaving room
    if (window.botPollingInterval) {
      clearInterval(window.botPollingInterval);
      window.botPollingInterval = null;
    }

    if (onRoomLeft) {
      onRoomLeft();
    }
  };

  // Keep parent informed of participant/local state changes without causing loops
  const lastParticipantsKeyRef = useRef('');

  useEffect(() => {
    if (!onParticipantsChange) return;
    if (!room || roomState !== 'connected') return;

    const participantList = Array.from(participants.values()).map(p => ({
      sid: p.sid,
      identity: p.identity,
      isLocal: false,
      audioEnabled: p.audioTracks ? (p.audioTracks.size > 0 && Array.from(p.audioTracks.values())[0]?.isEnabled) : !!p.isAIBot,
      videoEnabled: p.videoTracks ? (p.videoTracks.size > 0 && Array.from(p.videoTracks.values())[0]?.isEnabled) : false,
    }));

    participantList.unshift({
      sid: 'local',
      identity: identity,
      isLocal: true,
      audioEnabled: isAudioEnabled,
      videoEnabled: isVideoEnabled,
    });

    if (isAIBotConnected) {
      participantList.push({
        sid: 'AI-BOT-MADARA',
        identity: 'Madara Uchiha',
        isLocal: false,
        audioEnabled: false,
        videoEnabled: false,
        isAIBot: true
      });
    }

    // Create a stable key to detect changes
    const key = JSON.stringify(participantList.map(p => ({ s: p.sid, i: p.identity, l: !!p.isLocal, a: !!p.audioEnabled, v: !!p.videoEnabled })));
    if (key === lastParticipantsKeyRef.current) return;
    lastParticipantsKeyRef.current = key;

    onParticipantsChange(participantList);
  }, [onParticipantsChange, participants, identity, isAudioEnabled, isVideoEnabled, isAIBotConnected, room, roomState]);

  // Auto-start speech recognition when room becomes connected (single guarded start)
  useEffect(() => {
    if (!room || roomState !== 'connected') return;
    if (isListening || isStartingRecognitionRef.current || recognitionRef.current) return;
    console.log('🎤 Room connected! Starting speech recognition (guarded)...');
    startAudioTranscription();
  }, [room, roomState, isListening, startAudioTranscription]);

  // ========================
  // MEDIA CONTROLS
  // ========================

  // Start recording via backend recording rules
  const startRecording = async () => {
    try {
      if (!room?.name) {
        setError('Room not connected.');
        return;
      }
      const response = await fetch(`http://localhost:3001/rooms/${encodeURIComponent(room.name)}/recordings/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to start recording');
      }
      setIsRecording(true);
      console.log('🎥 Recording started:', data);

      // Also start local transcription if not already running
      if (!isListening) {
        startAudioTranscription();
      }
    } catch (err) {
      console.error('Start recording error:', err);
      setError(`Start recording failed: ${err.message}`);
    }
  };

  // Stop recording via backend recording rules
  const stopRecording = async () => {
    try {
      if (!room?.name) {
        setError('Room not connected.');
        return;
      }
      const response = await fetch(`http://localhost:3001/rooms/${encodeURIComponent(room.name)}/recordings/stop`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to stop recording');
      }
      setIsRecording(false);
      console.log('⏹️ Recording stopped:', data);

      // Also stop local transcription
      if (isListening) {
        stopAudioTranscription();
      }
    } catch (err) {
      console.error('Stop recording error:', err);
      setError(`Stop recording failed: ${err.message}`);
    }
  };

  // Toggle video
  const toggleVideo = async () => {
    if (localVideoTrack) {
      if (isVideoEnabled) {
        localVideoTrack.disable();
      } else {
        localVideoTrack.enable();
      }
      setIsVideoEnabled(!isVideoEnabled);
    }
  };

  // Toggle audio
  const toggleAudio = async () => {
    if (localAudioTrack) {
      if (isAudioEnabled) {
        localAudioTrack.disable();
      } else {
        localAudioTrack.enable();
      }
      setIsAudioEnabled(!isAudioEnabled);
    }
  };

  // Toggle screen sharing
  const toggleScreenShare = async () => {
    try {
      if (isScreenSharing) {
        // Stop screen sharing
        if (screenTrack) {
          room.localParticipant.unpublishTrack(screenTrack);
          screenTrack.stop();
          setScreenTrack(null);
        }

        // Re-publish camera video if it exists
        if (localVideoTrack) {
          await room.localParticipant.publishTrack(localVideoTrack);
        }

        setIsScreenSharing(false);
      } else {
        // Start screen sharing - simplified approach
        try {
          const screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: false // Disable audio for now to avoid complications
          });

          const videoTrack = screenStream.getVideoTracks()[0];
          if (videoTrack && room) {
            // Unpublish camera video first
            if (localVideoTrack) {
              room.localParticipant.unpublishTrack(localVideoTrack);
            }

            // For now, we'll use a simple approach - this can be enhanced later
            setIsScreenSharing(true);

            // Handle screen share ending
            videoTrack.onended = () => {
              setIsScreenSharing(false);
              // Re-publish camera video
              if (localVideoTrack && room) {
                room.localParticipant.publishTrack(localVideoTrack);
              }
            };
          }
        } catch (screenError) {
          console.log('Screen sharing not supported or cancelled:', screenError.message);
        }
      }
    } catch (error) {
      console.error('Screen sharing error:', error);
      setError('Screen sharing not supported');
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (room) {
        room.disconnect();
      }
      cleanupLocalTracks();
      
      // Clear bot polling interval
      if (window.botPollingInterval) {
        clearInterval(window.botPollingInterval);
        window.botPollingInterval = null;
      }
    };
  }, []);

  // ========================
  // RENDER METHODS
  // ========================

  // Render join form
  const renderJoinForm = () => (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 p-8 max-w-md mx-auto">
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Video className="w-8 h-8 text-blue-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">Join Interview Room</h2>
        <p className="text-slate-600">Enter your details to join the video interview</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center">
          <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
          <span className="text-red-700 text-sm">{error}</span>
        </div>
      )}

      <form onSubmit={(e) => {
        console.log('📝 FORM SUBMITTED!');
        e.preventDefault();
        console.log('📝 preventDefault called, about to call joinRoom...');
        joinRoom();
      }} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Your Name
          </label>
          <input
            type="text"
            value={identity}
            onChange={(e) => setIdentity(e.target.value)}
            placeholder="Enter your name"
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Room Name
          </label>
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder="interview-room-123"
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <button
          type="submit"
          onClick={(e) => {
            console.log('🔵 BUTTON CLICKED!');
            console.log('🔵 Button disabled?', roomState === 'connecting');
            console.log('🔵 Current roomState:', roomState);
          }}
          disabled={roomState === 'connecting' || roomState === 'connected' || !!room}
          className="w-full bg-gradient-to-r from-blue-500 to-blue-600 text-white py-3 px-4 rounded-lg hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg font-medium"
        >
          {roomState === 'connecting' ? (
            <div className="flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Joining Room...
            </div>
          ) : (
            'Join Interview'
          )}
        </button>
      </form>

      <div className="mt-6 text-center text-sm text-slate-500">
        <p>🎥 Camera and microphone access required</p>
        <p>🤖 AI Interview Bot will join automatically</p>
      </div>
    </div>
  );

  // Render video grid
  const renderVideoGrid = () => {
    const participantArray = Array.from(participants.values());
    const totalParticipants = participantArray.length + 1; // +1 for local participant

    return (
      <div className="bg-slate-900 rounded-xl overflow-hidden shadow-2xl">
        {/* Room header */}
        <div className="bg-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
            <h3 className="text-white font-semibold">Interview Room: {room?.name}</h3>
            <span className="bg-slate-700 text-slate-300 px-2 py-1 rounded-full text-xs">
              <Users className="w-3 h-3 inline mr-1" />
              {totalParticipants} participants
            </span>
          </div>

          <div className="text-slate-400 text-sm">
            Connected as: <span className="text-white font-medium">{identity}</span>
          </div>
        </div>

        {/* Video grid */}
        <div className={`p-4 grid gap-4 ${
          totalParticipants <= 2 ? 'grid-cols-1 md:grid-cols-2' :
          totalParticipants <= 4 ? 'grid-cols-2' :
          'grid-cols-2 lg:grid-cols-3'
        }`}>
          {/* Local participant */}
          <div className="relative aspect-video bg-slate-800 rounded-lg overflow-hidden">
            <video
              ref={localVideoRef}
              className="w-full h-full object-cover"
              muted
              autoPlay
            />
            <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white px-2 py-1 rounded text-sm">
              {identity} (You)
            </div>
            <div className="absolute top-2 right-2 flex space-x-1">
              {!isAudioEnabled && <MicOff className="w-4 h-4 text-red-400" />}
              {!isVideoEnabled && <VideoOff className="w-4 h-4 text-red-400" />}
              {isScreenSharing && <Monitor className="w-4 h-4 text-blue-400" />}
            </div>
          </div>

          {/* Remote participants */}
          {participantArray.map(participant => (
            <ParticipantVideo
              key={participant.sid}
              participant={participant}
              isDominantSpeaker={dominantSpeaker?.sid === participant.sid}
              videoElement={remoteVideosRef.current.get(participant.sid)}
            />
          ))}

          {/* Empty slots for AI bot if not connected */}
          {totalParticipants < 1 && (
            <div className="relative aspect-video bg-slate-800 rounded-lg overflow-hidden border-2 border-dashed border-slate-600 flex items-center justify-center">
              <div className="text-center text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2" />
                <p className="text-sm">Waiting for AI Interview Bot...</p>
              </div>
            </div>
          )}
        </div>

        {/* Media controls */}
        <div className="bg-slate-800 px-6 py-4 flex items-center justify-center space-x-4">
          <button
            onClick={toggleAudio}
            className={`p-3 rounded-full transition-all ${
              isAudioEnabled
                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                : 'bg-red-500 hover:bg-red-600 text-white'
            }`}
            title={isAudioEnabled ? 'Mute' : 'Unmute'}
          >
            {isAudioEnabled ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
          </button>

          <button
            onClick={toggleVideo}
            className={`p-3 rounded-full transition-all ${
              isVideoEnabled
                ? 'bg-slate-700 hover:bg-slate-600 text-white'
                : 'bg-red-500 hover:bg-red-600 text-white'
            }`}
            title={isVideoEnabled ? 'Turn off camera' : 'Turn on camera'}
          >
            {isVideoEnabled ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          </button>

          <button
            onClick={toggleScreenShare}
            className={`p-3 rounded-full transition-all ${
              isScreenSharing
                ? 'bg-blue-500 hover:bg-blue-600 text-white'
                : 'bg-slate-700 hover:bg-slate-600 text-white'
            }`}
            title={isScreenSharing ? 'Stop sharing' : 'Share screen'}
          >
            {isScreenSharing ? <MonitorOff className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
          </button>

          <div className="h-8 w-px bg-slate-600 mx-2"></div>

          {/* Recording controls */}
          {room && (
            <button
              onClick={() => (isRecording ? stopRecording() : startRecording())}
              className={`p-3 rounded-full transition-all ${
                isRecording
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-slate-700 hover:bg-slate-600 text-white'
              }`}
              title={isRecording ? 'Stop Recording' : 'Start Recording'}
            >
              {isRecording ? '⏹️' : '⏺️'}
            </button>
          )}

          <button
            onClick={leaveRoom}
            className="p-3 rounded-full bg-red-500 hover:bg-red-600 text-white transition-all"
            title="Leave room"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
          {/* Test TTS to unlock audio autoplay policies */}
          <button
            onClick={() => playBrowserTTS('Audio unlocked. Hello! I am ready to speak when needed.')}
            className="ml-2 px-3 py-2 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs"
            title="Test TTS"
          >
            Test TTS
          </button>
        </div>

        {/* Audio Transcription Display */}
        <div className="bg-slate-800 px-6 py-4 border-t border-slate-700">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center space-x-2">
              <h4 className="text-white font-medium">AI Voice Interview (Automatic)</h4>
              {isListening && (
                <div className="flex items-center space-x-1 text-green-400">
                  <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
                  <span className="text-xs">Transcribing mic...</span>
                </div>
              )}
            </div>
            <div className="flex space-x-2">
              {/* Status indicator only - transcription is automatic */}
              <div
                className={`px-3 py-1 rounded text-xs font-medium ${
                  isListening
                    ? 'bg-green-500 text-white'
                    : 'bg-slate-600 text-gray-300'
                }`}
              >
                Auto-Transcription: {isListening ? 'Active' : 'Inactive'}
              </div>
              {room && (
                <button
                  onClick={() => (isRecording ? stopRecording() : startRecording())}
                  className={`px-3 py-1 rounded text-xs font-medium transition-all ${
                    isRecording ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-slate-600 hover:bg-slate-700 text-white'
                  }`}
                >
                  {isRecording ? 'Stop Room Recording' : 'Start Room Recording'}
                </button>
              )}
              <button
                onClick={() => {
                  setAudioTranscription('');
                }}
                className="px-3 py-1 rounded text-xs font-medium bg-slate-600 hover:bg-slate-700 text-white transition-all"
              >
                Clear
              </button>
            </div>
          </div>
          <div className="bg-slate-900 rounded-lg p-3 min-h-20 max-h-32 overflow-y-auto">
            {audioTranscription ? (
              <div className="space-y-1">
                <p className="text-slate-300 text-sm leading-relaxed whitespace-pre-line">{audioTranscription}</p>
                <div className="text-xs text-slate-500 mt-2">
                  📝 Transcription is being processed by AI for interview analysis
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-slate-500 text-sm italic mb-2">
                  {isListening ? 'Listening for speech...' : 'Automatic speech recognition will start when you join the room'}
                </p>
                <div className="text-xs text-slate-600">
                  🎯 AI will analyze your responses automatically • 🎥 No buttons needed - just speak naturally
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  console.log('🎯 RENDER - Current room state:', roomState);
  console.log('🎯 RENDER - Room object exists:', !!room);
  console.log('🎯 RENDER - Will show:', (roomState === 'disconnected' && !room) ? 'JOIN FORM' : 'VIDEO GRID');

  return (
    <div className="w-full h-full">
      {(roomState === 'disconnected' && !room) ? renderJoinForm() : renderVideoGrid()}
    </div>
  );
};

// Participant video component
const ParticipantVideo = ({ participant, isDominantSpeaker, videoElement }) => {
  const videoRef = useRef();

  useEffect(() => {
    if (videoElement && videoRef.current) {
      // Clear any existing video elements first
      while (videoRef.current.firstChild) {
        videoRef.current.removeChild(videoRef.current.firstChild);
      }
      videoRef.current.appendChild(videoElement);
    }

    return () => {
      if (videoElement && videoElement.parentNode) {
        try {
          videoElement.parentNode.removeChild(videoElement);
        } catch (error) {
          console.log('Video element already removed:', error.message);
        }
      }
    };
  }, [videoElement]);

  const hasVideo = participant.videoTracks && participant.videoTracks.size > 0 &&
    Array.from(participant.videoTracks.values())[0]?.isSubscribed;
  const hasAudio = participant.audioTracks && participant.audioTracks.size > 0 &&
    Array.from(participant.audioTracks.values())[0]?.isSubscribed;

  return (
    <div className={`relative aspect-video bg-slate-800 rounded-lg overflow-hidden ${
      isDominantSpeaker ? 'ring-2 ring-green-500' : ''
    }`}>
      {hasVideo ? (
        <div ref={videoRef} className="w-full h-full" />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          {participant.isAIBot || participant.identity === 'Madara Uchiha' ? (
            <div className="text-center">
              <div className="w-24 h-24 bg-gradient-to-br from-red-600 to-purple-600 rounded-full flex items-center justify-center mb-2 mx-auto animate-pulse">
                <span className="text-white text-2xl">🤖</span>
              </div>
              <div className="text-red-400 font-semibold text-sm">AI Interviewer</div>
              <div className="text-slate-400 text-xs">Madara Uchiha</div>
            </div>
          ) : (
            <div className="w-16 h-16 bg-slate-600 rounded-full flex items-center justify-center">
              <span className="text-white text-lg font-semibold">
                {participant.identity.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white px-2 py-1 rounded text-sm">
        {participant.identity}
        {(participant.isAIBot || participant.identity === 'Madara Uchiha') && ' 🤖'}
      </div>

      <div className="absolute top-2 right-2 flex space-x-1">
        {!hasAudio && <MicOff className="w-4 h-4 text-red-400" />}
        {isDominantSpeaker && <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />}
      </div>
    </div>
  );
};

export default TwilioRoom;