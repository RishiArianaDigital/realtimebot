import React, { useState, useRef, useEffect } from 'react';
import { Send, MessageCircle } from 'lucide-react';

const ChatBox = ({ messages, onSendMessage }) => {
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);
  const scrollContainerRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Auto-scroll disabled to prevent unwanted scrolling behavior
  // useEffect(() => {
  //   const el = scrollContainerRef.current;
  //   if (!el) return;
  //   const thresholdPx = 80; // only autoscroll if user is near bottom
  //   const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
  //   if (distanceFromBottom <= thresholdPx) {
  //     scrollToBottom();
  //   }
  // }, [messages]);

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (newMessage.trim()) {
      onSendMessage(newMessage.trim());
      setNewMessage('');
    }
  };

  const formatTime = (timestamp) => {
    return timestamp.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };

  const getSenderColor = (sender) => {
    switch (sender) {
      case 'AI Interviewer Bot':
        return 'text-purple-600';
      case 'HR Manager':
        return 'text-blue-600';
      case 'You':
        return 'text-primary-600';
      default:
        return 'text-gray-600';
    }
  };

  const getMessageBubbleStyle = (sender) => {
    if (sender === 'You') {
      return 'bg-gradient-to-r from-blue-500 to-blue-600 text-white ml-8';
    }
    return 'bg-white text-slate-900 mr-8 border border-slate-200';
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-blue-50 to-indigo-50">
        <div className="flex items-center space-x-2">
          <MessageCircle className="w-5 h-5 text-blue-600" />
          <h3 className="font-semibold text-slate-900">Meeting Chat</h3>
          <span className="bg-blue-100 text-blue-700 text-xs px-2 py-1 rounded-full font-medium">
            {messages.length}
          </span>
        </div>
      </div>

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto p-4 bg-slate-50">
        <div className="space-y-3">
          {messages.map((message) => (
            <div key={message.id} className="flex flex-col">
              <div className="flex items-baseline space-x-2 mb-2">
                <span className={`text-sm font-medium ${getSenderColor(message.sender)}`}>
                  {message.sender}
                </span>
                <span className="text-xs text-slate-500">
                  {formatTime(message.timestamp)}
                </span>
              </div>
              <div className={`inline-block max-w-full p-3 rounded-xl text-sm shadow-sm ${getMessageBubbleStyle(message.sender)}`}>
                {message.message}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 bg-white">
        <form onSubmit={handleSendMessage} className="flex space-x-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="Type a message..."
            className="flex-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
          />
          <button
            type="submit"
            disabled={!newMessage.trim()}
            className="px-4 py-2 bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-lg hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatBox;