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
      players: {}
    };
    joinRoomInternal(socket, roomId, nick || 'Игрок');
    io.emit('roomsList', getPublicRooms());
  });

  socket.on('joinRoom', ({ roomId, nick }) => {
    if (!rooms[roomId]) return;
    joinRoomInternal(socket, roomId, nick || 'Игрок');
    io.emit('roomsList', getPublicRooms());
  });

  socket.on('move', ({ roomId, x, z, yaw }) => {
    const room = rooms[roomId];
    if (!room || !room.players[socket.id]) return;
    room.players[socket.id].x = x;
    room.players[socket.id].z = z;
    room.players[socket.id].yaw = yaw;
    socket.to(roomId).emit('playerMoved', { id: socket.id, x, z, yaw });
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
  room.players[socket.id] = {
    id: socket.id,
    nick,
    x: 0,
    z: 4,
    yaw: 0
  };

  socket.emit('joinedRoom', {
    roomId: room.roomId,
    mapId: room.mapId,
    players: Object.values(room.players)
  });

  socket.to(roomId).emit('playerJoined', room.players[socket.id]);
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Server listening on port', PORT);
});
    
