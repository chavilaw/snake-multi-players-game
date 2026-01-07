#!/bin/bash

# Stop script for multiplayer snake game
# Stops both backend and frontend servers

echo "Stopping Multiplayer Snake Game servers..."

# Get the directory where the script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Check if PID file exists
if [ -f .server.pid ]; then
    # Read PIDs from file
    PIDS=$(cat .server.pid)
    
    for PID in $PIDS; do
        if ps -p $PID > /dev/null 2>&1; then
            echo "Stopping process $PID..."
            kill $PID
            # Wait a moment, then force kill if still running
            sleep 1
            if ps -p $PID > /dev/null 2>&1; then
                echo "Force killing process $PID..."
                kill -9 $PID
            fi
        else
            echo "Process $PID is not running"
        fi
    done
    
    # Remove PID file
    rm .server.pid
    echo "Servers stopped."
else
    echo "No PID file found. Trying to find and kill processes..."
    
    # Try to kill by port
    echo "Killing process on port 3000 (backend)..."
    lsof -ti:3000 | xargs kill -9 2>/dev/null || echo "No process on port 3000"
    
    echo "Killing process on port 5173 (frontend)..."
    lsof -ti:5173 | xargs kill -9 2>/dev/null || echo "No process on port 5173"
    
    echo "Done."
fi

