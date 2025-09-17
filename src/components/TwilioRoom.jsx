import React, { useState, useEffect, useRef } from 'react';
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

const TwilioRoom = ({ onParticipantsChange, onRoomJoined, onRoomLeft }) => {
  // Connection state
  const [roomState, setRoomState] = useState('disconnected'); // disconnected, connecting, connected
  const [room, setRoom] = useState(null);
  const [participants, setParticipants] = useState(() => new Map());
  const [dominantSpeaker, setDominantSpeaker] = useState(null);
  const [error, setError] = useState(null);

  // Local participant state
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  // Media tracks
  const [localVideoTrack, setLocalVideoTrack] = useState(null);
  const [localAudioTrack, setLocalAudioTrack] = useState(null);
  const [screenTrack, setScreenTrack] = useState(null);
  const [isRecording, setIsRecording] = useState(false);

  // Form state for joining
  const [identity, setIdentity] = useState('');
  const [roomName, setRoomName] = useState('');

  // Speech recognition state
  const [isListening, setIsListening] = useState(false);
  const [transcription, setTranscription] = useState('');
  const [recognition, setRecognition] = useState(null);

  // Bot status
  const [botConnected, setBotConnected] = useState(false);

  // Voice AI integration
  const [voiceServerConnected, setVoiceServerConnected] = useState(false);
  const [voiceServerWs, setVoiceServerWs] = useState(null);
  const [isBotSpeaking, setIsBotSpeaking] = useState(false);
  const [voiceConfig, setVoiceConfig] = useState(null); // eslint-disable-line no-unused-vars

  // Audio playback
  const [audioContext, setAudioContext] = useState(null);
  const [audioBufferQueue, setAudioBufferQueue] = useState([]); // eslint-disable-line no-unused-vars
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [currentAudioSource, setCurrentAudioSource] = useState(null);

  // Ref to store audio context for immediate access (prevents multiple contexts)
  const audioContextRef = useRef(null);

  // Ref to track audio playing state immediately (prevents race conditions)
  const isPlayingAudioRef = useRef(false);

  // Ref to hold current source synchronously to avoid stale state in callbacks
  const currentAudioSourceRef = useRef(null);

  // Ref to indicate server signaled no more chunks for current utterance
  const serverFinishedRef = useRef(false);

  // Gate: ignore recognition results for a short time after starting
  const recognitionReadyAtRef = useRef(0);

  // Refs
  const localVideoRef = useRef();
  const remoteVideosRef = useRef(new Map());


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

  };

  // Add Madara bot as a placeholder participant
  const addMadaraBotParticipant = () => {
    const botParticipant = {
      sid: 'madara-bot-sid',
      identity: 'Madara-Uchiha',
      audioTracks: new Map(),
      videoTracks: new Map(),
      isBot: true
    };

    console.log(`🤖 Adding Madara bot as placeholder participant`);

    setParticipants(prevParticipants => {
      const newParticipants = new Map(prevParticipants);
      newParticipants.set(botParticipant.sid, botParticipant);
      return newParticipants;
    });
  };

  // Initialize speech recognition
  const initializeSpeechRecognition = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      console.warn('Speech recognition not supported in this browser');
      return null;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognitionInstance = new SpeechRecognition();

    recognitionInstance.continuous = true;
    recognitionInstance.interimResults = true;
    recognitionInstance.lang = 'en-US';

    recognitionInstance.onstart = () => {
      console.log('🎤 Speech recognition started');
      setIsListening(true);
    };

    recognitionInstance.onresult = (event) => {
      // Don't process results if bot is speaking
      if (isBotSpeaking || isPlayingAudio) {
        console.log('🤐 Ignoring speech recognition while bot is speaking');
        return;
      }

      // Ignore early noise right after starting recognition
      if (Date.now() < recognitionReadyAtRef.current) {
        return;
      }

      let finalTranscript = '';
      let lastConfidence = undefined;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        const confidence = typeof event.results[i][0].confidence === 'number' ? event.results[i][0].confidence : undefined;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
          lastConfidence = confidence;
        }
      }

      const cleaned = finalTranscript ? finalTranscript.trim() : '';
      if (cleaned && cleaned.length > 0) {
        // Basic filters to avoid false positives (short, filler, low confidence)
        const normalized = cleaned.toLowerCase().replace(/[^a-z\s']/g, '').trim();
        const words = normalized.split(/\s+/).filter(Boolean);
        const fillerSet = new Set(['ok','okay','cool','yeah','yup','yep','sure','nice','great','awesome','hmm','uh','um','huh','alright']);
        const isFillerOnly = words.length === 1 && fillerSet.has(words[0]);
        const tooShort = words.length < 2 || normalized.length < 8;
        const lowConfidence = typeof lastConfidence === 'number' && lastConfidence < 0.6;

        if (isFillerOnly || tooShort || lowConfidence) {
          console.log('🛑 Ignoring short/filler/low-confidence transcript:', { cleaned, lastConfidence });
          return;
        }

        setTranscription(prev => prev + cleaned + ' ');
        console.log('🎤 Final transcript:', cleaned);

        // Send the transcript to the voice server for OpenAI processing
        if (voiceServerWs && voiceServerWs.readyState === WebSocket.OPEN && !isBotSpeaking) {
          voiceServerWs.send(JSON.stringify({
            event: 'user_speech_text',
            text: cleaned,
            timestamp: Date.now()
          }));
          console.log('📤 Sent speech text to voice server:', cleaned);
        } else {
          console.log('🔇 Voice server not ready or bot speaking, transcript not sent');
        }
      }
    };

    recognitionInstance.onerror = (event) => {
      console.error('Speech recognition error:', event.error);
      // Only update listening state, don't trigger other side effects
      setIsListening(false);

      // Don't show alerts for common errors to avoid room disconnection
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        console.warn('Speech recognition failed:', event.error);
      }
    };

    recognitionInstance.onend = () => {
      console.log('🎤 Speech recognition ended');
      setIsListening(false);
    };

    return recognitionInstance;
  };

  // Start speech recognition
  const startListening = () => {
    // Don't start if room is not connected to avoid interference
    if (roomState !== 'connected') {
      console.warn('Cannot start speech recognition: room not connected');
      return;
    }

    // Don't start if bot is currently speaking
    if (isBotSpeaking || isPlayingAudio) {
      console.warn('Cannot start speech recognition: bot is currently speaking');
      return;
    }

    // Don't start if already listening
    if (isListening) {
      console.warn('Speech recognition already active');
      return;
    }

    let recognitionInstance = recognition;

    if (!recognitionInstance) {
      recognitionInstance = initializeSpeechRecognition();
      if (!recognitionInstance) {
        alert('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
        return;
      }
      setRecognition(recognitionInstance);
    }

    try {
      // Warm-up window to ignore initial noise
      recognitionReadyAtRef.current = Date.now() + 800;
      recognitionInstance.start();
    } catch (error) {
      console.error('Error starting speech recognition:', error);
      // Only show specific error messages
      if (error.name === 'InvalidStateError') {
        console.log('Speech recognition already running, stopping and restarting...');
        try {
          recognitionInstance.stop();
          setTimeout(() => {
            try {
              recognitionReadyAtRef.current = Date.now() + 800;
              recognitionInstance.start();
            } catch (e) {
              console.error('Failed to restart speech recognition:', e);
            }
          }, 100);
        } catch (e) {
          console.error('Failed to stop and restart speech recognition:', e);
        }
      }
    }
  };

  // Stop speech recognition
  const stopListening = () => {
    if (recognition) {
      try {
        recognition.stop();
      } catch (error) {
        console.error('Error stopping speech recognition:', error);
      }
    }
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
        // IMPORTANT: Do not attach remote audio tracks to prevent multiple audio sources
        // All bot audio is handled through Web Audio API from Python server
        console.log('🔇 Audio track detected but NOT attached to prevent duplicate audio');

        // Only attach if it's NOT from the bot participant
        if (participantSid !== 'madara-bot-sid') {
          track.attach();
          console.log('🎤 Human participant audio track attached:', participantSid);
        } else {
          console.log('🤖 Bot audio track ignored - using Web Audio API instead');
        }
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
  // WEB AUDIO API FUNCTIONS
  // ========================

  // Initialize Web Audio API (TRUE singleton pattern using ref)
  const initializeAudioContext = () => {
    // Check ref first for immediate access
    if (audioContextRef.current) {
      console.log('🔊 Using existing Web Audio API context from ref');
      return audioContextRef.current;
    }

    // Check state as fallback
    if (audioContext) {
      audioContextRef.current = audioContext;
      console.log('🔊 Using existing Web Audio API context from state');
      return audioContext;
    }

    // Create new context only if none exists
    try {
      const AudioContextClass = window.AudioContext || window['webkitAudioContext'];
      if (!AudioContextClass) {
        throw new Error('Web Audio API not supported in this browser');
      }
      const context = new AudioContextClass();

      // Store in both ref and state
      audioContextRef.current = context;
      setAudioContext(context);
      console.log('🔊 NEW Web Audio API context created (should only happen ONCE)');
      return context;
    } catch (error) {
      console.error('Failed to initialize Web Audio API:', error);
      return null;
    }
  };

  // Convert base64 PCM16 to AudioBuffer
  const base64ToAudioBuffer = async (base64Data, context) => {
    try {
      // Decode base64 to ArrayBuffer
      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Convert to 16-bit PCM samples
      const pcm16Array = new Int16Array(bytes.buffer);

      // Convert to Float32 for Web Audio API
      const floatArray = new Float32Array(pcm16Array.length);
      for (let i = 0; i < pcm16Array.length; i++) {
        floatArray[i] = pcm16Array[i] / 32768.0; // Convert to -1.0 to 1.0 range
      }

      // Create AudioBuffer
      const audioBuffer = context.createBuffer(1, floatArray.length, 24000); // 24kHz mono
      audioBuffer.copyToChannel(floatArray, 0);

      return audioBuffer;
    } catch (error) {
      console.error('Failed to convert base64 to AudioBuffer:', error);
      return null;
    }
  };

  // Play audio buffer (with duplicate prevention)
  const playAudioBuffer = (audioBuffer, context) => {
    try {
      const source = context.createBufferSource();
      source.buffer = audioBuffer;

      // Store reference to current source for stopping if needed
      setCurrentAudioSource(source);
      currentAudioSourceRef.current = source;

      // Create a gain node for volume control with smooth fade-in like ChatGPT
      const gainNode = context.createGain();
      gainNode.gain.setValueAtTime(0, context.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.8, context.currentTime + 0.01); // Subtle fade-in

      source.connect(gainNode);
      gainNode.connect(context.destination);

      source.onended = () => {
        // Ignore stale onended events from previous sources
        if (currentAudioSourceRef.current !== source) {
          console.log('⏭️ Ignoring stale onended from previous source');
          return;
        }
        console.log('🔊 Audio chunk finished playing');
        setCurrentAudioSource(null); // Clear reference when done
        currentAudioSourceRef.current = null;

        // Play next chunk if available - SEQUENTIAL ONLY
        setAudioBufferQueue(prevQueue => {
          const newQueue = [...prevQueue];
          newQueue.shift(); // Remove the played chunk

          if (newQueue.length > 0 && context) {
            console.log('🎵 Playing next SEQUENTIAL chunk - remaining in queue:', newQueue.length);
            // Immediate playback for ChatGPT-like smooth flow
            setTimeout(() => playAudioBuffer(newQueue[0], context), 5);
          } else {
            // All chunks finished playing
            isPlayingAudioRef.current = false;
            setIsPlayingAudio(false);
            if (!serverFinishedRef.current) {
              console.log('🔊 SEQUENTIAL audio queue finished, waiting for server confirmation');
            } else {
              // Server already signaled stop; finalize utterance
              setIsBotSpeaking(false);
              setTimeout(() => {
                if (roomState === 'connected' && !isListening && voiceServerConnected) {
                  try { startListening(); } catch (_) {}
                }
              }, 500);
            }
          }
          return newQueue;
        });
      };

      source.start();
      console.log('🔊 Playing audio chunk');
    } catch (error) {
      console.error('Failed to play audio buffer:', error);
      // On error, clean up the audio state
      setIsPlayingAudio(false);
      setIsBotSpeaking(false);
      setAudioBufferQueue([]);
      setCurrentAudioSource(null);
      currentAudioSourceRef.current = null;
    }
  };

  // Process incoming audio data
  const handleBotAudioData = async (audioData) => {
    try {
      // CRITICAL FIX: Get single audio context using ref-based singleton
      const context = initializeAudioContext();
      if (!context) return;

      // Resume context if suspended (required for user interaction)
      if (context.state === 'suspended') {
        await context.resume();
      }

      // Stop speech recognition when bot starts speaking to prevent interference
      if (isListening && recognition) {
        try {
          recognition.stop();
          console.log('🤐 Stopped speech recognition while bot is speaking');
        } catch (e) {
          console.log('Speech recognition already stopped');
        }
      }

      const audioBuffer = await base64ToAudioBuffer(audioData, context);
      if (audioBuffer) {
        setAudioBufferQueue(prevQueue => {
          const newQueue = [...prevQueue, audioBuffer];

          // CRITICAL: Use ref for immediate check to prevent race conditions
          // Only start playback if nothing is currently playing AND this is the first chunk
          if (!isPlayingAudioRef.current && newQueue.length === 1) {
            isPlayingAudioRef.current = true;
            setIsPlayingAudio(true);
            setIsBotSpeaking(true);
            console.log('🎵 Starting SEQUENTIAL audio playback - queue length:', newQueue.length);
            // Immediate playback for first chunk to reduce latency
            setTimeout(() => playAudioBuffer(newQueue[0], context), 0);
          } else {
            console.log('🎵 Audio chunk QUEUED for sequential playback - queue length:', newQueue.length, 'currently playing:', isPlayingAudioRef.current);
          }

          return newQueue;
        });
      }
    } catch (error) {
      console.error('Failed to handle bot audio data:', error);
    }
  };

  // ========================
  // VOICE AI INTEGRATION
  // ========================

  // Get voice server configuration
  const getVoiceConfig = async () => {
    try {
      const response = await fetch('http://localhost:3001/voice-config');
      if (response.ok) {
        const config = await response.json();
        setVoiceConfig(config);
        return config;
      }
    } catch (error) {
      console.error('Failed to get voice config:', error);
    }
    return null;
  };

  // Connect to voice server
  const connectToVoiceServer = async (roomName, userIdentity) => {
    try {
      const config = await getVoiceConfig();
      if (!config) {
        console.warn('Voice server not available');
        return;
      }

      const wsUrl = `${config.websocketUrl}/media-stream/${roomName}/${userIdentity}`;
      console.log('🔗 Connecting to voice server:', wsUrl);

      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('✅ Connected to voice server');
        setVoiceServerConnected(true);
        setVoiceServerWs(ws);

        // Send initial connection message
        ws.send(JSON.stringify({
          event: 'connected',
          streamSid: `user_${roomName}_${userIdentity}`,
          roomName: roomName,
          userIdentity: userIdentity
        }));
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          handleVoiceServerMessage(data);
        } catch (error) {
          console.error('Failed to parse voice server message:', error);
        }
      };

      ws.onclose = (event) => {
        console.log('🔌 Disconnected from voice server', event.code, event.reason);
        setVoiceServerConnected(false);
        setVoiceServerWs(null);
        setIsBotSpeaking(false);
        setIsPlayingAudio(false);
        setAudioBufferQueue([]);

        // Auto-reconnect if the disconnection was unexpected and room is still connected
        if (event.code !== 1000 && roomState === 'connected' && room) { // 1000 = normal closure
          console.log('🔄 Unexpected disconnection, attempting to reconnect in 2 seconds...');
          setTimeout(() => {
            if (room && roomState === 'connected') {
              connectToVoiceServer(room.name, identity);
            }
          }, 2000);
        }
      };

      ws.onerror = (error) => {
        console.error('Voice server WebSocket error:', error);
        setVoiceServerConnected(false);
      };

    } catch (error) {
      console.error('Failed to connect to voice server:', error);
    }
  };

  // Handle messages from voice server
  const handleVoiceServerMessage = (data) => {
    switch (data.event) {
      case 'bot_audio':
        console.log('🔊 Received bot audio data');
        handleBotAudioData(data.audio_data);
        break;

      case 'bot_speaking_started':
        console.log('🤖 Bot started speaking');
        serverFinishedRef.current = false;
        // Stop speech recognition to prevent interference
        if (isListening && recognition) {
          try {
            recognition.stop();
            console.log('🤐 Stopped speech recognition - bot started speaking');
          } catch (e) {
            console.log('Speech recognition already stopped');
          }
        }

        // CRITICAL: Stop any existing audio sources to prevent overlapping voices
        if (currentAudioSourceRef.current) {
          try {
            currentAudioSourceRef.current.stop();
            console.log('🛑 Forcibly stopped existing audio source');
          } catch (e) {
            // Source might already be stopped
          }
        }

        // Clear any remaining audio queue and reset audio state
        setAudioBufferQueue([]);
        isPlayingAudioRef.current = false;
        setIsPlayingAudio(false);
        setCurrentAudioSource(null);
        currentAudioSourceRef.current = null;
        setIsBotSpeaking(true);
        break;

      case 'bot_speaking_stopped':
        console.log('✅ Bot finished speaking');

        // Mark server finished, but do NOT interrupt ongoing playback; finalize when queue drains
        serverFinishedRef.current = true;

        // If nothing is currently playing and queue is empty, finalize immediately
        if (!currentAudioSourceRef.current && audioBufferQueue.length === 0) {
          setIsBotSpeaking(false);
          isPlayingAudioRef.current = false;
          setIsPlayingAudio(false);
          setAudioBufferQueue([]);
          setCurrentAudioSource(null);
          currentAudioSourceRef.current = null;
          setTimeout(() => {
            if (roomState === 'connected' && !isListening && voiceServerConnected) {
              try { startListening(); } catch (_) {}
            }
          }, 500);
        }
        break;

      case 'user_speech_detected':
        console.log('🎤 User speech detected');
        // Could be used to update UI or trigger barge-in
        break;

      case 'openai_connected':
        console.log('🔗 OpenAI Realtime API connected');
        break;

      case 'error':
        console.error('Voice server error:', data.error);
        // If there's a critical error, try to reconnect after a delay
        if (data.error && data.error.includes('connection') && voiceServerWs) {
          console.log('🔄 Attempting to reconnect to voice server...');
          setTimeout(() => {
            if (room && roomState === 'connected') {
              connectToVoiceServer(room.name, identity);
            }
          }, 3000);
        }
        break;

      default:
        console.log('📨 Voice server message:', data.event);
    }
  };

  // Send audio data to voice server when user unmutes
  const handleUserAudioChange = (audioTrack, isEnabled) => {
    if (voiceServerWs && voiceServerWs.readyState === WebSocket.OPEN) {
      // Notify voice server about user audio state
      voiceServerWs.send(JSON.stringify({
        event: 'user_audio_state',
        enabled: isEnabled,
        timestamp: Date.now()
      }));

      if (isEnabled && audioTrack) {
        console.log('🎤 User audio enabled - forwarding to voice server');
        // In a real implementation, you would capture audio data here
        // For now, we'll rely on the bot's audio processing
      }
    }
  };

  // Disconnect from voice server
  const disconnectFromVoiceServer = () => {
    if (voiceServerWs) {
      voiceServerWs.close();
      setVoiceServerWs(null);
      setVoiceServerConnected(false);
      setIsBotSpeaking(false);
    }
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
      const           connectOptions = {
            name: roomName.trim(),
            audio: true,  // Audio starts muted to other participants
            video: true,
            dominantSpeaker: true,
            networkQuality: true,
            preferredVideoCodecs: ['VP8'],
            preferredAudioCodecs: ['opus'],
            tracks: [audioTrack, videoTrack]
          };

          // Set initial audio state to muted, but don't disable track yet
          // This allows Twilio room to connect properly, then we mute after connection
          setIsAudioEnabled(false);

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
        if (error) {
          console.error('Room disconnection error:', error);
        } else {
          console.log('Room disconnected normally');
        }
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

          // Initialize Web Audio API context
          try {
            initializeAudioContext();
          } catch (e) {
            console.log('⚠️ Web Audio API initialization failed:', e);
          }

          // Pre-initialize speech recognition to avoid errors
          try {
            if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
              const testRecognition = initializeSpeechRecognition();
              if (testRecognition) {
                console.log('🎤 Speech recognition initialized successfully');
              }
            }
          } catch (e) {
            console.log('⚠️ Speech recognition initialization failed:', e);
          }

          // Notify parent component
          if (onRoomJoined) {
            onRoomJoined({
              roomName: connectedRoom.name,
              identity: identity,
              participants: connectedRoom.participants.size
            });
          }

          // Mute audio track after room is stable (for privacy)
          setTimeout(() => {
            if (audioTrack && audioTrack.isEnabled) {
              audioTrack.disable();
              console.log('🔇 Audio muted for privacy after room connection');
            }
          }, 1000);

          // Connect to voice server for AI interactions
          setTimeout(() => {
            try {
              connectToVoiceServer(connectedRoom.name, identity);
            } catch (error) {
              console.error('Error connecting to voice server:', error);
            }
          }, 1500);

          // Add Madara bot as a participant (will be auto-connected by backend)
          setTimeout(() => {
            try {
              addMadaraBotParticipant();
            } catch (error) {
              console.error('Error adding Madara bot participant:', error);
            }
          }, 2000); // Small delay to simulate bot joining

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
    handleRoomDisconnected();
  };

  // Handle room disconnection
  const handleRoomDisconnected = () => {
    // Disconnect from voice server
    disconnectFromVoiceServer();

    cleanupLocalTracks();
    setRoom(null);

    // Reset participants to empty list
    setParticipants(new Map());

    setDominantSpeaker(null);
    setRoomState('disconnected');
    remoteVideosRef.current.clear();

    if (onRoomLeft) {
      onRoomLeft();
    }
  };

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
      const newAudioState = !isAudioEnabled;

      if (isAudioEnabled) {
        localAudioTrack.disable();
      } else {
        localAudioTrack.enable();
      }

      setIsAudioEnabled(newAudioState);

      // Notify voice server about audio state change
      handleUserAudioChange(localAudioTrack, newAudioState);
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

  // Mark bot as connected when room is joined
  useEffect(() => {
    if (roomState === 'connected') {
      setBotConnected(true);
    } else {
      setBotConnected(false);
    }
  }, [roomState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (room) {
        room.disconnect();
      }
      cleanupLocalTracks();

      // Stop speech recognition
      if (recognition) {
        try {
          recognition.stop();
        } catch (error) {
          console.error('Error stopping speech recognition during cleanup:', error);
        }
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room]); // Intentionally excluding cleanupLocalTracks and recognition to prevent re-running

  // Keep parent informed of participant/local state changes without causing loops
  const lastParticipantsKeyRef = useRef('');

  useEffect(() => {
    if (!onParticipantsChange) return;
    if (!room || roomState !== 'connected') return;

    const participantList = Array.from(participants.values()).map(p => ({
      sid: p.sid,
      identity: p.identity,
      isLocal: false,
      audioEnabled: p.audioTracks ? (p.audioTracks.size > 0 && Array.from(p.audioTracks.values())[0]?.isEnabled) : false,
      videoEnabled: p.videoTracks ? (p.videoTracks.size > 0 && Array.from(p.videoTracks.values())[0]?.isEnabled) : false,
    }));

    participantList.unshift({
      sid: 'local',
      identity: identity,
      isLocal: true,
      audioEnabled: isAudioEnabled,
      videoEnabled: isVideoEnabled,
    });

    // Create a stable key to detect changes
    const key = JSON.stringify(participantList.map(p => ({ s: p.sid, i: p.identity, l: !!p.isLocal, a: !!p.audioEnabled, v: !!p.videoEnabled })));
    if (key === lastParticipantsKeyRef.current) return;
    lastParticipantsKeyRef.current = key;

    // Use setTimeout to avoid immediate re-renders during room connection
    // Increase delay to prevent interference with speech recognition
    setTimeout(() => {
      onParticipantsChange(participantList);
    }, 200);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onParticipantsChange, participants, identity, isAudioEnabled, isVideoEnabled, room?.sid]); // Intentionally excluding room and roomState

  // Auto-start/stop speech recognition based on mic mute/unmute
  useEffect(() => {
    if (roomState !== 'connected') return;

    if (isAudioEnabled && voiceServerConnected) {
      console.log('🎤 Auto-starting speech recognition on unmute');
      try {
        startListening();
      } catch (e) {
        console.log('Could not start speech recognition automatically:', e);
      }
    } else if (!isAudioEnabled && isListening) {
      console.log('🔇 Auto-stopping speech recognition on mute');
      try {
        stopListening();
      } catch (e) {
        console.log('Could not stop speech recognition:', e);
      }
    }
  }, [isAudioEnabled, roomState, voiceServerConnected]);

  // ========================
  // RENDER METHODS
  // ========================


  return (
    <div className="w-full h-full">
      {(roomState === 'disconnected' && !room) ? (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 p-8 max-w-md mx-auto">
      <div className="text-center mb-6">
        <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Video className="w-8 h-8 text-blue-600" />
        </div>
            <h2 className="text-2xl font-bold text-slate-900 mb-2">Join Video Room</h2>
            <p className="text-slate-600">Enter your details to join the video meeting</p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center">
          <AlertCircle className="w-5 h-5 text-red-500 mr-2" />
          <span className="text-red-700 text-sm">{error}</span>
        </div>
      )}

      <form onSubmit={(e) => {
        e.preventDefault();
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
                placeholder="meeting-room-123"
            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            required
          />
        </div>

        <button
          type="submit"
              disabled={roomState === 'connecting' || roomState === 'connected'}
          className="w-full bg-gradient-to-r from-blue-500 to-blue-600 text-white py-3 px-4 rounded-lg hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg font-medium"
        >
          {roomState === 'connecting' ? (
            <div className="flex items-center justify-center">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Joining Room...
            </div>
          ) : (
                'Join Meeting'
          )}
        </button>
      </form>

              <div className="mt-6 text-center text-sm text-slate-500">
                <p>🎥 Camera and microphone access required</p>
                <p className="text-xs mt-1">🔇 Audio starts muted for privacy - unmute when ready to speak</p>
              </div>
    </div>
      ) : (
      <div className="bg-slate-900 rounded-xl overflow-hidden shadow-2xl">
              {/* Room header */}
              <div className="bg-slate-800 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 bg-green-500 rounded-full animate-pulse"></div>
                  <h3 className="text-white font-semibold">Meeting Room: {room?.name}</h3>
                  <span className="bg-slate-700 text-slate-300 px-2 py-1 rounded-full text-xs">
                    <Users className="w-3 h-3 inline mr-1" />
                    {Array.from(participants.values()).length + 1} participants
                  </span>
                  {/* Bot Status Indicator */}
                  <span className={`px-2 py-1 rounded-full text-xs flex items-center space-x-1 ${
                    botConnected ? 'bg-green-600 text-white' : 'bg-gray-600 text-white'
                  }`}>
                    <div className={`w-2 h-2 rounded-full ${
                      botConnected ? 'bg-green-300' : 'bg-gray-300'
                    }`}></div>
                    <span>
                      {botConnected ? '🤖 Bot Connected' : '🔌 Bot Offline'}
                    </span>
                  </span>

                  {/* Voice AI Status Indicator */}
                  <span className={`px-2 py-1 rounded-full text-xs flex items-center space-x-1 ${
                    voiceServerConnected ? 'bg-blue-600 text-white' : 'bg-gray-600 text-white'
                  }`}>
                    <div className={`w-2 h-2 rounded-full ${
                      voiceServerConnected ? (isBotSpeaking || isPlayingAudio ? 'bg-green-300 animate-pulse' : 'bg-blue-300') : 'bg-gray-300'
                    }`}></div>
                    <span>
                      {voiceServerConnected
                        ? (isBotSpeaking || isPlayingAudio ? '🔊 AI Speaking' : '🎤 AI Voice Ready')
                        : '🔇 Voice Offline'
                      }
                    </span>
                  </span>
                </div>

                <div className="text-slate-400 text-sm">
                  Connected as: <span className="text-white font-medium">{identity}</span>
                </div>
              </div>

        {/* Video grid */}
        <div className={`p-4 grid gap-4 ${
            (Array.from(participants.values()).length + 1) <= 2 ? 'grid-cols-1 md:grid-cols-2' :
            (Array.from(participants.values()).length + 1) <= 4 ? 'grid-cols-2' :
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
            {Array.from(participants.values()).map(participant => (
            <ParticipantVideo
              key={participant.sid}
              participant={participant}
              isDominantSpeaker={dominantSpeaker?.sid === participant.sid}
              videoElement={remoteVideosRef.current.get(participant.sid)}
            />
          ))}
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
        </div>

        {/* Speech Recognition Controls */}
        <div className="bg-slate-800 px-6 py-4 border-t border-slate-700">
          <div className="flex items-center justify-center space-x-4 mb-3">
            <button
              onClick={isListening ? stopListening : startListening}
              disabled={roomState !== 'connected'}
              className={`p-3 rounded-full transition-all ${
                roomState !== 'connected'
                  ? 'bg-gray-500 text-gray-300 cursor-not-allowed'
                  : isListening
                  ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse'
                  : 'bg-green-500 hover:bg-green-600 text-white'
              }`}
              title={
                roomState !== 'connected'
                  ? 'Join room first to use speech recognition'
                  : isListening ? 'Stop speech recognition' : 'Start speech recognition'
              }
            >
              {isListening ? '🎤' : '🎙️'}
            </button>

            <div className="flex-1 text-center">
              <div className="text-xs text-slate-400 mb-1">
                Speech Recognition (for transcription only)
              </div>
              <div className="text-sm text-slate-300">
                {isListening ? '🎤 Listening for transcription...' : 'Click to transcribe your speech'}
              </div>
            </div>

            {transcription && (
              <button
                onClick={() => setTranscription('')}
                className="p-2 rounded-full bg-slate-600 hover:bg-slate-500 text-white text-sm"
                title="Clear transcription"
              >
                🗑️
              </button>
            )}
          </div>

          {transcription && (
            <div className="bg-slate-700 rounded-lg p-3 text-white text-sm max-h-20 overflow-y-auto">
              <strong>🎤 Your speech transcription:</strong><br />
              {transcription}
            </div>
          )}
        </div>
                </div>
              )}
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
            <div className="w-16 h-16 bg-slate-600 rounded-full flex items-center justify-center">
              <span className="text-white text-lg font-semibold">
                {participant.identity.charAt(0).toUpperCase()}
              </span>
            </div>
        </div>
      )}

      <div className="absolute bottom-2 left-2 bg-black bg-opacity-50 text-white px-2 py-1 rounded text-sm">
        {participant.identity}
      </div>

      <div className="absolute top-2 right-2 flex space-x-1">
        {!hasAudio && <MicOff className="w-4 h-4 text-red-400" />}
        {isDominantSpeaker && <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />}
      </div>
    </div>
  );
};

export default TwilioRoom;
