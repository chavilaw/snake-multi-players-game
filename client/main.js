import { io } from "socket.io-client";
import { soundManager } from './soundManager.js';
const socket = io();

// DOM refs
const joinSection = document.getElementById('join');
const nameSelect = document.getElementById('name');
const customNameInput = document.getElementById('customName');
const joinBtn = document.getElementById('joinBtn');
const errorDiv = document.getElementById('error');

const menuModal = document.getElementById('menuModal');
const menuBtn = document.getElementById('menuBtn');
const resumeBtn = document.getElementById('resumeBtn');
const menuLeaveBtn = document.getElementById('menuLeaveBtn');
const pauseBtn = document.getElementById('pauseBtn');
const quitBtn = document.getElementById('quitBtn');

const resultModal = document.getElementById('resultModal');
const winnerNameSpan = document.getElementById('winnerName');
const finalScoreSpan = document.getElementById('finalScore');
const playAgainBtn = document.getElementById('playAgainBtn');
const resultLeaveBtn = document.getElementById('resultLeaveBtn');

const soundEffectsToggle = document.getElementById('soundEffects');

const scoreboard = document.getElementById('scoreboard');
const playersScoreList = document.getElementById('playersScoreList');

const lobbySection = document.getElementById('lobby');
const playersList = document.getElementById('playersList');
const readyBtn = document.getElementById('readyBtn');
const startBtn = document.getElementById('startBtn');

const gameSection = document.getElementById('game');
const gameGrid = document.getElementById('gameGrid');
const timerSpan = document.getElementById('timer');
const scoreSpan = document.getElementById('score');
const statusSpan = document.getElementById('status');
const leaveBtn = document.getElementById('leaveBtn');

let myPlayer = null;
let lastLobbyPlayers = [];
let currentGameState = null;
let lastGameState = null;          // previous server state used for interpolation
let lastStateRecvTs = 0;          // timestamp when currentGameState was received
let rafId = null;

let grid = { w: 30, h: 20 };
let cellSize = 20;
let tickMs = 125; // will be overwritten by game:started if server sends tickMs

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// Check if gameGrid exits
function initGrid() {
  if (!gameGrid) {
    console.error('gameGrid element not found');
    return;
  }
  // Clear existing cells
  gameGrid.innerHTML = '';

  const cells = [];
  
  // Loop to generate 600 cell divs
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      cell.setAttribute('data-x', x);
      cell.setAttribute('data-y', y);
      cell.style.backgroundColor = '#000000';
      gameGrid.appendChild(cell);
      cells.push(cell);
    }
  }
  console.log('Grid initialized with 600 cells');
  window.gridCells = cells;
  
  // Show grid after initialization to prevent flash
  if (gameGrid) {
    gameGrid.classList.add('initialized');
  }
}
// Get cell by cood
function getCell(x, y) {

  if (x < 0 || x >= grid.w || y < 0 || y >= grid.h) {
    return null;  
  }
  const index = y * grid.w + x;
  // Get cell from array
  if (window.gridCells && window.gridCells[index]) {
    return window.gridCells[index];
  }
  return gameGrid.querySelector(`[data-x="${x}"][data-y="${y}"]`);
}

// Update Cell
function updateCell(x, y, color, opacity, border) {
  const cell = getCell(x, y);
  if (!cell) return;

  if (color.startsWith('rgba')) {
    cell.style.backgroundColor = color;
  } else if (opacity !== undefined && opacity < 1){
    // Hex to rgba
    const rgba = colorWithAlpha(color, opacity);
    cell.style.backgroundColor = rgba;
  } else {
    cell.style.backgroundColor = color;
  }

  if (opacity !== undefined) {
    cell.style.opacity = opacity;
  }

  // Snake heads (or body segments with border='none')
  if (border !== undefined) {
    if (border === 'none') {
      cell.style.border = 'none';
    } else {
      cell.style.border = border;
    }
  }
}

// build an interpolated "render state" between last and current server states
function interpolateStates(prev, curr, alpha) {
  // if we dont have a prev state, return curr 
  if (!prev) return curr;

  // interpolate elapsedMs
  const elapsedMs = ('elapsedMs' in prev && 'elapsedMs' in curr)
    ? lerp(prev.elapsedMs, curr.elapsedMs, alpha)
    : curr.elapsedMs || 0;

  // foods: choose curr
  const foods = curr.foods || [];

  // players: for each player in curr, attempt to interpolate snake segments
  const players = (curr.players || []).map(pCurr => {
    const pPrev = (prev.players || []).find(x => x.id === pCurr.id);
    if (!pPrev || !pPrev.snake || !pCurr.snake) {
      // no previous or dead/respawned -> use current state 
      return {
        id: pCurr.id,
        name: pCurr.name,
        color: pCurr.color,
        alive: !!pCurr.alive,
        snake: (pCurr.snake || []).map(s => ({ x: s.x, y: s.y }))
      };
    }

    // if snake lengths match, interpolate each corresponding segment
    if (pPrev.snake.length === pCurr.snake.length) {
      const snake = pCurr.snake.map((segCurr, i) => {
        const segPrev = pPrev.snake[i];
        return {
          x: lerp(segPrev.x, segCurr.x, alpha),
          y: lerp(segPrev.y, segCurr.y, alpha)
        };
      });
      return {
        id: pCurr.id,
        name: pCurr.name,
        color: pCurr.color,
        alive: !!pCurr.alive,
        snake
      };
    }

    // length changed (growth or death) -> fall back to snapping to current positions
    return {
      id: pCurr.id,
      name: pCurr.name,
      color: pCurr.color,
      alive: !!pCurr.alive,
      snake: (pCurr.snake || []).map(s => ({ x: s.x, y: s.y }))
    };
  });

  return { players, foods, elapsedMs };
}

// Draw an interpolated render-state (x,y may be fractional)
function drawInterpolatedState(state) {
  if (!state) return;
  const players = state.players || [];
  const foods = state.foods || [];
  const elapsedMs = state.elapsedMs || 0;
  timerSpan.textContent = `${Math.floor(elapsedMs / 1000)}s`;

  // Score update
  if (myPlayer) {
    const currPlayer = players.find(p => p.id === myPlayer.id);
    if (currPlayer && currPlayer.snake) {
      scoreSpan.textContent = `${currPlayer.snake.length}`;
    } else {
      scoreSpan.textContent = '0';
    }
  }
  // Update scoreboard for all
  renderPlayerScores(players);

  // clear
  if (window.gridCells) {
    window.gridCells.forEach(cell => {
      cell.style.backgroundColor = '#000000';
      cell.style.opacity = '1';
      // Reset border to default grid line (will be overridden by snake/food)
      cell.style.border = '1px solid #333333';
    });
  }

  // draw foods
  for (const f of foods) {
    const x = Math.floor(f.x);
    const y = Math.floor(f.y);
    updateCell(x, y, '#e63946');
  }

  // body segments (draw lighter for tail)
  for (const p of players) {
    if (!p.snake || p.snake.length === 0) continue;
    for (let i = p.snake.length - 1; i >= 0; i--) {
      const seg = p.snake[i];
      const x = Math.floor(seg.x);
      const y = Math.floor(seg.y);
      const alphaFade = 1 - (i / Math.max(p.snake.length, 8)) * 0.6; 
      const color = p.color || '#666';

      const rgbaColor = colorWithAlpha(color, alphaFade);
      // Remove border for body segments to avoid grid line "trace" effect
      updateCell(x, y, rgbaColor, undefined, 'none');
    }
  }

  // heads (draw on top)
  const myId = myPlayer ? myPlayer.id : null;
  for (const p of players) {
    if (!p.snake || p.snake.length === 0) continue;
    const head = p.snake[0];
    const x = Math.floor(head.x);
    const y = Math.floor(head.y);
    const color = p.color || '#666';

    // Border style based on ur snake or not
    const isMySnake = (p.id === myId);
    const borderWidth = isMySnake ? '3px' : '1px';
    const borderColor = isMySnake ? '#ffd166' : '#222';
    const border = `${borderWidth} solid ${borderColor}`;

    updateCell(x, y, color, undefined, border);
  }
}

function colorWithAlpha(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function startRenderLoop() {
  if (rafId) return;
  rafId = requestAnimationFrame(renderLoop);
}

function stopRenderLoop() {
  if (!rafId) return;
  cancelAnimationFrame(rafId);
  rafId = null;
}

function renderLoop() {
  rafId = requestAnimationFrame(renderLoop);

  if (!currentGameState) return;

  // if no previous state, draw the current state snapped
  const now = Date.now();
  const baseTs = lastStateRecvTs || now;
  const prev = lastGameState;
  const curr = currentGameState;

  // determine alpha based on tickMs
  const denom = Math.max(1, tickMs);
  const elapsedSinceRecv = now - baseTs;
  const alpha = prev ? clamp(elapsedSinceRecv / denom, 0, 1) : 1;

  const renderState = interpolateStates(prev, curr, alpha);
  drawInterpolatedState(renderState);
}

// UI rendering functions
function renderLobbyPlayers(players) {
  playersList.innerHTML = '';
  const playerCount = document.getElementById('playerCount');
  if (playerCount) playerCount.textContent = players.length;

  players.forEach(p => {
    const playerElement = document.createElement('p');
    playerElement.className = 'text-grey flex flex-row items-center gap-2';
    const icon = p.isHost ?
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#b9b9b9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"></path>
        <path d="M5 21h14"></path>
      </svg>` :
      `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#b9b9b9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 10h.01"></path>
        <path d="M15 10h.01"></path>
        <path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z"></path>
      </svg>`;
    const swatch = `<span class="w-4 h-4 rounded inline-block mr-2" style="background:${p.color}"></span>`;
    const readyStatus = p.ready ? '<span class="text-green-400 ml-2">✓ Ready</span>' : '<span class="text-gray-500 ml-2">Not ready</span>';
    playerElement.innerHTML = `${icon}${swatch}<strong>${escapeHtml(p.name)}</strong>${p.isHost ? ' (Host)' : ''}${readyStatus}`;
    playersList.appendChild(playerElement);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function renderPlayerScores(players) {
  if (!playersScoreList) return;

  // Clear existing scores
  playersScoreList.innerHTML = '';

  // Sort players by scores
  const sorted = [...players].sort((a, b) => {
    const scoreA = a.snake ? a.snake.length : 0;
    const scoreB = b.snake ? b.snake.length : 0;
    if (scoreB != scoreA) return scoreB - scoreA; // higher first
    return a.name.localeCompare(b.name); // alphabetically if tie
  });

  // Scoreboard for all players
  sorted.forEach(p => {
    const score = p.snake ? p.snake.length : 0;
    const isAlive = p.alive !== false;
    const isMe = myPlayer && p.id === myPlayer.id;

    const playerScoreElement = document.createElement('div');
    playerScoreElement.className = `flex flex-row items-center gap-3 px-4 py-3 rounded-lg bg-dark-input ${isMe ? 'border-2 border-yellow-400 shadow-lg shadow-yellow-400/20' : 'border border-gray-700'}`;

    const colorSwatch = `<span class="w-5 h-5 rounded-full inline-block shadow-sm" style="background:${p.color || '#666'}"></span>`;
    const name = `<span class="text-grey ${isMe ? 'font-bold text-white' : 'font-medium'}">${escapeHtml(p.name)}</span>`;
    const scoreText = `<span class="text-white font-bold text-lg">${score}</span>`;
    const status = isAlive ? '' : `<span class="text-red-400 text-xs ml-2 font-medium">(Dead)</span>`;
    
    playerScoreElement.innerHTML = `${colorSwatch}${name}<span class="text-grey mx-1">:</span>${scoreText}${status}`;
    playersScoreList.appendChild(playerScoreElement);
  });
}


function updateControls() {
  if (!myPlayer) {
    readyBtn.disabled = true;
    startBtn.hidden = true;
    return;
  }
  readyBtn.disabled = false;
  readyBtn.textContent = myPlayer.ready ? 'Unready' : 'Ready';
  startBtn.hidden = !myPlayer.isHost;
}

// socket handlers
socket.on('connect', () => { console.log('connected', socket.id); });

socket.on('lobby:joinResult', (res) => {
  if (!res.ok) {
    if (res.reason === 'name-taken') errorDiv.textContent = 'Name already taken.';
    else if (res.reason === 'lobby-full') errorDiv.textContent = 'Lobby full (max players).';
    else if (res.reason === 'invalid-name') errorDiv.textContent = 'Invalid name.';
    else if (res.reason === 'game-running') errorDiv.textContent = 'Game currently running, try later.';
    else errorDiv.textContent = 'Join failed.';
    return;
  }
  errorDiv.textContent = '';
  myPlayer = res.player;
  joinSection.hidden = true;
  lobbySection.hidden = false;
  renderLobbyPlayers(res.players || []);
  lastLobbyPlayers = res.players || [];
  updateControls();
});

socket.on('lobby:state', ({ players }) => {
  renderLobbyPlayers(players || []);
  lastLobbyPlayers = players || [];
  if (myPlayer) {
    const me = players.find(p => p.id === myPlayer.id);
    if (me) myPlayer = me;
    else {
      myPlayer = null;
      lobbySection.hidden = true;
      joinSection.hidden = false;
    }
  }
  updateControls();
});

socket.on('host:startRejected', (info) => {
  statusSpan.textContent = 'Start rejected: ' + (info.reason || 'unknown');
});

socket.on('game:started', (info) => {
  grid = info.grid || grid;
  tickMs = info.tickMs || tickMs;
  fitGrid();
  initGrid();
  lobbySection.hidden = true;
  gameSection.hidden = false;
  statusSpan.textContent = '';
  // make sure render loop is running
  startRenderLoop();
  soundManager.play('gameStart');
});

socket.on('game:state', (state) => {
  // Save the previous state for comparison
  const prevStateForComparison = currentGameState;

  // shift states: last <- current, current <- new
  lastGameState = currentGameState ? structuredClone(currentGameState) : null;
  currentGameState = state;
  lastStateRecvTs = Date.now();
  // make sure render loop is running
  startRenderLoop();

  // Comparison Logic
  if (!myPlayer) return;
  const currentPlayer = state.players?.find(p => p.id === myPlayer.id);
  if (!currentPlayer) return;

  if (prevStateForComparison) {
    // Use the eat sound effect (if the player ate food)
    const prevPlayer = prevStateForComparison.players?.find(p => p.id === myPlayer.id);
    const prevLength = prevPlayer?.snake?.length || 0;
    const currLength = currentPlayer?.snake?.length || 0;
    if (currLength > prevLength) {
      soundManager.play('eat');
    }
    // Use the hit sound effect (if the player died)
    if (prevPlayer) {
      const prevAlive = prevPlayer.alive ?? false;
      const currAlive = currentPlayer.alive || false;
      if (!currAlive && prevAlive) {
        soundManager.play('hit');
      }
    }
  }
});

// end screen handling
socket.on('game:ended', (payload) => {
  // Winner's score = snake length
  const winner = payload.winner;
  let winnerScore = 0;

  if (winner) {
    // Find the winner from the final array
    const winnerData = payload.final.find(p => p.id === winner.id);
    if (winnerData) {
      winnerScore = winnerData.length;
    }
    winnerNameSpan.textContent = winner.name;
  } else {
    winnerNameSpan.textContent = 'Game ended. No winner.';
    winnerScore = 0; // No winner = 0 points
  }
  finalScoreSpan.textContent = `${winnerScore} points`;

  resultModal.hidden = false;
  stopRenderLoop();
}); 

// Pause message
socket.on('game:paused', ({ playerName }) => {
  // Display message to all players
  statusSpan.textContent = `Game paused by ${playerName}`;
  const statusRow = document.getElementById('statusRow');
  if (statusRow) {
    statusRow.style.display = 'block';
  }
});

// Resume message - hide status when game resumes
socket.on('game:resumed', ({ playerName }) => {
  statusSpan.textContent = '';
  const statusRow = document.getElementById('statusRow');
  if (statusRow) {
    statusRow.style.display = 'none';
  }
});

// Quit message
socket.on('game:playerQuit', ({ playerName }) => {
  statusSpan.textContent = `Game quit by ${playerName}`;
  const statusRow = document.getElementById('statusRow');
  if (statusRow) {
    statusRow.style.display = 'block';
  }
});

// Button event listeners
joinBtn.addEventListener('click', () => {
  // Use custom name if provided, otherwise use selected name
  const customName = (customNameInput?.value || '').trim();
  const selectedName = nameSelect.value || '';
  const name = customName || selectedName;
  if (!name) { errorDiv.textContent = 'Enter a name.'; return; }
  socket.emit('lobby:tryJoin', { name });
});

readyBtn.addEventListener('click', () => {
  if (!myPlayer) return;
  socket.emit('lobby:setReady', { ready: !myPlayer.ready });
});

startBtn.addEventListener('click', () => {
  socket.emit('host:startGame');
});

leaveBtn.addEventListener('click', () => {
  location.reload();
});

// Play again btn
if (playAgainBtn) {
  playAgainBtn.addEventListener('click', () => {
    resultModal.hidden = true;
    gameSection.hidden = true;
    lobbySection.hidden = false;
    // Clear game state variables
    currentGameState = null;
    lastGameState = null;
  });
}

// Result leave btn
if (resultLeaveBtn) {
  resultLeaveBtn.addEventListener('click', () => {
    socket.disconnect();
    location.reload();
  });
}
// Close result modal
if (resultModal) {
  resultModal.addEventListener('click', (e) => {
    if (e.target === resultModal) {
      resultModal.hidden = true;
    }
  });
}

// Open the menu table
if (menuBtn) {
  menuBtn.addEventListener('click', () => {
    menuModal.hidden = false;
  });
}
// Resume game + leave menu
if (resumeBtn) {
  resumeBtn.addEventListener('click', () => {
    menuModal.hidden = true;
    socket.emit('player:resume'); // send resume request to server
  });
}

// Close menu when clicking outside (on the dark overlay)
if (menuModal) {
  menuModal.addEventListener('click', (e) => {
    if (e.target === menuModal) {
      menuModal.hidden = true;
    }
  });
}
// Leave game + disconnect
if (menuLeaveBtn) {
  menuLeaveBtn.addEventListener('click', () => {
    socket.disconnect(); 
    location.reload();
  });
}

// Pause the game
if (pauseBtn) {
  pauseBtn.addEventListener('click', () => {
    menuModal.hidden = true;
    socket.emit('player:pause'); // send pause request to server
  });
} 

// Quit the game + back to lobby
if (quitBtn) {
  quitBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to quit the game?')) {
      socket.emit('player:quit'); // send quit to server
      setTimeout(() => {
        location.reload();
      }, 500); 
    }
  });
}


window.addEventListener('keydown', (ev) => {
  if (!currentGameState) return;
  const key = ev.key;
  let dir = null;
  if (key === 'ArrowUp' || key === 'w') dir = 'up';
  else if (key === 'ArrowDown' || key === 's') dir = 'down';
  else if (key === 'ArrowLeft' || key === 'a') dir = 'left';
  else if (key === 'ArrowRight' || key === 'd') dir = 'right';
  else if (key === 'p') {
      socket.emit('player:pause');
    }
  if (dir) {
    socket.emit('player:direction', { dir });
    ev.preventDefault();
  }
});

// canvas drawing
function fitGrid() {

  if (!gameGrid) return;

  const maxW = Math.min(900, window.innerWidth - 200); // More space for padding
  const maxH = Math.min(600, window.innerHeight - 200);
  cellSize = Math.floor(Math.min(maxW / grid.w, maxH / grid.h));
  
  // Calculate total grid size
  const gridWidth = cellSize * grid.w;   // 30 columns
  const gridHeight = cellSize * grid.h;  // 20 rows

  // Set the grid container size
  gameGrid.style.width = gridWidth + 'px';
  gameGrid.style.height = gridHeight + 'px';
  console.log('Grid resized to', gridWidth, 'x', gridHeight);
}


// Sound effect toggles
soundEffectsToggle.checked = soundManager.soundEffectsEnabled;
soundEffectsToggle.addEventListener('change', () => {
  soundManager.setSoundEffectsEnabled(soundEffectsToggle.checked);
});

window.addEventListener('resize', () => { if (!gameSection.hidden) fitGrid(); });

fitGrid();
initGrid();
