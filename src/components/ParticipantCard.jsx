import React from 'react';
import { Mic, MicOff, Video, VideoOff, Crown, Bot } from 'lucide-react';

const ParticipantCard = ({ participant }) => {
  const { name, role, isHost, isMe, isBot, isMuted, cameraOn } = participant;

  const getBorderStyle = () => {
    if (isHost) return 'border-2 border-amber-400 shadow-lg';
    if (isMe) return 'border-2 border-blue-500 shadow-lg';
    return 'border border-slate-200 shadow-md';
  };

  const getBackgroundColor = () => {
    if (isHost) return 'bg-gradient-to-br from-amber-50 to-orange-50';
    if (isMe) return 'bg-gradient-to-br from-blue-50 to-indigo-50';
    if (isBot) return 'bg-gradient-to-br from-purple-50 to-pink-50';
    return 'bg-gradient-to-br from-slate-50 to-gray-50';
  };

  return (
    <div className={`relative rounded-xl overflow-hidden ${getBorderStyle()} ${getBackgroundColor()} transition-all duration-200 hover:shadow-xl`}>
      <div className="aspect-video flex items-center justify-center">
        {cameraOn ? (
          <div className="w-full h-full bg-gradient-to-br from-gray-300 to-gray-400 flex items-center justify-center">
            <div className="w-16 h-16 bg-gray-600 rounded-full flex items-center justify-center">
              <span className="text-white text-lg font-semibold">
                {name.split(' ').map(n => n[0]).join('')}
              </span>
            </div>
          </div>
        ) : (
          <div className="w-full h-full bg-gray-800 flex items-center justify-center">
            <VideoOff className="w-8 h-8 text-gray-400" />
          </div>
        )}
      </div>

      <div className="absolute bottom-0 left-0 right-0 bg-black bg-opacity-75 text-white p-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {isHost && <Crown className="w-4 h-4 text-yellow-400" />}
            {isBot && <Bot className="w-4 h-4 text-purple-400" />}
            <div>
              <p className="text-sm font-medium truncate">{name}</p>
              <p className="text-xs text-gray-300">{role}</p>
            </div>
          </div>

          <div className="flex items-center space-x-1">
            {isMuted ? (
              <MicOff className="w-4 h-4 text-red-400" />
            ) : (
              <Mic className="w-4 h-4 text-green-400" />
            )}
          </div>
        </div>
      </div>

      {isMe && (
        <div className="absolute top-2 right-2">
          <span className="bg-gradient-to-r from-blue-500 to-blue-600 text-white text-xs px-3 py-1 rounded-full shadow-lg font-medium">
            You
          </span>
        </div>
      )}
    </div>
  );
};

export default ParticipantCard;