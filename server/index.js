const path = require('path');
const fs = require('fs');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const MAX_PLAYERS = 4;
const GRID_W = 30;
const GRID_H = 20;
const TICK_RATE = 4; // ticks per second
const TICK_MS = Math.round(1000 / TICK_RATE);

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: true,
        methods: ["GET", "POST"]
    }
});

// Lobby state
const players = new Map(); // socketId -> { id, name, ready, isHost, color, alive, direction, nextDirection, snake }
const names = new Set();

const COLORS = ["#e63946", "#3096beff", "#26bb46ff", "#e4c829ff"]; // up to 4 different colors

let gameInterval = null;
let gameRunning = false; 
let gamePaused = false; // from menu btn
let gameStartedAt = null;
let foods = []; // array of {x,y}

// Utility
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]] } return a; }
function randInt(max) { return Math.floor(Math.random() * max); }
function pointEq(a, b) { return a.x === b.x && a.y === b.y; }
function inBounds(p) { return p.x >= 0 && p.x < GRID_W && p.y >= 0 && p.y < GRID_H; }
function spawnFood() {
    for (let attempt = 0; attempt < 1000; attempt++) {
        const x = randInt(GRID_W);
        const y = randInt(GRID_H);
        // avoid spawning on any alive snake segment
        let hit = false;
        for (const pl of players.values()) {
            if (!pl.snake) continue;
            if (pl.snake.some(seg => seg.x === x && seg.y === y)) { hit = true; break; }
        }
        if (!hit) {
            foods.push({ x, y });
            return;
        }
    }
}

// lobby broadcasting 
function broadcastLobby() {
    const list = Array.from(players.values()).map(p => ({
        id: p.id, name: p.name, ready: p.ready, isHost: p.isHost, color: p.color
    }));
    io.emit('lobby:state', { players: list });
}

// game helpers
function buildInitialSnakes() {
    const spawns = [
        { x: 3, y: 3, dir: 'right' },
        { x: GRID_W - 4, y: GRID_H - 4, dir: 'left' },
        { x: GRID_W - 4, y: 3, dir: 'left' },
        { x: 3, y: GRID_H - 4, dir: 'right' },
    ];
    const pls = Array.from(players.values());
    for (let i = 0; i < pls.length; i++) {
        const p = pls[i];
        p.alive = true;
        const spawn = spawns[i % spawns.length];
        const snake = [];
        const len = 3;
        for (let k = 0; k < len; k++) {
            const sx = spawn.x - (spawn.dir === 'right' ? k : spawn.dir === 'left' ? -k : 0);
            const sy = spawn.y - (spawn.dir === 'down' ? -k : spawn.dir === 'up' ? k : 0);
            snake.push({ x: sx, y: sy });
        }
        p.snake = snake;
        p.direction = spawn.dir;
        p.nextDirection = spawn.dir;
        if (!p.color) {
            p.color = COLORS[i % COLORS.length];
        }
    }
}

function allPlayers() { return Array.from(players.values()); }

function startGame() {
    if (gameRunning) return;
    gamePaused = false;
    if (players.size === 0) return;
    
    foods = [];
    spawnFood();
    spawnFood();

    buildInitialSnakes();

    gameRunning = true;
    gameStartedAt = Date.now();

    io.emit('game:started', { startedAt: gameStartedAt, grid: { w: GRID_W, h: GRID_H }, tickMs: TICK_MS });

    gameInterval = setInterval(gameTick, TICK_MS);
    console.log('Game started', new Date(gameStartedAt).toISOString());
}

function endGame(reason) {
    if (!gameRunning) return;
    clearInterval(gameInterval);
    gameInterval = null;
    gameRunning = false;

    const alive = allPlayers().filter(p => p.alive);
    let winner = null;
    if (alive.length === 1) {
        winner = alive[0];
    } else if (alive.length > 1) {
        alive.sort((a, b) => (b.snake ? b.snake.length : 0) - (a.snake ? a.snake.length : 0));
        winner = alive[0];
    } else {
        const all = allPlayers().slice().sort((a, b) => (b.snake ? b.snake.length : 0) - (a.snake ? a.snake.length : 0));
        winner = all[0] || null;
    }

    const payload = {
        reason: reason || 'ended',
        winner: winner ? { id: winner.id, name: winner.name, color: winner.color } : null,
        final: Array.from(players.values()).map(p => ({ id: p.id, name: p.name, alive: p.alive, length: p.snake ? p.snake.length : 0 }))
    };

    io.emit('game:ended', payload);
    console.log('Game ended', payload);

    // reset ready and clear snake/direction for lobby state. keep colors/names
    for (const p of players.values()) {
        p.ready = false;
        p.alive = false;
        p.snake = null;
        p.direction = null;
        p.nextDirection = null;
    }

    broadcastLobby();
}

function gameTick() {
    // if game is paused, do not update the game
    if (gamePaused) return;

    const now = Date.now();
    // apply direction updates with 180-degree check
    for (const p of players.values()) {
        if (!p.alive) continue;
        const nd = p.nextDirection;
        const dir = p.direction;
        if (!nd) continue;
        if ((dir === 'up' && nd === 'down') || (dir === 'down' && nd === 'up') ||
            (dir === 'left' && nd === 'right') || (dir === 'right' && nd === 'left')) {
            // ignore reverse
        } else {
            p.direction = nd;
        }
    }

    // compute next heads
    const nextHeads = new Map();
    for (const p of players.values()) {
        if (!p.alive || !p.snake || p.snake.length === 0) continue;
        const head = p.snake[0];
        const dir = p.direction;
        let nx = head.x, ny = head.y;
        if (dir === 'up') ny -= 1;
        else if (dir === 'down') ny += 1;
        else if (dir === 'left') nx -= 1;
        else if (dir === 'right') nx += 1;
        nextHeads.set(p.id, { x: nx, y: ny });
    }

    // collect current alive segments (only from alive players)
    const currentSegments = [];
    for (const p of players.values()) {
        if (!p.alive || !p.snake) continue;
        for (let i = 0; i < p.snake.length; i++) {
            currentSegments.push({ id: p.id, seg: p.snake[i], index: i });
        }
    }

    const deadThisTick = new Set();

    // move snakes
    for (const p of players.values()) {
        if (!p.alive || !p.snake || p.snake.length === 0) continue;
        const next = nextHeads.get(p.id);
        if (!next) continue;

        if (!inBounds(next)) {
            p.alive = false;
            // remove their snake immediately so others cant collide with corpse
            p.snake = null;
            deadThisTick.add(p.id);
            continue;
        }

        // check collision with current alive segments (other players only)
        let collided = false;
        for (const cs of currentSegments) {
            if (cs.id === p.id) {
                // allow stepping into own tail only if not growing. treat own tail as collidable if index !== last
                if (cs.index === (players.get(cs.id).snake.length - 1)) {
                    // dont treat this as collision
                } else {
                    if (cs.seg.x === next.x && cs.seg.y === next.y) { collided = true; break; }
                }
            } else {
                // other players segment: collision kills
                if (cs.seg.x === next.x && cs.seg.y === next.y) { collided = true; break; }
            }
        }
        if (collided) {
            p.alive = false;
            p.snake = null; // remove corpse immediately
            deadThisTick.add(p.id);
            continue;
        }

        // move
        p.snake.unshift(next);

        // check food
        let ate = false;
        for (let i = 0; i < foods.length; i++) {
            if (foods[i].x === next.x && foods[i].y === next.y) {
                ate = true;
                foods.splice(i, 1);
                spawnFood();
                break;
            }
        }
        if (!ate) {
            p.snake.pop();
        }
    }

    // head-on-head collisions: if two players moved into same cell, both die (remove snake)
    const headMap = new Map();
    for (const [id, head] of nextHeads.entries()) {
        const p = players.get(id);
        if (!p || !p.alive) continue;
        const key = `${head.x},${head.y}`;
        if (!headMap.has(key)) headMap.set(key, []);
        headMap.get(key).push(id);
    }
    for (const [key, arr] of headMap.entries()) {
        if (arr.length > 1) {
            for (const id of arr) {
                const p = players.get(id);
                if (p && p.alive) {
                    p.alive = false;
                    p.snake = null; // remove corpse
                    deadThisTick.add(id);
                }
            }
        }
    }

    // broadcast minimal state: include elapsedMs (timer)
    const elapsedMs = gameStartedAt ? (now - gameStartedAt) : 0;
    const sendPlayers = Array.from(players.values()).map(p => ({
        id: p.id,
        name: p.name,
        color: p.color,
        alive: !!p.alive,
        snake: p.snake ? p.snake.slice(0, 200) : []
    }));

    io.emit('game:state', { players: sendPlayers, foods: foods.slice(), elapsedMs });

    // end condition: only one or zero alive
    const aliveCount = Array.from(players.values()).filter(p => p.alive).length;
    if (aliveCount <= 1) {
        endGame(aliveCount === 1 ? 'one-left' : 'nobody-left');
        return;
    }
}

// socket handlers
io.on('connection', (socket) => {
    console.log('socket connected', socket.id);

    socket.on('lobby:tryJoin', ({ name }) => {
        if (gameRunning) {
            socket.emit('lobby:joinResult', { ok: false, reason: 'game-running' });
            return;
        }
        if (!name || typeof name !== 'string') {
            socket.emit('lobby:joinResult', { ok: false, reason: 'invalid-name' });
            return;
        }
        const trimmed = name.trim().slice(0, 32);
        if (names.has(trimmed)) {
            socket.emit('lobby:joinResult', { ok: false, reason: 'name-taken' });
            return;
        }
        if (players.size >= MAX_PLAYERS) {
            socket.emit('lobby:joinResult', { ok: false, reason: 'lobby-full' });
            return;
        }

        const isHost = players.size === 0;
        const usedColors = new Set(Array.from(players.values()).map(p => p.color));
        const available = COLORS.filter(c => !usedColors.has(c));
        const color = available.length ? available[0] : COLORS[players.size % COLORS.length];

        const player = {
            id: socket.id,
            name: trimmed,
            ready: false,
            isHost,
            color,
            alive: false,
            snake: null,
            direction: null,
            nextDirection: null
        };
        players.set(socket.id, player);
        names.add(trimmed);

        socket.emit('lobby:joinResult', {
            ok: true,
            player: { id: player.id, name: player.name, ready: player.ready, isHost: player.isHost, color: player.color },
            players: Array.from(players.values()).map(p => ({ id: p.id, name: p.name, ready: p.ready, isHost: p.isHost, color: p.color }))
        });
        broadcastLobby();
        console.log(`Player joined: ${trimmed} (host=${isHost})`);
    });

    socket.on('lobby:setReady', ({ ready }) => {
        const p = players.get(socket.id);
        if (!p) return;
        p.ready = !!ready;
        players.set(socket.id, p);
        broadcastLobby();
    });

    socket.on('player:direction', ({ dir }) => {
        const p = players.get(socket.id);
        if (!p || !gameRunning || !p.alive) return;
        if (!['up', 'down', 'left', 'right'].includes(dir)) return;
        p.nextDirection = dir;
    });

    socket.on('host:startGame', () => {
        const p = players.get(socket.id);
        if (!p || !p.isHost) {
            socket.emit('host:startRejected', { reason: 'not host' });
            return;
        }
        if (players.size === 1) {
            socket.emit('host:startRejected', { reason: 'not enough players' });
            return;
        }
        const notReady = Array.from(players.values()).filter(x => !x.ready);
        if (notReady.length) {
            socket.emit('host:startRejected', { reason: 'players not ready', notReady: notReady.map(p => p.name) });
            return;
        }
        startGame();
    });
    
    // pause game
    socket.on('player:pause', () => {
        const p = players.get(socket.id);
        if (!p || !gameRunning) {
            return;
        } else {
            gamePaused = true;
            io.emit('game:paused', { playerName: p.name });
            console.log(`Game paused by ${p.name}`);
        }
    });

    // quit game
    socket.on('player:quit', () => {
        const p = players.get(socket.id);
        if (!p || !gameRunning) {
            return;
        } else {
            io.emit('game:playerQuit', { playerName: p.name });
            p.alive = false; // player is dead
            p.snake = null;
            // update other players
            broadcastGameStateImmediate();
            socket.disconnect();
            console.log(`Game quit by ${p.name}`);
        }
    });

    // resume game
    socket.on('player:resume', () => {
        const p = players.get(socket.id);
        if (!p || !gameRunning || !gamePaused) {
            return;
        } else {
            gamePaused = false;
            io.emit('game:resumed', { playerName: p.name });
            console.log(`Game resumed by ${p.name}`);
        }
    });

    socket.on('disconnect', () => {
        const p = players.get(socket.id);
        if (p) {
            console.log('player disconnected', p.name);
            players.delete(socket.id);
            names.delete(p.name);
            if (p.isHost && players.size > 0) {
                const next = players.values().next().value;
                if (next) {
                    next.isHost = true;
                    players.set(next.id, next);
                    console.log('new host assigned:', next.name);
                }
            }
            if (gameRunning) {
                // treat as died: remove their snake so others cant collide with it
                p.alive = false;
                p.snake = null;
                broadcastGameStateImmediate();
            } else {
                broadcastLobby();
            }
        } else {
            console.log('socket disconnected (not in players):', socket.id);
        }
    });
});

// utility to broadcast immediate game state (used when someone disconnects)
function broadcastGameStateImmediate() {
    const now = Date.now();
    const elapsedMs = gameStartedAt ? (now - gameStartedAt) : 0;
    const sendPlayers = Array.from(players.values()).map(p => ({
        id: p.id,
        name: p.name,
        color: p.color,
        alive: !!p.alive,
        snake: p.snake ? p.snake.slice(0, 200) : []
    }));
    io.emit('game:state', { players: sendPlayers, foods: foods.slice(), elapsedMs });
}

// serve built client if available
const clientDist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/.*/, (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
} else {
    app.get('/', (req, res) => {
        res.send(
            "Frontend not built. For development run the Vite dev server in /client (npm run dev), " +
            "or build the frontend (cd client && npm run build) to let Express serve it."
        );
    });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (accessible from network)`);
});