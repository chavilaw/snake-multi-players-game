#!/bin/bash

# Script to start ngrok tunnels for both backend and frontend
# This exposes your local servers to the internet

# Colors for output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if ngrok is installed
if ! command -v ngrok &> /dev/null; then
    echo -e "${RED}ngrok is not installed.${NC}"
    echo "Please install ngrok from: https://ngrok.com/download"
    exit 1
fi

# Check if ports are in use
BACKEND_RUNNING=false
FRONTEND_RUNNING=false

if lsof -i :3000 > /dev/null; then
    BACKEND_RUNNING=true
    echo -e "${GREEN}✓ Backend server is running on port 3000${NC}"
else
    echo -e "${RED}✗ Backend server is NOT running on port 3000${NC}"
    echo -e "${YELLOW}ERROR: You must start your backend server BEFORE running ngrok!${NC}"
    echo ""
    echo "Start your servers with:"
    echo "  ./start.sh"
    echo ""
    echo "Or manually:"
    echo "  cd server && npm start"
    exit 1
fi

if lsof -i :5173 > /dev/null; then
    FRONTEND_RUNNING=true
    echo -e "${GREEN}✓ Frontend server is running on port 5173${NC}"
else
    echo -e "${YELLOW}⚠ Frontend server is NOT running on port 5173${NC}"
    echo "You can start it with: ./start.sh or cd client && npm run dev"
    echo ""
    read -p "Continue with ngrok anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Check if ngrok is already running
if pgrep -x "ngrok" > /dev/null; then
    echo -e "${YELLOW}ngrok is already running.${NC}"
    echo "Please stop it first with: pkill ngrok"
    exit 1
fi

echo -e "${GREEN}Starting ngrok tunnels...${NC}"
echo ""
echo "This will start TWO ngrok tunnels:"
echo "  1. Backend tunnel (port 3000) - for Socket.io connection"
echo "  2. Frontend tunnel (port 5173) - for players to access the game"
echo ""
echo -e "${YELLOW}IMPORTANT:${NC}"
echo "1. Copy the BACKEND ngrok URL (port 3000)"
echo "2. Start your frontend with:"
echo "   cd client"
echo "   VITE_SERVER_URL=https://BACKEND_NGROK_URL npm run dev"
echo ""
echo "3. Copy the FRONTEND ngrok URL (port 5173)"
echo "4. Share the FRONTEND URL with other players"
echo ""
echo "Press Ctrl+C to stop both tunnels"
echo ""
echo "========================================="
echo ""

# Start ngrok for backend (port 3000) in background
echo -e "${GREEN}Starting backend tunnel (port 3000)...${NC}"
ngrok http 3000 --log=stdout > ngrok-backend.log 2>&1 &
BACKEND_NGROK_PID=$!
sleep 2

# Start ngrok for frontend (port 5173) in background  
echo -e "${GREEN}Starting frontend tunnel (port 5173)...${NC}"
ngrok http 5173 --log=stdout > ngrok-frontend.log 2>&1 &
FRONTEND_NGROK_PID=$!
sleep 3

# Try to extract URLs from ngrok API (if available)
echo ""
echo "========================================="
echo -e "${GREEN}Ngrok tunnels started!${NC}"
echo "========================================="
echo ""
echo "To see your ngrok URLs, open these in your browser:"
echo "  Backend:  http://127.0.0.1:4040 (or check ngrok-backend.log)"
echo "  Frontend: http://127.0.0.1:4041 (or check ngrok-frontend.log)"
echo ""
echo "Or check the ngrok web interface at:"
echo "  http://127.0.0.1:4040 (backend)"
echo "  http://127.0.0.1:4041 (frontend)"
echo ""
echo "Press Ctrl+C to stop both tunnels"
echo ""

# Wait for user interrupt
trap "echo ''; echo 'Stopping ngrok tunnels...'; kill $BACKEND_NGROK_PID $FRONTEND_NGROK_PID 2>/dev/null; exit" INT

# Keep script running
wait
