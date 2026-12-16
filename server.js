const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.get('/', (req, res) => {
  res.send('Night Shift Multiplayer Server is running');
});

const rooms = {};

function getPublicRooms() {
  return Object.values(rooms).map(r => ({
    roomId: r.roomId,
    mapId: r.mapId,
    count: Object.keys(r.players).length
  }));
}

io.on('connection', socket => {
  socket.on('getRooms', () => {
    socket.emit('roomsList', getPublicRooms());
  });

  socket.on('createRoom', ({ roomId, mapId, nick }) => {
    if (!roomId) return;
    rooms[roomId] = {
      roomId,
      mapId: mapId || 'aurora_night',
      players: {},
      started: false
    };
    joinRoomInternal(socket, roomId, nick || 'Игрок');
    io.emit('roomsList', getPublicRooms());
  });

  socket.on('joinRoom', ({ roomId, nick }) => {
    if (!rooms[roomId]) return;
    joinRoomInternal(socket, roomId, nick || 'Игрок');
    io.emit('roomsList', getPublicRooms());
  });

  // Синхронный старт смены: хост выбирает карту — оба получают startGame
  socket.on('startGame', ({ roomId, mapId }) => {
    const room = rooms[roomId];
    if (!room || !room.players[socket.id]) return;
    room.mapId = mapId || room.mapId || 'aurora_night';
    room.started = true;
    // Рассылка всем в комнате, включая хоста
    io.to(roomId).emit('startGame', {
      roomId,
      mapId: room.mapId,
      players: Object.values(room.players)
    });
  });

  socket.on('move', ({ roomId, x, z, yaw, fl, slot }) => {
    const room = rooms[roomId];
    if (!room || !room.players[socket.id]) return;
    const p = room.players[socket.id];
    p.x = x;
    p.z = z;
    p.yaw = yaw;
    if (fl !== undefined) p.fl = fl;
    if (slot !== undefined) p.slot = slot;
    socket.to(roomId).emit('playerMoved', {
      id: socket.id,
      x, z, yaw,
      fl: p.fl || 0,
      slot: p.slot || 0,
      nick: p.nick
    });
  });

  // Простая синхронизация действий (двери, генератор и т.п.) — опционально
  socket.on('worldEvent', ({ roomId, type, data }) => {
    const room = rooms[roomId];
    if (!room || !room.players[socket.id]) return;
    socket.to(roomId).emit('worldEvent', { type, data, from: socket.id });
  });

  socket.on('disconnect', () => {
    for (const roomId of Object.keys(rooms)) {
      const room = rooms[roomId];
      if (room.players[socket.id]) {
        delete room.players[socket.id];
        socket.to(roomId).emit('playerLeft', socket.id);
        if (Object.keys(room.players).length === 0) {
          delete rooms[roomId];
        }
      }
    }
    io.emit('roomsList', getPublicRooms());
  });
});

function joinRoomInternal(socket, roomId, nick) {
  const room = rooms[roomId];
  socket.join(roomId);
  // Разные точки спавна: первый у кассы, второй чуть сбоку
  const n = Object.keys(room.players).length;
  const spawn = n === 0
    ? { x: 12.5, z: 9.5, yaw: 0 }
    : { x: 11.2, z: 8.8, yaw: 0.3 };

  room.players[socket.id] = {
    id: socket.id,
    nick,
    x: spawn.x,
    z: spawn.z,
    yaw: spawn.yaw,
    fl: 0,
    slot: 0
  };

  socket.emit('joinedRoom', {
    roomId: room.roomId,
    mapId: room.mapId,
    players: Object.values(room.players),
    you: room.players[socket.id]
  });

  socket.to(roomId).emit('playerJoined', room.players[socket.id]);
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server listening on port', PORT);
});
