# Virtual Interview Platform

A modern React-based virtual interview platform that provides a complete interview experience with video conferencing, live coding, chat, and progress tracking.

## Features

### 🎥 Video Conference Interface
- **Participant Grid**: 4-person grid layout showing Host, Candidate, HR Manager, and AI Interviewer Bot
- **Visual Indicators**: Host crown, bot icons, mute/unmute status, camera on/off
- **Meeting Controls**: Mute/unmute, camera toggle, screen sharing, chat, invite participants

### 💻 Live Coding Environment
- **Online IDE**: Syntax-highlighted code editor with JavaScript support
- **Real-time Execution**: Run code and see output instantly
- **Code Management**: Copy, reset, and fullscreen modes
- **Pre-populated Examples**: Fibonacci optimization challenge included

### 💬 Real-time Chat
- **Multi-participant Chat**: Messages from all interview participants
- **Timestamped Messages**: Clear message history with sender identification
- **Live Interaction**: Send and receive messages during the interview

### 📊 Progress Tracking
- **Question Progress**: Track behavioral and technical questions completion
- **Coding Challenge Status**: Monitor coding challenge progress
- **Speaking Time**: Real-time speaking time counter
- **Active Participants**: Live participant count

### 🤖 AI Integration (Placeholder)
- **AI Interviewer Bot**: Simulated AI participant with automated questions
- **Zoom Web SDK Ready**: Placeholder for Zoom integration

## Project Structure

```
src/
├── components/
│   ├── Sidebar.jsx              # Navigation sidebar
│   ├── ParticipantCard.jsx      # Individual participant video card
│   ├── ParticipantGrid.jsx      # 4-person participant grid
│   ├── CodingEditor.jsx         # Live coding environment
│   ├── ChatBox.jsx              # Meeting chat interface
│   ├── ProgressStats.jsx        # Progress and statistics panel
│   └── MeetingControls.jsx      # Meeting control buttons
├── App.jsx                      # Main application layout
├── index.js                     # React application entry point
└── index.css                    # Global styles with Tailwind
```

## Technology Stack

- **React 18** - Modern functional components with hooks
- **TailwindCSS** - Utility-first CSS framework
- **Lucide React** - Beautiful icon library
- **JavaScript** - ES6+ syntax

## Getting Started

### Prerequisites
- Node.js (version 14 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm start
```

3. Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

### Available Scripts

- `npm start` - Runs the app in development mode
- `npm run build` - Builds the app for production
- `npm test` - Launches the test runner
- `npm run eject` - Ejects from Create React App (one-way operation)

## Features in Detail

### Responsive Design
- **Desktop Optimized**: Full-featured layout for desktop screens
- **Tablet Support**: Responsive grid system for tablet devices
- **Mobile Considerations**: Layout adapts to smaller screens

### Interview Flow
1. **Pre-interview Setup**: Join Zoom meeting placeholder
2. **Behavioral Questions**: Track progress through behavioral assessment
3. **Technical Questions**: Monitor technical question completion
4. **Live Coding**: Real-time coding challenge with execution
5. **Real-time Chat**: Continuous communication throughout

### UI/UX Features
- **Clean Modern Design**: Professional interview environment
- **Visual Feedback**: Clear status indicators and progress bars
- **Intuitive Controls**: Easy-to-use meeting controls
- **Accessibility**: Keyboard navigation and screen reader support

## Future Enhancements

### Planned Integrations
- **Zoom Web SDK**: Full video conferencing integration
- **AI Interview Bot**: Advanced AI-powered interview questions
- **Recording**: Interview session recording and playback
- **Analytics**: Detailed interview performance analytics

### Additional Features
- **Multiple Languages**: Support for various programming languages
- **Code Collaboration**: Real-time collaborative coding
- **Whiteboard**: Virtual whiteboard for system design questions
- **Calendar Integration**: Schedule and manage interviews

## Development Notes

### Component Architecture
- All components are functional with React hooks
- Props are passed down from the main App component
- State management is handled locally within components
- Event handlers are defined at the component level

### Styling Approach
- TailwindCSS utility classes for rapid development
- Responsive design with mobile-first approach
- Custom color palette for brand consistency
- Hover and focus states for interactive elements

### Code Quality
- ESLint configuration for code consistency
- Functional programming patterns
- Clean, readable component structure
- Comprehensive prop validation

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please open an issue in the GitHub repository.