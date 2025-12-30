import { io } from "socket.io-client";

const socket = io();

// DOM refs
const joinSection = document.getElementById('join');
const nameInput = document.getElementById('name');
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
  players.forEach(p => {
    const div = document.createElement('div');
    div.className = 'playerRow';
    const swatch = `<span class="swatch" style="background:${p.color}"></span>`;
    div.innerHTML = `<div>${swatch}<strong>${escapeHtml(p.name)}</strong>${p.isHost ? ' (host)' : ''}</div><div>${p.ready ? 'ready' : 'not ready'}</div>`;
    playersList.appendChild(div);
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
  const name = (nameInput.value || '').trim();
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