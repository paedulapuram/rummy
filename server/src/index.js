import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  dealCards, publicRoom, privateState, drawFromStock, drawFromDiscard,
  discardCard, validateDeclaration, scoreAfterWin
} from './rummyLogic.js';

const PORT = process.env.PORT || 4000;
const CLIENT_URL = process.env.CLIENT_URL || '*';
const rooms = new Map();

const app = express();
app.use(cors({ origin: CLIENT_URL === '*' ? true : CLIENT_URL, credentials: true }));
app.use(express.json());

app.get('/', (_, res) => res.json({ ok: true, app: 'Rummy Game Server' }));
app.get('/api/rooms/:roomId', (req, res) => {
  const room = rooms.get(req.params.roomId.toUpperCase());
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json(publicRoom(room));
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_URL === '*' ? true : CLIENT_URL, methods: ['GET','POST'], credentials: true } });

function makeRoomId() {
  let id;
  do id = Math.random().toString(36).slice(2, 8).toUpperCase(); while (rooms.has(id));
  return id;
}
function emitRoom(room) {
  io.to(room.id).emit('room:update', publicRoom(room));
  for (const p of room.players) io.to(p.socketId).emit('player:state', privateState(room, p.id));
}
function fail(socket, message) { socket.emit('game:error', message); }
function getPlayerRoom(socket) {
  for (const room of rooms.values()) {
    const p = room.players.find(x => x.socketId === socket.id);
    if (p) return { room, player: p };
  }
  return {};
}

io.on('connection', socket => {
  socket.on('room:create', ({ name, maxPlayers = 4 }) => {
    try {
      const cleanName = String(name || '').trim().slice(0, 18);
      if (!cleanName) throw new Error('Enter player name');
      const id = makeRoomId();
      const player = { id: socket.id, socketId: socket.id, name: cleanName, hand: [], connected: true };
      const room = { id, hostId: socket.id, maxPlayers: Number(maxPlayers) || 4, players: [player], status: 'waiting', stock: [], discardPile: [], turnIndex: 0, phase: 'draw', jokerRank: null, winner: null, scores: null, lastAction: `${cleanName} created room ${id}` };
      rooms.set(id, room);
      socket.join(id);
      socket.emit('room:joined', { roomId: id, playerId: socket.id });
      emitRoom(room);
    } catch (e) { fail(socket, e.message); }
  });

  socket.on('room:join', ({ roomId, name }) => {
    try {
      const id = String(roomId || '').trim().toUpperCase();
      const room = rooms.get(id);
      if (!room) throw new Error('Room not found');
      if (room.status !== 'waiting') throw new Error('Game already started');
      if (room.players.length >= room.maxPlayers) throw new Error('Room is full');
      const cleanName = String(name || '').trim().slice(0, 18);
      if (!cleanName) throw new Error('Enter player name');
      if (room.players.some(p => p.name.toLowerCase() === cleanName.toLowerCase())) throw new Error('Name already used in this room');
      room.players.push({ id: socket.id, socketId: socket.id, name: cleanName, hand: [], connected: true });
      room.lastAction = `${cleanName} joined room`;
      socket.join(id);
      socket.emit('room:joined', { roomId: id, playerId: socket.id });
      emitRoom(room);
    } catch (e) { fail(socket, e.message); }
  });

  socket.on('game:start', () => {
    try {
      const { room, player } = getPlayerRoom(socket);
      if (!room) throw new Error('Join a room first');
      if (room.hostId !== player.id) throw new Error('Only host can start');
      if (room.players.length < 2) throw new Error('At least 2 players required');
      const dealt = dealCards(room.players, 13);
      Object.assign(room, dealt, { status: 'playing', turnIndex: 0, phase: 'draw', winner: null, scores: null, lastAction: 'Game started. Draw a card to begin.' });
      emitRoom(room);
    } catch (e) { fail(socket, e.message); }
  });

  socket.on('game:drawStock', () => {
    try { const { room, player } = getPlayerRoom(socket); drawFromStock(room, player.id); emitRoom(room); } catch (e) { fail(socket, e.message); }
  });
  socket.on('game:drawDiscard', () => {
    try { const { room, player } = getPlayerRoom(socket); drawFromDiscard(room, player.id); emitRoom(room); } catch (e) { fail(socket, e.message); }
  });
  socket.on('game:discard', ({ cardId }) => {
    try { const { room, player } = getPlayerRoom(socket); discardCard(room, player.id, cardId); emitRoom(room); } catch (e) { fail(socket, e.message); }
  });
  socket.on('game:declare', ({ groups }) => {
    try {
      const { room, player } = getPlayerRoom(socket);
      if (!room || room.status !== 'playing') throw new Error('No game running');
      const actual = room.players.find(p => p.id === player.id);
      const result = validateDeclaration(actual.hand, groups || [], room.jokerRank);
      if (!result.valid) { socket.emit('declare:result', result); return; }
      room.winner = actual.name;
      room.status = 'finished';
      room.scores = scoreAfterWin(room, actual.id);
      room.lastAction = `${actual.name} declared valid Rummy and won!`;
      io.to(room.id).emit('declare:result', result);
      emitRoom(room);
    } catch (e) { fail(socket, e.message); }
  });
  socket.on('game:reset', () => {
    try {
      const { room, player } = getPlayerRoom(socket);
      if (room.hostId !== player.id) throw new Error('Only host can reset');
      room.players = room.players.map(p => ({ ...p, hand: [] }));
      Object.assign(room, { status: 'waiting', stock: [], discardPile: [], turnIndex: 0, phase: 'draw', jokerRank: null, winner: null, scores: null, lastAction: 'Room reset. Start a new game.' });
      emitRoom(room);
    } catch (e) { fail(socket, e.message); }
  });
  socket.on('disconnect', () => {
    const { room, player } = getPlayerRoom(socket);
    if (!room) return;
    player.connected = false;
    room.lastAction = `${player.name} disconnected`;
    emitRoom(room);
    setTimeout(() => {
      const r = rooms.get(room.id);
      if (!r) return;
      if (r.players.every(p => !p.connected)) rooms.delete(r.id);
    }, 15 * 60 * 1000);
  });
});

server.listen(PORT, () => console.log(`Rummy server running on ${PORT}`));
