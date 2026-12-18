/* ===================== Parkour Rush — client ===================== */

// ---------- DOM ----------
const menu = document.getElementById("menu");
const gameWrap = document.getElementById("gameWrap");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const nameInput = document.getElementById("nameInput");
const codeInput = document.getElementById("codeInput");
const joinBtn = document.getElementById("joinBtn");
const createBtn = document.getElementById("createBtn");
const soloBtn = document.getElementById("soloBtn");
const menuError = document.getElementById("menuError");
const levelBadge = document.getElementById("levelBadge");
const roomBadge = document.getElementById("roomBadge");
const playersDiv = document.getElementById("players");
const chatLog = document.getElementById("chatLog");
const chatInput = document.getElementById("chatInput");
const toastEl = document.getElementById("toast");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

function toast(text, ms = 1400) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove("show"), ms);
}

// ---------- Networking ----------
let socket = null;
let roomCode = null;
let myId = null;
let myName = "Joueur";
let remotePlayers = {}; // id -> {x,y,color,name,level,finished,anim}

function connectSocket() {
  socket = io();
  socket.on("playerJoined", (p) => { remotePlayers[p.id] = p; renderPlayerList(); toast(`${p.name} a rejoint !`); });
  socket.on("playerLeft", (id) => { if (remotePlayers[id]) toast(`${remotePlayers[id].name} est parti.`); delete remotePlayers[id]; renderPlayerList(); });
  socket.on("playerState", (s) => {
    if (!remotePlayers[s.id]) return;
    Object.assign(remotePlayers[s.id], s);
  });
  socket.on("chat", ({ name, msg }) => {
    const d = document.createElement("div");
    d.textContent = `${name}: ${msg}`;
    chatLog.appendChild(d);
    chatLog.scrollTop = chatLog.scrollHeight;
    while (chatLog.children.length > 40) chatLog.removeChild(chatLog.firstChild);
  });
}

function renderPlayerList() {
  playersDiv.innerHTML = "";
  const me = document.createElement("div");
  me.className = "ptag";
  me.innerHTML = `<span class="dot" style="background:#fff"></span> ${myName} (toi) · Niv ${player.levelIndex + 1}`;
  playersDiv.appendChild(me);
  Object.values(remotePlayers).forEach(p => {
    const el = document.createElement("div");
    el.className = "ptag";
    el.innerHTML = `<span class="dot" style="background:${p.color}"></span> ${p.name} · Niv ${(p.level ?? 0) + 1}${p.finished ? " 🏁" : ""}`;
    playersDiv.appendChild(el);
  });
}
setInterval(renderPlayerList, 1000);

// ---------- Menu actions ----------
createBtn.onclick = () => {
  myName = nameInput.value.trim() || "Joueur";
  if (!socket) connectSocket();
  socket.emit("createRoom", myName, ({ code }) => {
    codeInput.value = code;
    doJoin(code);
  });
};
joinBtn.onclick = () => {
  const code = codeInput.value.trim().toUpperCase();
  if (!code) { menuError.textContent = "Entre un code de room."; return; }
  if (!socket) connectSocket();
  doJoin(code);
};
soloBtn.onclick = () => {
  myName = nameInput.value.trim() || "Joueur";
  startGame();
};

function doJoin(code) {
  myName = nameInput.value.trim() || "Joueur";
  socket.emit("joinRoom", { code, name: myName }, (res) => {
    if (res.error) { menuError.textContent = res.error; return; }
    roomCode = code;
    myId = res.you;
    remotePlayers = {};
    Object.values(res.players).forEach(p => { if (p.id !== myId) remotePlayers[p.id] = p; });
    startGame();
  });
}

chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    if (chatInput.value.trim() && socket && roomCode) {
      socket.emit("chat", chatInput.value.trim());
    }
    chatInput.value = "";
    chatInput.blur();
    chatInput.style.display = "none";
  } else if (e.key === "Escape") {
    chatInput.value = ""; chatInput.style.display = "none"; chatInput.blur();
  }
});

// ---------- Levels ----------
// Coordinates in world pixels. Ground plane at y=560 by default.
const GROUND_Y = 560;

const LEVELS = [
  {
    name: "Premiers pas",
    mechanicLabel: "Cours et saute",
    doubleJump: false, dash: false,
    width: 3000, height: 650,
    start: { x: 60, y: 460 },
    checkpoints: [700, 1500, 2200],
    platforms: [
      { x: 0, y: GROUND_Y, w: 500, h: 90, t: "solid" },
      { x: 600, y: GROUND_Y, w: 220, h: 90, t: "solid" },
      { x: 900, y: 470, w: 140, h: 24, t: "solid" },
      { x: 1120, y: 400, w: 120, h: 24, t: "solid" },
      { x: 1320, y: GROUND_Y, w: 300, h: 90, t: "solid" },
      { x: 1720, y: 480, w: 100, h: 24, t: "solid" },
      { x: 1900, y: 420, w: 100, h: 24, t: "solid" },
      { x: 2080, y: 360, w: 100, h: 24, t: "solid" },
      { x: 2260, y: GROUND_Y, w: 740, h: 90, t: "solid" },
    ],
    spikes: [
      { x: 500, y: GROUND_Y - 20, w: 100, h: 20 },
      { x: 820, y: GROUND_Y - 20, w: 80, h: 20 },
      { x: 1620, y: GROUND_Y - 20, w: 100, h: 20 },
    ],
    bounces: [],
    movers: [],
    flipZones: [],
    goal: { x: 2850, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Double saut",
    mechanicLabel: "Double saut débloqué (ESPACE deux fois)",
    doubleJump: true, dash: false,
    width: 3200, height: 650,
    start: { x: 60, y: 460 },
    checkpoints: [900, 1800, 2500],
    platforms: [
      { x: 0, y: GROUND_Y, w: 300, h: 90, t: "solid" },
      { x: 420, y: 480, w: 90, h: 20, t: "solid" },
      { x: 600, y: 390, w: 90, h: 20, t: "solid" },
      { x: 800, y: 300, w: 90, h: 20, t: "solid" },
      { x: 1000, y: 420, w: 90, h: 20, t: "solid" },
      { x: 1250, y: GROUND_Y, w: 250, h: 90, t: "solid" },
      { x: 1620, y: 470, w: 80, h: 20, t: "solid" },
      { x: 1820, y: 380, w: 80, h: 20, t: "solid" },
      { x: 2020, y: 290, w: 80, h: 20, t: "solid" },
      { x: 2220, y: 380, w: 80, h: 20, t: "solid" },
      { x: 2420, y: 470, w: 80, h: 20, t: "solid" },
      { x: 2650, y: GROUND_Y, w: 550, h: 90, t: "solid" },
    ],
    spikes: [
      { x: 300, y: GROUND_Y - 20, w: 1150 - 300, h: 20 },
      { x: 1500, y: GROUND_Y - 20, w: 120, h: 20 },
      { x: 2080, y: 560, w: 2650 - 2080, h: 20 },
    ],
    bounces: [],
    movers: [],
    flipZones: [],
    goal: { x: 3120, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Dash",
    mechanicLabel: "Dash débloqué (MAJ / SHIFT pour foncer)",
    doubleJump: true, dash: true,
    width: 3300, height: 650,
    start: { x: 60, y: 460 },
    checkpoints: [1000, 2000, 2700],
    platforms: [
      { x: 0, y: GROUND_Y, w: 420, h: 90, t: "solid" },
      { x: 900, y: GROUND_Y, w: 400, h: 90, t: "solid" },
      { x: 1500, y: GROUND_Y, w: 60, h: 90, t: "solid" },
      { x: 1750, y: GROUND_Y, w: 60, h: 90, t: "solid" },
      { x: 2000, y: GROUND_Y, w: 500, h: 90, t: "solid" },
      { x: 2650, y: 430, w: 120, h: 24, t: "solid" },
      { x: 2950, y: GROUND_Y, w: 350, h: 90, t: "solid" },
    ],
    // big gaps (no ground) force a dash-jump between 420-900 and 1560-1750 and 1810-2000
    spikes: [
      { x: 1560, y: GROUND_Y - 20, w: 1750 - 1560, h: 20 },
      { x: 1810, y: GROUND_Y - 20, w: 2000 - 1810, h: 20 },
    ],
    bounces: [],
    movers: [],
    flipZones: [],
    crumble: [
      { x: 2500, y: GROUND_Y, w: 150, h: 90 }, // breakable wall-ish platform demo (acts solid, decorative cue to dash through gap above)
    ],
    goal: { x: 3220, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Plateformes & rebonds",
    mechanicLabel: "Plateformes mobiles et pads de rebond",
    doubleJump: true, dash: true,
    width: 3400, height: 700,
    start: { x: 60, y: 460 },
    checkpoints: [1100, 2100, 2900],
    platforms: [
      { x: 0, y: GROUND_Y, w: 350, h: 90, t: "solid" },
      { x: 1250, y: GROUND_Y, w: 300, h: 90, t: "solid" },
      { x: 2000, y: GROUND_Y, w: 300, h: 90, t: "solid" },
      { x: 2750, y: GROUND_Y, w: 650, h: 90, t: "solid" },
    ],
    spikes: [
      { x: 350, y: GROUND_Y - 20, w: 900, h: 20 },
      { x: 1550, y: GROUND_Y - 20, w: 450, h: 20 },
      { x: 2300, y: GROUND_Y - 20, w: 450, h: 20 },
    ],
    bounces: [
      { x: 500, y: GROUND_Y - 24, w: 70, h: 24 },
    ],
    movers: [
      { x: 700, y: 430, w: 110, h: 22, ax: 700, ay: 430, bx: 1000, by: 430, speed: 0.0012, t: 0 },
      { x: 1700, y: 480, w: 100, h: 22, ax: 1700, ay: 480, bx: 1700, by: 300, speed: 0.0016, t: 0 },
      { x: 2450, y: 440, w: 110, h: 22, ax: 2450, ay: 440, bx: 2700, by: 440, speed: 0.0014, t: 0 },
    ],
    flipZones: [],
    goal: { x: 3320, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Gravité inversée",
    mechanicLabel: "Zones violettes = gravité inversée",
    doubleJump: true, dash: true,
    width: 3400, height: 760,
    start: { x: 60, y: 460 },
    checkpoints: [1200, 2200, 3000],
    platforms: [
      { x: 0, y: GROUND_Y, w: 400, h: 90, t: "solid" },
      { x: 700, y: GROUND_Y, w: 300, h: 90, t: "solid" },
      // ceiling platforms for flip zone 1
      { x: 1150, y: 90, w: 500, h: 30, t: "ceil" },
      { x: 1750, y: GROUND_Y, w: 350, h: 90, t: "solid" },
      { x: 2250, y: 90, w: 400, h: 30, t: "ceil" },
      { x: 2750, y: GROUND_Y, w: 650, h: 90, t: "solid" },
    ],
    spikes: [
      { x: 400, y: GROUND_Y - 20, w: 300, h: 20 },
      { x: 2100, y: GROUND_Y - 20, w: 150, h: 20 },
    ],
    bounces: [],
    movers: [
      { x: 1950, y: 300, w: 90, h: 20, ax: 1950, ay: 150, bx: 1950, by: 480, speed: 0.001, t: 0 },
    ],
    flipZones: [
      { x: 1000, y: 0, w: 900, h: 760 },
      { x: 2150, y: 0, w: 700, h: 760 },
    ],
    goal: { x: 3320, y: GROUND_Y - 70, w: 60, h: 70 },
  },
];

// ---------- Player ----------
const keys = {};
window.addEventListener("keydown", (e) => {
  if (document.activeElement === chatInput) return;
  if (e.key === "Enter") { chatInput.style.display = "block"; chatInput.focus(); return; }
  keys[e.code] = true;
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });

// mobile buttons
function bindHold(id, code) {
  const el = document.getElementById(id);
  const set = (v) => (e) => { e.preventDefault(); keys[code] = v; };
  el.addEventListener("touchstart", set(true));
  el.addEventListener("touchend", set(false));
  el.addEventListener("mousedown", set(true));
  el.addEventListener("mouseup", set(false));
}
bindHold("btnLeft", "ArrowLeft");
bindHold("btnRight", "ArrowRight");
bindHold("btnJump", "Space");
bindHold("btnDash", "ShiftLeft");

const player = {
  x: 60, y: 460, w: 28, h: 40, vx: 0, vy: 0,
  onGround: false, facing: 1,
  jumpsLeft: 1, canDoubleJump: false,
  dashCooldown: 0, dashTime: 0, dashDir: 1,
  levelIndex: 0, spawn: { x: 60, y: 460 }, gravityFlipped: false,
  finished: false,
};

let cameraX = 0;
let running = false;
let lastTime = 0;

function currentLevel() { return LEVELS[player.levelIndex]; }

function resetToSpawn() {
  player.x = player.spawn.x;
  player.y = player.spawn.y;
  player.vx = 0; player.vy = 0;
  player.gravityFlipped = false;
}

function loadLevel(i) {
  player.levelIndex = i;
  const lvl = LEVELS[i];
  player.spawn = { x: lvl.start.x, y: lvl.start.y };
  resetToSpawn();
  player.finished = false;
  levelBadge.textContent = `Niveau ${i + 1} / ${LEVELS.length} — ${lvl.name}`;
  toast(`${lvl.name}\n${lvl.mechanicLabel}`.split("\n")[0]);
  setTimeout(() => toast(lvl.mechanicLabel, 2200), 350);
}

function startGame() {
  menu.style.display = "none";
  gameWrap.style.display = "block";
  roomBadge.textContent = roomCode ? `ROOM ${roomCode}` : "SOLO";
  loadLevel(0);
  running = true;
  requestAnimationFrame(loop);
}

// ---------- Physics ----------
const GRAVITY = 1700; // px/s^2
const MOVE_SPEED = 320;
const JUMP_VEL = 620;
const DASH_SPEED = 900;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 0.6;

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function inFlipZone(lvl, px, py) {
  for (const z of (lvl.flipZones || [])) {
    if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) return true;
  }
  return false;
}

function updateMovers(lvl, dt) {
  for (const m of (lvl.movers || [])) {
    m.t += dt * 1000 * m.speed;
    const s = (Math.sin(m.t * Math.PI * 2) + 1) / 2; // 0..1
    const prevX = m.x, prevY = m.y;
    m.x = m.ax + (m.bx - m.ax) * s;
    m.y = m.ay + (m.by - m.ay) * s;
    m.dx = m.x - prevX;
    m.dy = m.y - prevY;
  }
}

function update(dt) {
  const lvl = currentLevel();
  if (player.finished) {
    player.vx *= 0.9;
  } else {
    // horizontal input
    let move = 0;
    if (keys["ArrowLeft"] || keys["KeyA"]) move -= 1;
    if (keys["ArrowRight"] || keys["KeyD"]) move += 1;
    if (move !== 0) player.facing = move;

    const dashing = player.dashTime > 0;
    if (!dashing) {
      player.vx += (move * MOVE_SPEED - player.vx) * Math.min(1, dt * 10);
    }

    // jump
    const jumpPressed = keys["Space"] || keys["ArrowUp"] || keys["KeyW"];
    if (jumpPressed && !player._jumpHeld) {
      if (player.jumpsLeft > 0) {
        player.vy = player.gravityFlipped ? JUMP_VEL : -JUMP_VEL;
        player.jumpsLeft -= 1;
      }
    }
    player._jumpHeld = jumpPressed;

    // dash
    const dashPressed = keys["ShiftLeft"] || keys["ShiftRight"];
    if (lvl.dash && dashPressed && player.dashCooldown <= 0 && !dashing) {
      player.dashTime = DASH_DURATION;
      player.dashCooldown = DASH_COOLDOWN;
      player.dashDir = player.facing;
      player.vy = 0;
    }
    if (player.dashCooldown > 0) player.dashCooldown -= dt;

    if (dashing) {
      player.vx = player.dashDir * DASH_SPEED;
      player.dashTime -= dt;
    } else {
      // gravity
      const flipped = inFlipZone(lvl, player.x + player.w / 2, player.y + player.h / 2);
      player.gravityFlipped = flipped;
      const g = flipped ? -GRAVITY : GRAVITY;
      player.vy += g * dt;
    }
  }

  updateMovers(lvl, dt);

  // integrate X
  player.x += player.vx * dt;
  resolveCollisions(lvl, "x");
  // integrate Y
  player.y += player.vy * dt;
  resolveCollisions(lvl, "y");

  // bounds / fall death
  if (player.y > lvl.height + 200 || player.y < -400) {
    respawnAtCheckpoint(lvl);
  }

  // spikes
  const pbox = { x: player.x + 4, y: player.y + 4, w: player.w - 8, h: player.h - 8 };
  for (const s of (lvl.spikes || [])) {
    if (rectsOverlap(pbox, s)) { respawnAtCheckpoint(lvl); break; }
  }

  // bounce pads
  for (const b of (lvl.bounces || [])) {
    if (rectsOverlap(pbox, b) && player.vy > 0) {
      player.vy = -JUMP_VEL * 1.6;
      player.jumpsLeft = lvl.doubleJump ? 1 : 0;
      toast("💥 Boost !", 500);
    }
  }

  // checkpoints update spawn
  for (const cx of (lvl.checkpoints || [])) {
    if (player.x > cx && player.spawn.x < cx) {
      player.spawn = { x: cx, y: 300 };
    }
  }

  // goal
  if (!player.finished && rectsOverlap(pbox, lvl.goal)) {
    player.finished = true;
    toast("🏁 Niveau terminé !", 1200);
    setTimeout(() => {
      if (player.levelIndex < LEVELS.length - 1) {
        loadLevel(player.levelIndex + 1);
      } else {
        toast("🎉 Tous les niveaux terminés !", 3000);
      }
    }, 900);
  }

  // clamp world
  if (player.x < 0) player.x = 0;
  if (player.x + player.w > lvl.width) player.x = lvl.width - player.w;

  // camera
  const targetCamX = Math.max(0, Math.min(player.x - canvas.width / 2, lvl.width - canvas.width));
  cameraX += (targetCamX - cameraX) * Math.min(1, dt * 6);

  // network send (throttled)
  netSendTimer -= dt;
  if (netSendTimer <= 0 && socket && roomCode) {
    netSendTimer = 1 / 15;
    socket.emit("state", { x: player.x, y: player.y, level: player.levelIndex, finished: player.finished, anim: player.vx !== 0 ? "run" : "idle" });
  }
}

let netSendTimer = 0;

function respawnAtCheckpoint(lvl) {
  player.x = player.spawn.x;
  player.y = player.spawn.y;
  player.vx = 0; player.vy = 0;
  player.dashTime = 0;
  toast("💀 Oups !", 500);
}

function resolveCollisions(lvl, axis) {
  const platforms = [
    ...lvl.platforms,
    ...(lvl.crumble || []),
    ...(lvl.movers || []).map(m => ({ x: m.x, y: m.y, w: m.w, h: m.h, t: "mover", ref: m })),
  ];
  player.onGround = false;
  const flipped = player.gravityFlipped;

  for (const p of platforms) {
    if (!rectsOverlap(player, p)) continue;
    if (axis === "x") {
      if (player.vx > 0) player.x = p.x - player.w;
      else if (player.vx < 0) player.x = p.x + p.w;
      player.vx = 0;
    } else {
      if (!flipped) {
        if (player.vy > 0) { // landing on top
          player.y = p.y - player.h;
          player.vy = 0;
          player.onGround = true;
          player.jumpsLeft = currentLevel().doubleJump ? 1 : 0;
          if (p.t === "mover" && p.ref) { player.x += p.ref.dx || 0; player.y += p.ref.dy || 0; }
        } else if (player.vy < 0) {
          player.y = p.y + p.h;
          player.vy = 0;
        }
      } else {
        if (player.vy < 0) { // "landing" on ceiling-floor while flipped
          player.y = p.y + p.h;
          player.vy = 0;
          player.onGround = true;
          player.jumpsLeft = currentLevel().doubleJump ? 1 : 0;
          if (p.t === "mover" && p.ref) { player.x += p.ref.dx || 0; player.y += p.ref.dy || 0; }
        } else if (player.vy > 0) {
          player.y = p.y - player.h;
          player.vy = 0;
        }
      }
    }
  }
}

// ---------- Render ----------
function drawRoundRect(x, y, w, h, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

function render() {
  const lvl = currentLevel();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // background gradient
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, "#161d3b");
  g.addColorStop(1, "#0b0f1f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(-cameraX, 0);

  // flip zones tint
  for (const z of (lvl.flipZones || [])) {
    ctx.fillStyle = "rgba(170, 90, 255, 0.12)";
    ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = "rgba(170, 90, 255, 0.5)";
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.setLineDash([]);
  }

  // platforms
  for (const p of lvl.platforms) {
    drawRoundRect(p.x, p.y, p.w, p.h, 6, p.t === "ceil" ? "#5a4a8a" : "#3d4a7a");
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(p.x, p.y, p.w, 6);
  }
  for (const p of (lvl.crumble || [])) {
    drawRoundRect(p.x, p.y, p.w, p.h, 6, "#5a3a3a");
  }
  // movers
  for (const m of (lvl.movers || [])) {
    drawRoundRect(m.x, m.y, m.w, m.h, 6, "#ffb14d");
  }
  // bounce pads
  for (const b of (lvl.bounces || [])) {
    drawRoundRect(b.x, b.y, b.w, b.h, 8, "#4dffb1");
  }
  // spikes
  ctx.fillStyle = "#ff4d4d";
  for (const s of (lvl.spikes || [])) {
    const count = Math.max(1, Math.round(s.w / 20));
    const sw = s.w / count;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * sw, s.y + s.h);
      ctx.lineTo(s.x + i * sw + sw / 2, s.y);
      ctx.lineTo(s.x + i * sw + sw, s.y + s.h);
      ctx.closePath();
      ctx.fill();
    }
  }
  // goal
  drawRoundRect(lvl.goal.x, lvl.goal.y, lvl.goal.w, lvl.goal.h, 8, "#ffe45b");
  ctx.fillStyle = "#0b0f1f";
  ctx.font = "bold 28px Arial";
  ctx.textAlign = "center";
  ctx.fillText("🏁", lvl.goal.x + lvl.goal.w / 2, lvl.goal.y + lvl.goal.h / 2 + 10);

  // remote players (ghosts) — only same level
  Object.values(remotePlayers).forEach((p) => {
    if ((p.level ?? 0) !== player.levelIndex) return;
    ctx.globalAlpha = 0.85;
    drawRoundRect(p.x, p.y, 28, 40, 8, p.color || "#888");
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.font = "12px Arial";
    ctx.textAlign = "center";
    ctx.fillText(p.name || "", p.x + 14, p.y - 8);
  });

  // my player
  ctx.save();
  ctx.translate(player.x + player.w / 2, player.y + player.h / 2);
  if (player.gravityFlipped) ctx.scale(1, -1);
  drawRoundRect(-player.w / 2, -player.h / 2, player.w, player.h, 8, "#6c8cff");
  ctx.fillStyle = "#fff";
  ctx.fillRect(player.facing > 0 ? 4 : -player.w / 2 + 2, -player.h / 2 + 10, 6, 6);
  ctx.restore();

  if (player.dashTime > 0) {
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x - player.dashDir * 30, player.y + player.h / 2);
    ctx.lineTo(player.x, player.y + player.h / 2);
    ctx.stroke();
  }

  ctx.restore();
}

// ---------- Loop ----------
function loop(ts) {
  if (!running) return;
  if (!lastTime) lastTime = ts;
  let dt = (ts - lastTime) / 1000;
  dt = Math.min(dt, 0.033);
  lastTime = ts;
  update(dt);
  render();
  requestAnimationFrame(loop);
}
