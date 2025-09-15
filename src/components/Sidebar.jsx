import React, { useState } from 'react';
import { Video, History, BarChart3 } from 'lucide-react';

const Sidebar = () => {
  const [activeItem, setActiveItem] = useState('mock-interviews');

  const navigationItems = [
    {
      id: 'mock-interviews',
      label: 'Mock Interviews',
      icon: Video,
    },
    {
      id: 'interview-history',
      label: 'Interview History',
      icon: History,
    },
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: BarChart3,
    },
  ];

  return (
    <div className="w-64 bg-white border-r border-slate-200 flex flex-col shadow-lg">
      <div className="p-6 border-b border-slate-200 bg-gradient-to-r from-blue-600 to-purple-600">
        <h1 className="text-xl font-bold text-white">InterviewPro</h1>
        <p className="text-sm text-blue-100 mt-1">Virtual Interview Platform</p>
      </div>

      <nav className="flex-1 px-4 py-6">
        <ul className="space-y-2">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeItem === item.id;

            return (
              <li key={item.id}>
                <button
                  onClick={() => setActiveItem(item.id)}
                  className={`w-full flex items-center px-4 py-3 text-left rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-50 to-purple-50 text-blue-700 border border-blue-200 shadow-sm'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 hover:shadow-sm'
                  }`}
                >
                  <Icon className={`w-5 h-5 mr-3 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span className="font-medium">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="p-4 border-t border-slate-200">
        <div className="bg-gradient-to-r from-emerald-50 to-teal-50 rounded-xl p-4 border border-emerald-200">
          <div className="flex items-center">
            <div className="w-10 h-10 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full flex items-center justify-center shadow-lg">
              <span className="text-white text-sm font-bold">RC</span>
            </div>
            <div className="ml-3">
              <p className="text-sm font-semibold text-slate-900">Rishi Chowdary</p>
              <div className="flex items-center">
                <div className="w-2 h-2 bg-emerald-500 rounded-full mr-2"></div>
                <p className="text-xs text-emerald-700 font-medium">Premium Member</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Sidebar;