import React from 'react';
import { Clock, Users, CheckCircle, Circle, Code, MessageSquare } from 'lucide-react';

const ProgressStats = ({ progress }) => {
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Completed':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'In Progress':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getProgressPercentage = (completed, total) => {
    return Math.round((completed / total) * 100);
  };

  return (
    <div className="h-full bg-white">
      <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-emerald-50 to-teal-50">
        <h3 className="font-semibold text-slate-900 flex items-center">
          <CheckCircle className="w-5 h-5 mr-2 text-emerald-600" />
          Progress & Stats
        </h3>
      </div>

      <div className="p-4 space-y-4 overflow-y-auto">
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700 flex items-center">
                <MessageSquare className="w-4 h-4 mr-2 text-blue-500" />
                Behavioral Questions
              </span>
              <span className="text-sm text-gray-500">
                {progress.behavioralQuestions.completed}/{progress.behavioralQuestions.total}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${getProgressPercentage(
                    progress.behavioralQuestions.completed,
                    progress.behavioralQuestions.total
                  )}%`,
                }}
              ></div>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {getProgressPercentage(
                progress.behavioralQuestions.completed,
                progress.behavioralQuestions.total
              )}% complete
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700 flex items-center">
                <Code className="w-4 h-4 mr-2 text-purple-500" />
                Technical Questions
              </span>
              <span className="text-sm text-gray-500">
                {progress.technicalQuestions.completed}/{progress.technicalQuestions.total}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div
                className="bg-purple-500 h-2 rounded-full transition-all duration-300"
                style={{
                  width: `${getProgressPercentage(
                    progress.technicalQuestions.completed,
                    progress.technicalQuestions.total
                  )}%`,
                }}
              ></div>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              {getProgressPercentage(
                progress.technicalQuestions.completed,
                progress.technicalQuestions.total
              )}% complete
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Coding Challenge</span>
            </div>
            <div className={`px-3 py-2 rounded-lg border text-sm font-medium ${getStatusColor(progress.codingChallenge)}`}>
              {progress.codingChallenge}
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 flex items-center">
              <Clock className="w-4 h-4 mr-2 text-green-500" />
              Speaking Time
            </span>
            <span className="text-sm font-mono text-gray-900">
              {formatTime(progress.speakingTime)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-gray-700 flex items-center">
              <Users className="w-4 h-4 mr-2 text-primary-500" />
              Active Participants
            </span>
            <span className="text-sm text-gray-900">
              {progress.activeParticipants}
            </span>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-4 border border-blue-200">
            <h4 className="text-sm font-semibold text-blue-900 mb-3 flex items-center">
              <div className="w-2 h-2 bg-blue-500 rounded-full mr-2"></div>
              Interview Tips
            </h4>
            <ul className="text-xs text-blue-700 space-y-2">
              <li className="flex items-start">
                <span className="text-blue-500 mr-2">•</span>
                <span>Take your time to think before answering</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-500 mr-2">•</span>
                <span>Ask clarifying questions when needed</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-500 mr-2">•</span>
                <span>Explain your thought process clearly</span>
              </li>
              <li className="flex items-start">
                <span className="text-blue-500 mr-2">•</span>
                <span>Test your code before submitting</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProgressStats;