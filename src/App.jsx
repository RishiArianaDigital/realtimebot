import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ParticipantGrid from './components/ParticipantGrid';
import CodingEditor from './components/CodingEditor';
import ChatBox from './components/ChatBox';
import ProgressStats from './components/ProgressStats';
import MeetingControls from './components/MeetingControls';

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

  const participants = [
    { id: 1, name: "John Smith", role: "Host", isHost: true, isMuted: false, cameraOn: true },
    { id: 2, name: "You", role: "Candidate", isMe: true, isMuted: false, cameraOn: true },
    { id: 3, name: "Sarah Johnson", role: "HR Manager", isMuted: true, cameraOn: true },
    { id: 4, name: "AI Interviewer Bot", role: "AI Assistant", isBot: true, isMuted: false, cameraOn: false },
  ];

  const [progress, setProgress] = useState({
    behavioralQuestions: { completed: 2, total: 5 },
    technicalQuestions: { completed: 1, total: 3 },
    codingChallenge: "In Progress",
    speakingTime: 0,
    activeParticipants: 4,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress(prev => ({
        ...prev,
        speakingTime: prev.speakingTime + 1,
      }));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const aiMessages = [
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
    }, 90000);

    return () => clearInterval(interval);
  }, []);

  const addMessage = (message) => {
    setMessages(prev => [...prev, {
      id: Date.now(),
      sender: "You",
      message,
      timestamp: new Date(),
    }]);
  };

  return (
    <div className="flex h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      <Sidebar />

      <div className="flex-1 flex flex-col">
        <div className="flex-1 flex">
          <div className="flex-1 flex flex-col p-4 space-y-4">
            <ParticipantGrid participants={participants} />

            <div className="bg-white rounded-xl shadow-lg border border-slate-200 p-6">
              <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center">
                <div className="w-2 h-2 bg-green-500 rounded-full mr-3"></div>
                Current Question
              </h2>
              <p className="text-slate-700 leading-relaxed">{currentQuestion}</p>
            </div>

            <div className="flex-1 min-h-0">
              <CodingEditor />
            </div>
          </div>

          <div className="w-80 flex flex-col border-l border-slate-200">
            <div className="flex-1 min-h-0">
              <ChatBox messages={messages} onSendMessage={addMessage} />
            </div>
            <div className="h-72 border-t border-slate-200">
              <ProgressStats progress={progress} />
            </div>
          </div>
        </div>

        <MeetingControls />
      </div>
    </div>
  );
}

export default App;