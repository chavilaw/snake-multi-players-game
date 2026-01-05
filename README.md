# Multiplayer Snake Game

A real-time multiplayer Snake game built with Node.js, Express, Socket.io, and vanilla JavaScript. Play with up to 4 players in the same game session.

## Features

- 🐍 **Multiplayer Snake Game**: Up to 4 players can compete simultaneously
- 🎮 **Real-time Gameplay**: Smooth, synchronized gameplay using Socket.io
- 🎨 **Color-coded Players**: Each player gets a unique color
- 🔊 **Sound Effects**: Audio feedback for collisions, eating food, and game start
- ⏸️ **Pause/Resume**: Players can pause and resume the game
- 🏆 **Winner Detection**: Automatic winner determination based on survival and snake length
- 📊 **Live Score Tracking**: Real-time score and timer display
- 🎯 **Lobby System**: Join lobby, set ready status, and start games

## Tech Stack

- **Backend**: Node.js, Express, Socket.io
- **Frontend**: Vanilla JavaScript, HTML5 Canvas, Vite
- **Styling**: Tailwind CSS

## Prerequisites

- Node.js (v14 or higher)
- npm (comes with Node.js)

## Installation

1. Clone or download this repository

2. Install server dependencies:
```bash
cd server
npm install
```

3. Install client dependencies:
```bash
cd ../client
npm install
```

## Running the Application

You need to run both the backend server and the frontend development server in separate terminals.

### Terminal A - Start Backend Server:
```bash
cd server
npm start
```

The server will start on `http://localhost:3000` (or the port specified in the `PORT` environment variable).

### Terminal B - Start Frontend Dev Server:
```bash
cd client
npm run dev
```

The Vite dev server will start (typically on `http://localhost:5173`). Open this URL in your browser to play the game.

## Game Rules

- Use arrow keys (or WASD) to control your snake's direction
- Eat food to grow your snake and increase your score
- Avoid colliding with walls, other players' snakes, or your own body
- The last player standing wins, or the player with the longest snake if all players die
- Maximum 4 players per game session

## Project Structure

```
webgame/
├── client/              # Frontend application
│   ├── src/            # Source files
│   │   ├── main.js     # Main client logic
│   │   ├── styles.css  # Custom styles
│   │   └── pages/      # HTML page templates
│   ├── public/         # Static assets
│   │   └── audio/      # Sound effects
│   ├── index.html      # Main HTML file
│   └── package.json    # Client dependencies
├── server/             # Backend application
│   ├── index.js        # Server logic and game state
│   └── package.json    # Server dependencies
└── README.md           # This file
```

## Building for Production

To build the frontend for production:

```bash
cd client
npm run build
```

The built files will be in `client/dist/`. The Express server will automatically serve these files if they exist.

## Environment Variables

- `PORT`: Server port (default: 3000)

Example:
```bash
PORT=8080 npm start
```

## Game Configuration

Game settings can be modified in `server/index.js`:

- `MAX_PLAYERS`: Maximum number of players (default: 4)
- `GRID_W`: Grid width in cells (default: 30)
- `GRID_H`: Grid height in cells (default: 20)
- `TICK_RATE`: Game ticks per second (default: 4)

## License

ISC

