import { io } from "socket.io-client";

const socket = io();

// DOM refs
const joinSection = document.getElementById('join');
const nameSelect = document.getElementById('name');
const customNameInput = document.getElementById('customName');
const joinBtn = document.getElementById('joinBtn');
const errorDiv = document.getElementById('error');

const lobbySection = document.getElementById('lobby');
const playersList = document.getElementById('playersList');
const readyBtn = document.getElementById('readyBtn');
const startBtn = document.getElementById('startBtn');

const gameSection = document.getElementById('game');
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const timerSpan = document.getElementById('timer');
const statusSpan = document.getElementById('status');
const leaveBtn = document.getElementById('leaveBtn');

let myPlayer = null;
let lastLobbyPlayers = [];
let currentGameState = null;
let grid = { w: 30, h: 20 };
let cellSize = 20;
let tickMs = 125;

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
  return String(s).replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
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
  // show the users color in the UI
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
  fitCanvas();
  lobbySection.hidden = true;
  gameSection.hidden = false;
  statusSpan.textContent = 'Game running';
});

// draw game state = server sends elapsedMs (timer)
socket.on('game:state', (state) => {
  currentGameState = state;
  drawGameState(state);
});

socket.on('game:ended', (payload) => {
  const winner = payload.winner;
  if (winner) {
    statusSpan.textContent = `Game ended. Winner: ${winner.name}`;
  } else {
    statusSpan.textContent = 'Game ended. No winner.';
  }
  setTimeout(() => {
    gameSection.hidden = true;
    lobbySection.hidden = false;
    currentGameState = null;
  }, 8000);
});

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

window.addEventListener('keydown', (ev) => {
  if (!currentGameState) return;
  const key = ev.key;
  let dir = null;
  if (key === 'ArrowUp' || key === 'w') dir = 'up';
  else if (key === 'ArrowDown' || key === 's') dir = 'down';
  else if (key === 'ArrowLeft' || key === 'a') dir = 'left';
  else if (key === 'ArrowRight' || key === 'd') dir = 'right';
  if (dir) {
    socket.emit('player:direction', { dir });
    ev.preventDefault();
  }
});

// canvas drawing
function fitCanvas() {
  const maxW = Math.min(900, window.innerWidth - 40);
  const maxH = Math.min(600, window.innerHeight - 200);
  cellSize = Math.floor(Math.min(maxW / grid.w, maxH / grid.h));
  canvas.width = cellSize * grid.w;
  canvas.height = cellSize * grid.h;
}

window.addEventListener('resize', () => { if (!gameSection.hidden) fitCanvas(); });

function drawGameState(state) {
  if (!state) return;
  const players = state.players || [];
  const foods = state.foods || [];
  const elapsedMs = state.elapsedMs || 0;
  timerSpan.textContent = `Elapsed: ${Math.floor(elapsedMs / 1000)}s`;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const f of foods) {
    drawCell(f.x, f.y, '#e63946');
  }

  const myId = myPlayer ? myPlayer.id : null;
  for (const p of players) {
    if (!p.snake || p.snake.length === 0) continue;
    for (let i = p.snake.length - 1; i >= 0; i--) {
      const seg = p.snake[i];
      const alpha = 1 - (i / Math.max(p.snake.length, 8)) * 0.6;
      const color = p.color || '#666';
      ctx.fillStyle = colorWithAlpha(color, alpha);
      drawCell(seg.x, seg.y, ctx.fillStyle);
    }
  }

  for (const p of players) {
    if (!p.snake || p.snake.length === 0) continue;
    const head = p.snake[0];
    const color = p.color || '#666';
    drawCell(head.x, head.y, color);
    ctx.lineWidth = (p.id === myId) ? 3 : 1;
    ctx.strokeStyle = (p.id === myId) ? '#ffd166' : '#222';
    ctx.strokeRect(head.x * cellSize + 0.5, head.y * cellSize + 0.5, cellSize - 1, cellSize - 1);
  }
}

function colorWithAlpha(hex, a) {
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

function drawCell(x,y, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(x * cellSize + 1, y * cellSize + 1, cellSize - 2, cellSize - 2);
}

fitCanvas();

// keep lobby -> client lobby state updated
socket.on('lobby:state', ({ players }) => {
  renderLobbyPlayers(players || []);
  if (myPlayer) {
    const p = (players || []).find(x => x.id === myPlayer.id);
    if (p) myPlayer = p;
    else myPlayer = null;
  }
  updateControls();
});