import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ParticipantGrid from './components/ParticipantGrid';
import CodingEditor from './components/CodingEditor';
import ChatBox from './components/ChatBox';
import ProgressStats from './components/ProgressStats';
import MeetingControls from './components/MeetingControls';
import TwilioRoom from './components/TwilioRoom';

function App() {
  const [currentQuestion, setCurrentQuestion] = useState("Tell me about yourself and why you're interested in this position.");
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: "AI Interviewer Bot",
      message: "Welcome! Let's begin with introductions.",
      timestamp: new Date(Date.now() - 60000),
    },
  ]);

  // Twilio integration state
  const [isInVideoCall, setIsInVideoCall] = useState(false);
  const [videoParticipants, setVideoParticipants] = useState([]);
  const [roomInfo, setRoomInfo] = useState(null);

  // Default participants (used when not in video call)
  const defaultParticipants = [
    { id: 1, name: "John Smith", role: "Host", isHost: true, isMuted: false, cameraOn: true },
    { id: 2, name: "You", role: "Candidate", isMe: true, isMuted: false, cameraOn: true },
    { id: 3, name: "Sarah Johnson", role: "HR Manager", isMuted: true, cameraOn: true },
    { id: 4, name: "AI Interviewer Bot", role: "AI Assistant", isBot: true, isMuted: false, cameraOn: false },
  ];

  // Use video participants when in call, otherwise use default
  const participants = isInVideoCall && videoParticipants.length > 0
    ? videoParticipants.map(p => ({
        id: p.sid,
        name: p.identity,
        role: p.identity.includes('AI') ? "AI Interview Bot" :
              p.identity.includes('Bot') ? "AI Assistant" :
              p.isLocal ? "Candidate (You)" : "Interviewer",
        isHost: !p.isLocal && !p.identity.includes('AI'),
        isMe: p.isLocal,
        isBot: p.identity.includes('AI') || p.identity.includes('Bot'),
        isMuted: !p.audioEnabled,
        cameraOn: p.videoEnabled
      }))
    : defaultParticipants;

  const [progress, setProgress] = useState({
    behavioralQuestions: { completed: 2, total: 5 },
    technicalQuestions: { completed: 1, total: 3 },
    codingChallenge: "In Progress",
    speakingTime: 0,
    activeParticipants: participants.length,
  });

  // Update active participants count when participants change
  useEffect(() => {
    setProgress(prev => ({
      ...prev,
      activeParticipants: participants.length,
    }));
  }, [participants.length]);

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress(prev => ({
        ...prev,
        speakingTime: prev.speakingTime + 1,
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Enhanced AI messages when in video call
  useEffect(() => {
    const aiMessages = isInVideoCall
      ? [
          "I can see you're ready for the interview. Let's start with your background.",
          "Tell me about a challenging project you've worked on recently.",
          "How do you approach debugging complex issues in React applications?",
          "Walk me through your problem-solving methodology.",
          "What interests you most about this role and our company?",
        ]
      : [
          "Tell me about your experience with React.",
          "How would you optimize this code?",
          "What's your approach to problem-solving?",
        ];

    const interval = setInterval(() => {
      const randomMessage = aiMessages[Math.floor(Math.random() * aiMessages.length)];
      setMessages(prev => [...prev, {
        id: Date.now(),
        sender: "AI Interviewer Bot",
        message: randomMessage,
        timestamp: new Date(),
      }]);
    }, isInVideoCall ? 45000 : 90000); // More frequent when in video call

    return () => clearInterval(interval);
  }, [isInVideoCall]);

  // Twilio Room event handlers
  const handleRoomJoined = (roomData) => {
    console.log('🎥 Joined video room:', roomData);
    setIsInVideoCall(true);
    setRoomInfo(roomData);

    // Update current question for video interview
    setCurrentQuestion("Great! I can see you in the video. Let's begin with your professional background and experience.");

    // Add system message
    setMessages(prev => [...prev, {
      id: Date.now(),
      sender: "System",
      message: `🎥 Video interview started in room: ${roomData.roomName}`,
      timestamp: new Date(),
    }]);
  };

  const handleRoomLeft = () => {
    console.log('📞 Left video room');
    setIsInVideoCall(false);
    setVideoParticipants([]);
    setRoomInfo(null);

    // Reset to default question
    setCurrentQuestion("Tell me about yourself and why you're interested in this position.");

    // Add system message
    setMessages(prev => [...prev, {
      id: Date.now(),
      sender: "System",
      message: "📞 Video interview ended",
      timestamp: new Date(),
    }]);
  };

  const handleParticipantsChange = (participantsList) => {
    // Only update if meaningful change to avoid render loops
    const key = JSON.stringify(participantsList.map(p => ({ s: p.sid, i: p.identity, l: !!p.isLocal, a: !!p.audioEnabled, v: !!p.videoEnabled })));
    if (handleParticipantsChange._lastKey === key) return;
    handleParticipantsChange._lastKey = key;
    console.log('👥 Video participants updated:', participantsList);
    setVideoParticipants(participantsList);
  };

  const addMessage = (message) => {
    setMessages(prev => [...prev, {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: "You",
      message,
      timestamp: new Date(),
    }]);
  };

  const handleMessageReceived = (messageObj) => {
    const id = messageObj.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setMessages(prev => [...prev, { ...messageObj, id }]);
  };

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Left Sidebar - Always visible */}
      <Sidebar />

      <div className="flex-1 flex flex-col">
        <div className="flex-1 flex">
          {/* Main Area */}
          <div className="flex-1 flex flex-col p-4 space-y-4">
            {/* Always render a single TwilioRoom instance to preserve connection */}
            <TwilioRoom
              onParticipantsChange={handleParticipantsChange}
              onRoomJoined={handleRoomJoined}
              onRoomLeft={handleRoomLeft}
              onMessageReceived={handleMessageReceived}
            />

            {isInVideoCall ? (
              <>
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl shadow-lg border border-green-200 p-6">
                  <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center">
                    <div className="w-2 h-2 bg-green-500 rounded-full mr-3 animate-pulse"></div>
                    🎥 Live Interview Question
                    <span className="ml-auto text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                      Video Active
                    </span>
                  </h2>
                  <p className="text-slate-700 leading-relaxed">{currentQuestion}</p>
                  {roomInfo && (
                    <div className="mt-3 text-sm text-green-600">
                      Room: {roomInfo.roomName} • Participants: {videoParticipants.length}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-h-0">
                  <CodingEditor />
                </div>
              </>
            ) : (
              <>
                <ParticipantGrid participants={participants} />

                <div className="bg-white rounded-xl shadow-lg border border-slate-200 p-6">
                  <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center">
                    <div className="w-2 h-2 bg-orange-500 rounded-full mr-3"></div>
                    Current Question (Demo Mode)
                    <span className="ml-auto text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded-full">
                      Practice Mode
                    </span>
                  </h2>
                  <p className="text-slate-700 leading-relaxed">{currentQuestion}</p>
                </div>
              </>
            )}
          </div>

          {/* Right Panel - Always visible */}
          <div className="w-80 flex flex-col border-l border-slate-200">
            <div className="flex-1 min-h-0">
              <ChatBox
                messages={messages}
                onSendMessage={addMessage}
                isLive={isInVideoCall}
              />
            </div>
            <div className="h-72 border-t border-slate-200">
              <ProgressStats
                progress={progress}
                isVideoActive={isInVideoCall}
                roomInfo={roomInfo}
              />
            </div>
          </div>
        </div>

        <MeetingControls isVideoActive={isInVideoCall} roomInfo={roomInfo} />
      </div>
    </div>
  );
}

export default App;