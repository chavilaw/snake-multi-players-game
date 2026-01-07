#!/bin/bash

# Start script for multiplayer snake game
# Starts both backend and frontend servers

echo "Starting Multiplayer Snake Game servers..."

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Start backend server
echo "Starting backend server on port 3000..."
cd server
npm start > ../server.log 2>&1 &
BACKEND_PID=$!
echo "Backend server started (PID: $BACKEND_PID)"
cd ..

# Wait a moment for backend to start
sleep 2

# Start frontend server
echo "Starting frontend server on port 5173..."
cd client
npm run dev > ../client.log 2>&1 &
FRONTEND_PID=$!
echo "Frontend server started (PID: $FRONTEND_PID)"
cd ..

# Save PIDs to a file for stop script
echo "$BACKEND_PID" > .server.pid
echo "$FRONTEND_PID" >> .server.pid

echo ""
echo "========================================="
echo "Servers started successfully!"
echo "Backend:  http://localhost:3000 (PID: $BACKEND_PID)"
echo "Frontend: http://localhost:5173 (PID: $FRONTEND_PID)"
echo ""
echo "Logs:"
echo "  Backend:  server.log"
echo "  Frontend: client.log"
echo ""
echo "To stop servers, run: ./stop.sh"
echo "========================================="

