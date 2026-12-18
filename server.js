const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

// rooms[roomCode] = { players: { socketId: {x,y,name,color,level,skin} } }
const rooms = {};

const COLORS = ["#ff5b5b", "#5bb0ff", "#5bff8a", "#ffe45b", "#d45bff", "#ff9c4d", "#4dffea", "#ff4dc4"];

function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

io.on("connection", (socket) => {
  let currentRoom = null;

  socket.on("createRoom", (name, cb) => {
    let code;
    do { code = randomCode(); } while (rooms[code]);
    rooms[code] = { players: {} };
    cb({ code });
  });

  socket.on("joinRoom", ({ code, name }, cb) => {
    code = (code || "").toUpperCase().trim();
    if (!rooms[code]) {
      return cb({ error: "Room introuvable." });
    }
    currentRoom = code;
    socket.join(code);
    const colorIdx = Object.keys(rooms[code].players).length % COLORS.length;
    rooms[code].players[socket.id] = {
      id: socket.id,
      name: (name || "Joueur").slice(0, 14),
      x: 60, y: 300, level: 0, color: COLORS[colorIdx], finished: false
    };
    cb({ ok: true, players: rooms[code].players, you: socket.id });
    socket.to(code).emit("playerJoined", rooms[code].players[socket.id]);
  });

  socket.on("state", (data) => {
    if (!currentRoom || !rooms[currentRoom] || !rooms[currentRoom].players[socket.id]) return;
    const p = rooms[currentRoom].players[socket.id];
    p.x = data.x; p.y = data.y; p.level = data.level; p.finished = data.finished;
    p.anim = data.anim;
    socket.to(currentRoom).emit("playerState", { id: socket.id, x: p.x, y: p.y, level: p.level, finished: p.finished, anim: p.anim });
  });

  socket.on("chat", (msg) => {
    if (!currentRoom) return;
    const p = rooms[currentRoom] && rooms[currentRoom].players[socket.id];
    io.to(currentRoom).emit("chat", { name: p ? p.name : "???", msg: String(msg).slice(0, 140) });
  });

  socket.on("disconnect", () => {
    if (currentRoom && rooms[currentRoom]) {
      delete rooms[currentRoom].players[socket.id];
      socket.to(currentRoom).emit("playerLeft", socket.id);
      if (Object.keys(rooms[currentRoom].players).length === 0) {
        delete rooms[currentRoom];
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Serveur lance sur http://localhost:${PORT}`));
