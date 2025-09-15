import React, { useState, useEffect } from 'react';
import { Play, Copy, RotateCcw, Maximize2 } from 'lucide-react';

const CodingEditor = () => {
  const [code, setCode] = useState(`function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

// Optimize this function for better performance
// Hint: Consider using memoization or dynamic programming

console.log(fibonacci(10));`);

  const [output, setOutput] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const handleRunCode = () => {
    try {
      const logs = [];
      const originalLog = console.log;
      console.log = (...args) => {
        logs.push(args.join(' '));
        originalLog(...args);
      };

      eval(code);
      console.log = originalLog;
      setOutput(logs.join('\n') || 'Code executed successfully');
    } catch (error) {
      setOutput(`Error: ${error.message}`);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch (err) {
      console.error('Failed to copy code:', err);
    }
  };

  const handleReset = () => {
    setCode(`function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

// Optimize this function for better performance
// Hint: Consider using memoization or dynamic programming

console.log(fibonacci(10));`);
    setOutput('');
  };

  const addLineNumbers = (text) => {
    return text.split('\n').map((line, index) => (
      <div key={index} className="flex">
        <span className="text-gray-400 select-none w-8 text-right mr-4 text-sm">
          {index + 1}
        </span>
        <span className="flex-1">{line || ' '}</span>
      </div>
    ));
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-slate-200 h-full flex flex-col">
      <div className="border-b border-slate-200 p-4 flex items-center justify-between bg-gradient-to-r from-slate-50 to-gray-50">
        <div className="flex items-center space-x-4">
          <h3 className="text-lg font-semibold text-slate-900">Live Coding Environment</h3>
          <div className="flex items-center space-x-2">
            <span className="w-3 h-3 bg-red-500 rounded-full shadow-sm"></span>
            <span className="w-3 h-3 bg-yellow-500 rounded-full shadow-sm"></span>
            <span className="w-3 h-3 bg-green-500 rounded-full shadow-sm"></span>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleReset}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Reset Code"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={handleCopyCode}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Copy Code"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            title="Toggle Fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRunCode}
            className="flex items-center space-x-2 bg-gradient-to-r from-green-500 to-emerald-600 text-white px-4 py-2 rounded-lg hover:from-green-600 hover:to-emerald-700 transition-all shadow-lg hover:shadow-xl"
          >
            <Play className="w-4 h-4" />
            <span>Run Code</span>
          </button>
        </div>
      </div>

      <div className="flex-1 flex">
        <div className="flex-1 flex flex-col">
          <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
            <span className="text-sm font-medium text-gray-700">main.js</span>
          </div>
          <div className="flex-1 p-4">
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full h-full font-mono text-sm border-none outline-none resize-none bg-transparent"
              placeholder="Start coding..."
              spellCheck={false}
            />
          </div>
        </div>

        <div className="w-1/3 border-l border-slate-200 flex flex-col">
          <div className="bg-gradient-to-r from-slate-50 to-gray-50 px-4 py-2 border-b border-slate-200">
            <span className="text-sm font-medium text-slate-700">Output</span>
          </div>
          <div className="flex-1 p-4 bg-slate-900">
            <pre className="text-sm font-mono text-green-400 whitespace-pre-wrap">
              {output || 'Click "Run Code" to see output...'}
            </pre>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200 p-4 bg-gray-50">
        <div className="flex items-center justify-between text-sm text-gray-600">
          <div className="flex items-center space-x-4">
            <span>Language: JavaScript</span>
            <span>•</span>
            <span>Theme: Light</span>
          </div>
          <div className="flex items-center space-x-4">
            <span>Lines: {code.split('\n').length}</span>
            <span>•</span>
            <span>Characters: {code.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CodingEditor;