#!/bin/bash

# Start script for Real-time Voice Bot servers
# This starts both the Node.js server and FastAPI server

echo "🚀 Starting Real-time Voice Bot servers..."

# Check if required directories exist
if [ ! -d "backend" ]; then
    echo "❌ backend directory not found. Run this script from the project root."
    exit 1
fi

# Function to check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check if Node.js is installed
if ! command_exists node; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    exit 1
fi

# Check if Python is installed
if ! command_exists python3; then
    echo "❌ Python 3 is not installed. Please install Python 3 first."
    exit 1
fi

# Check if pip is installed
if ! command_exists pip3; then
    echo "❌ pip3 is not installed. Please install pip3 first."
    exit 1
fi

echo "✅ Prerequisites check passed"

# Install Node.js dependencies
echo "📦 Installing Node.js dependencies..."
cd backend
if [ ! -f "package.json" ]; then
    echo "❌ package.json not found in backend directory"
    exit 1
fi

npm install
if [ $? -ne 0 ]; then
    echo "❌ Failed to install Node.js dependencies"
    exit 1
fi

# Install Python dependencies
echo "📦 Installing Python dependencies..."
if [ ! -f "requirements.txt" ]; then
    echo "❌ requirements.txt not found in backend directory"
    exit 1
fi

pip3 install -r requirements.txt
if [ $? -ne 0 ]; then
    echo "❌ Failed to install Python dependencies"
    exit 1
fi

# Check environment variables
echo "🔧 Checking environment configuration..."
if [ ! -f ".env" ]; then
    if [ -f ".env.example" ]; then
        echo "⚠️  .env file not found. Creating from .env.example..."
        cp .env.example .env
        echo "📝 Please edit .env file with your actual API keys and credentials"
    else
        echo "❌ Neither .env nor .env.example found. Please create .env file with required variables."
        exit 1
    fi
fi

echo "✅ Environment configuration ready"

# Start servers in background
echo "🚀 Starting FastAPI server (port 8000)..."
python3 realtime_voice_bot.py &
FASTAPI_PID=$!

sleep 3

echo "🚀 Starting Node.js server (port 3001)..."
node server.js &
NODEJS_PID=$!

sleep 2

echo ""
echo "🎉 Servers started successfully!"
echo ""
echo "📡 Server URLs:"
echo "   Node.js Server:  http://localhost:3001"
echo "   FastAPI Server:  http://localhost:8000"
echo "   React Frontend:  http://localhost:3000"
echo ""
echo "🔗 API Endpoints:"
echo "   Health Check:    http://localhost:3001/health"
echo "   Voice Config:    http://localhost:3001/voice-config"
echo "   Token Generation: http://localhost:3001/get-token"
echo "   FastAPI Health:  http://localhost:8000/health"
echo "   Voice Sessions:  http://localhost:8000/sessions"
echo ""
echo "⚠️  IMPORTANT SETUP:"
echo "   1. Set TWILIO_ACCOUNT_SID in .env"
echo "   2. Set TWILIO_API_KEY_SID in .env"
echo "   3. Set TWILIO_API_KEY_SECRET in .env"
echo "   4. Set OPENAI_API_KEY in .env"
echo ""
echo "🛑 To stop servers: kill $FASTAPI_PID $NODEJS_PID"
echo ""

# Wait for servers to run
wait