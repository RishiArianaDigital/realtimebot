import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Monitor,
  MessageCircle,
  UserPlus,
  PhoneOff,
  Settings,
} from 'lucide-react';
import SimpleVoiceHandler from '../utils/SimpleVoiceHandler';

const MeetingControls = () => {
  const [isMuted, setIsMuted] = useState(true); // Start muted
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [voiceConnected, setVoiceConnected] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');

  const voiceHandlerRef = useRef(null);

  // Initialize voice handler
  useEffect(() => {
    voiceHandlerRef.current = new SimpleVoiceHandler();

    // Set up callbacks
    voiceHandlerRef.current.onConnectionChange = (connected) => {
      setVoiceConnected(connected);
      setVoiceStatus(connected ? 'Voice AI Ready' : 'Voice AI Disconnected');
    };

    voiceHandlerRef.current.onError = (error) => {
      console.error('Voice error:', error);
      setVoiceStatus(`Voice Error: ${error}`);
    };

    voiceHandlerRef.current.onLog = (message, type) => {
      console.log(`[Voice ${type}] ${message}`);
      if (type === 'success') {
        setVoiceStatus(message);
      }
    };

    // Connect to voice server
    voiceHandlerRef.current.connect();

    // Cleanup on unmount
    return () => {
      if (voiceHandlerRef.current) {
        voiceHandlerRef.current.disconnect();
      }
    };
  }, []);

  const handleMuteToggle = () => {
    const newMutedState = !isMuted;
    setIsMuted(newMutedState);

    if (voiceHandlerRef.current && voiceConnected) {
      if (!newMutedState) {
        // Unmuted - start recording
        voiceHandlerRef.current.startRecording();
        setVoiceStatus('🎤 Voice AI Active - Listening...');
      } else {
        // Muted - stop recording
        voiceHandlerRef.current.stopRecording();
        setVoiceStatus('🔇 Voice AI Muted');
      }
    } else if (!voiceConnected) {
      setVoiceStatus('⚠️ Voice AI not connected');
    }
  };

  const handleVideoToggle = () => {
    setIsVideoOn(!isVideoOn);
  };

  const handleScreenShare = () => {
    setIsScreenSharing(!isScreenSharing);
  };

  const handleOpenChat = () => {
    console.log('Opening chat...');
  };

  const handleInviteParticipant = () => {
    console.log('Inviting participant...');
  };

  const handleEndInterview = () => {
    if (window.confirm('Are you sure you want to end the interview?')) {
      console.log('Ending interview...');
    }
  };

  const handleJoinZoom = async () => {
    if (!voiceConnected) {
      setVoiceStatus('⚠️ Voice AI not connected - connecting...');
      voiceHandlerRef.current.connect();
      return;
    }

    // Request microphone permission and start the voice bot
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      setVoiceStatus('🎤 Microphone access granted - Voice AI ready!');

      // If not muted, start recording immediately
      if (!isMuted) {
        voiceHandlerRef.current.startRecording();
        setVoiceStatus('🎤 Voice AI Active - Listening...');
      }
    } catch (error) {
      setVoiceStatus('❌ Microphone access denied');
      console.error('Microphone permission denied:', error);
    }
  };

  const controlButtons = [
    {
      id: 'mute',
      icon: isMuted ? MicOff : Mic,
      label: isMuted ? 'Unmute' : 'Mute',
      onClick: handleMuteToggle,
      isActive: !isMuted,
      activeColor: 'bg-green-500 hover:bg-green-600',
      inactiveColor: 'bg-red-500 hover:bg-red-600',
    },
    {
      id: 'video',
      icon: isVideoOn ? Video : VideoOff,
      label: isVideoOn ? 'Turn Off Camera' : 'Turn On Camera',
      onClick: handleVideoToggle,
      isActive: isVideoOn,
      activeColor: 'bg-green-500 hover:bg-green-600',
      inactiveColor: 'bg-red-500 hover:bg-red-600',
    },
    {
      id: 'screen',
      icon: Monitor,
      label: isScreenSharing ? 'Stop Sharing' : 'Share Screen',
      onClick: handleScreenShare,
      isActive: isScreenSharing,
      activeColor: 'bg-blue-500 hover:bg-blue-600',
      inactiveColor: 'bg-gray-500 hover:bg-gray-600',
    },
    {
      id: 'chat',
      icon: MessageCircle,
      label: 'Open Chat',
      onClick: handleOpenChat,
      isActive: false,
      activeColor: 'bg-gray-500 hover:bg-gray-600',
      inactiveColor: 'bg-gray-500 hover:bg-gray-600',
    },
    {
      id: 'invite',
      icon: UserPlus,
      label: 'Invite Participant',
      onClick: handleInviteParticipant,
      isActive: false,
      activeColor: 'bg-gray-500 hover:bg-gray-600',
      inactiveColor: 'bg-gray-500 hover:bg-gray-600',
    },
  ];

  return (
    <div className="bg-white border-t border-slate-200 p-4 shadow-lg">
      <div className="flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center space-x-2">
          <button
            onClick={handleJoinZoom}
            className="flex items-center space-x-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg hover:shadow-xl"
          >
            <Video className="w-4 h-4" />
            <span>{voiceConnected ? 'Start Voice AI Bot' : 'Connect Voice AI'}</span>
          </button>
        </div>

        <div className="flex items-center space-x-4">
          {controlButtons.map((button) => {
            const Icon = button.icon;
            const bgColor = button.isActive ? button.activeColor : button.inactiveColor;

            return (
              <button
                key={button.id}
                onClick={button.onClick}
                className={`p-3 rounded-full text-white transition-all duration-200 shadow-lg hover:shadow-xl ${bgColor}`}
                title={button.label}
              >
                <Icon className="w-5 h-5" />
              </button>
            );
          })}

          <div className="h-8 w-px bg-gray-300 mx-2"></div>

          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-3 rounded-full bg-gray-500 hover:bg-gray-600 text-white transition-colors"
            title="Settings"
          >
            <Settings className="w-5 h-5" />
          </button>

          <button
            onClick={handleEndInterview}
            className="p-3 rounded-full bg-red-500 hover:bg-red-600 text-white transition-colors"
            title="End Interview"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center space-x-4">
          <div className="text-sm text-gray-600">
            Interview Session: <span className="font-medium">45:23</span>
          </div>
          {voiceStatus && (
            <div className={`text-xs px-2 py-1 rounded-full ${
              voiceConnected
                ? (isMuted ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800')
                : 'bg-red-100 text-red-800'
            }`}>
              {voiceStatus}
            </div>
          )}
        </div>
      </div>

      {showSettings && (
        <div className="mt-4 p-4 bg-gradient-to-r from-slate-50 to-gray-50 rounded-xl border border-slate-200 shadow-lg">
          <h4 className="font-medium text-slate-900 mb-3">Quick Settings</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Camera Quality
              </label>
              <select className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option>Auto</option>
                <option>HD (720p)</option>
                <option>FHD (1080p)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Audio Input
              </label>
              <select className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                <option>Default Microphone</option>
                <option>Built-in Microphone</option>
                <option>External Microphone</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingControls;