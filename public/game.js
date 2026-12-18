/* ===================== Parkour Rush — client ===================== */

// ---------- DOM ----------
const menu = document.getElementById("menu");
const gameWrap = document.getElementById("gameWrap");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const bgCanvas = document.getElementById("bgCanvas");
const bgCtx = bgCanvas.getContext("2d");
const nameInput = document.getElementById("nameInput");
const codeInput = document.getElementById("codeInput");
const joinBtn = document.getElementById("joinBtn");
const createBtn = document.getElementById("createBtn");
const soloBtn = document.getElementById("soloBtn");
const menuError = document.getElementById("menuError");
const levelBadge = document.getElementById("levelBadge");
const timerBadge = document.getElementById("timerBadge");
const levelSelect = document.getElementById("levelSelect");
const roomBadge = document.getElementById("roomBadge");
const playersDiv = document.getElementById("players");
const chatLog = document.getElementById("chatLog");
const chatInput = document.getElementById("chatInput");
const toastEl = document.getElementById("toast");
const pauseBtn = document.getElementById("pauseBtn");
const pauseOverlay = document.getElementById("pauseOverlay");
const resumeBtn = document.getElementById("resumeBtn");
const quitBtn = document.getElementById("quitBtn");
const keybindList = document.getElementById("keybindList");
const keybindListPause = document.getElementById("keybindListPause");
const resetKeysBtn = document.getElementById("resetKeysBtn");

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  bgCanvas.width = window.innerWidth;
  bgCanvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

function toast(text, ms = 1400) {
  toastEl.textContent = text;
  toastEl.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove("show"), ms);
}

// ---------- Settings (persisted in localStorage) ----------
const DEFAULT_KEYS = {
  left: "ArrowLeft", right: "ArrowRight", jump: "Space",
  slide: "ArrowDown", dash: "ShiftLeft", grapple: "KeyE", pause: "Escape",
};
const KEY_LABELS = {
  left: "Aller à gauche", right: "Aller à droite", jump: "Sauter / double-saut",
  slide: "Glissade / se baisser", dash: "Dash", grapple: "Grappin", pause: "Pause",
};
const PRETTY_KEY = (code) => {
  if (!code) return "—";
  const map = { Space: "Espace", ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓",
    ShiftLeft: "Shift G", ShiftRight: "Shift D", Escape: "Échap" };
  if (map[code]) return map[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code;
};

function loadSettings() {
  try {
    const raw = localStorage.getItem("parkourRushSettings");
    if (raw) {
      const parsed = JSON.parse(raw);
      return { keys: { ...DEFAULT_KEYS, ...(parsed.keys || {}) }, name: parsed.name || "" };
    }
  } catch (e) {}
  return { keys: { ...DEFAULT_KEYS }, name: "" };
}
function saveSettings() {
  localStorage.setItem("parkourRushSettings", JSON.stringify(settings));
}
const settings = loadSettings();
if (settings.name) nameInput.value = settings.name;
nameInput.addEventListener("input", () => { settings.name = nameInput.value; saveSettings(); });

function buildKeybindRows(container) {
  container.innerHTML = "";
  Object.keys(DEFAULT_KEYS).forEach((action) => {
    const row = document.createElement("div");
    row.className = "keyrow";
    const label = document.createElement("span");
    label.className = "klabel";
    label.textContent = KEY_LABELS[action];
    const btn = document.createElement("button");
    btn.className = "kbtn";
    btn.textContent = PRETTY_KEY(settings.keys[action]);
    btn.onclick = () => {
      document.querySelectorAll(".kbtn.listening").forEach(b => b.classList.remove("listening"));
      btn.classList.add("listening");
      btn.textContent = "...";
      const handler = (e) => {
        e.preventDefault();
        settings.keys[action] = e.code;
        saveSettings();
        btn.textContent = PRETTY_KEY(e.code);
        btn.classList.remove("listening");
        window.removeEventListener("keydown", handler, true);
        buildKeybindRows(keybindList);
        buildKeybindRows(keybindListPause);
      };
      window.addEventListener("keydown", handler, true);
    };
    row.appendChild(label);
    row.appendChild(btn);
    container.appendChild(row);
  });
}
buildKeybindRows(keybindList);
buildKeybindRows(keybindListPause);
resetKeysBtn.onclick = () => {
  settings.keys = { ...DEFAULT_KEYS };
  saveSettings();
  buildKeybindRows(keybindList);
  buildKeybindRows(keybindListPause);
  toast("Touches réinitialisées");
};

// tabs
document.querySelectorAll(".tab").forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    document.querySelectorAll(".tabpane").forEach(p => p.classList.add("hidden"));
    document.getElementById("tab-" + tab.dataset.tab).classList.remove("hidden");
  };
});

// ---------- Animated menu background (parallax) ----------
const stars = Array.from({ length: 140 }, () => ({
  x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + 0.3, s: Math.random() * 0.4 + 0.1,
}));
function drawMenuBg(t) {
  const w = bgCanvas.width, h = bgCanvas.height;
  bgCtx.fillStyle = "#f4f4f1"; bgCtx.fillRect(0, 0, w, h);
  bgCtx.save(); bgCtx.strokeStyle = "#deded9"; bgCtx.globalAlpha = .65; bgCtx.lineWidth = 1;
  const offset = (t * .012) % 46;
  for (let x = -46 + offset; x < w + 46; x += 46) { bgCtx.beginPath(); bgCtx.moveTo(x, 0); bgCtx.lineTo(x, h); bgCtx.stroke(); }
  for (let y = 0; y < h; y += 46) { bgCtx.beginPath(); bgCtx.moveTo(0, y); bgCtx.lineTo(w, y); bgCtx.stroke(); }
  bgCtx.restore();
  bgCtx.fillStyle = "rgba(237,75,66,.055)";
  bgCtx.beginPath(); bgCtx.arc(w * .82, h * .18, Math.min(w,h) * .28, 0, Math.PI*2); bgCtx.fill();
}
let menuAnimRunning = true;
function menuLoop(t) {
  if (!menuAnimRunning) return;
  drawMenuBg(t);
  requestAnimationFrame(menuLoop);
}
requestAnimationFrame(menuLoop);

// ---------- Networking ----------
let socket = null;
let roomCode = null;
let myId = null;
let myName = "Joueur";
let remotePlayers = {};

function connectSocket() {
  socket = io();
  socket.on("playerJoined", (p) => { remotePlayers[p.id] = p; renderPlayerList(); toast(`${p.name} a rejoint !`); });
  socket.on("playerLeft", (id) => { if (remotePlayers[id]) toast(`${remotePlayers[id].name} est parti.`); delete remotePlayers[id]; renderPlayerList(); });
  socket.on("playerState", (s) => { if (!remotePlayers[s.id]) return; Object.assign(remotePlayers[s.id], s); });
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
  settings.name = myName; saveSettings();
  if (!socket) connectSocket();
  socket.emit("createRoom", myName, ({ code }) => { codeInput.value = code; doJoin(code); });
};
joinBtn.onclick = () => {
  const code = codeInput.value.trim().toUpperCase();
  if (!code) { menuError.textContent = "Entre un code de room."; return; }
  if (!socket) connectSocket();
  doJoin(code);
};
soloBtn.onclick = () => {
  myName = nameInput.value.trim() || "Joueur";
  settings.name = myName; saveSettings();
  startGame();
};
function doJoin(code) {
  myName = nameInput.value.trim() || "Joueur";
  settings.name = myName; saveSettings();
  socket.emit("joinRoom", { code, name: myName }, (res) => {
    if (res.error) { menuError.textContent = res.error; return; }
    roomCode = code; myId = res.you; remotePlayers = {};
    Object.values(res.players).forEach(p => { if (p.id !== myId) remotePlayers[p.id] = p; });
    startGame();
  });
}

chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    if (chatInput.value.trim() && socket && roomCode) socket.emit("chat", chatInput.value.trim());
    chatInput.value = ""; chatInput.blur(); chatInput.style.display = "none";
  } else if (e.key === "Escape") { chatInput.value = ""; chatInput.style.display = "none"; chatInput.blur(); }
});

// ---------- Levels ----------
const GROUND_Y = 560;

const LEVELS = [
  {
    name: "Premiers pas", mechanicLabel: "Cours et saute",
    doubleJump: false, dash: false, grapple: false,
    width: 3000, height: 650, start: { x: 60, y: 460 }, checkpoints: [700, 1500, 2200],
    platforms: [
      { x: 0, y: GROUND_Y, w: 500, h: 90 }, { x: 600, y: GROUND_Y, w: 220, h: 90 },
      { x: 900, y: 470, w: 140, h: 24 }, { x: 1120, y: 400, w: 120, h: 24 },
      { x: 1320, y: GROUND_Y, w: 300, h: 90 }, { x: 1720, y: 480, w: 100, h: 24 },
      { x: 1900, y: 420, w: 100, h: 24 }, { x: 2080, y: 360, w: 100, h: 24 },
      { x: 2260, y: GROUND_Y, w: 740, h: 90 },
    ],
    spikes: [{ x: 500, y: GROUND_Y - 20, w: 100, h: 20 }, { x: 820, y: GROUND_Y - 20, w: 80, h: 20 }, { x: 1620, y: GROUND_Y - 20, w: 100, h: 20 }],
    bounces: [], movers: [], flipZones: [], anchors: [],
    goal: { x: 2850, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Double saut", mechanicLabel: "Double saut débloqué",
    doubleJump: true, dash: false, grapple: false,
    width: 3200, height: 650, start: { x: 60, y: 460 }, checkpoints: [900, 1800, 2500],
    platforms: [
      { x: 0, y: GROUND_Y, w: 300, h: 90 }, { x: 420, y: 480, w: 90, h: 20 }, { x: 600, y: 390, w: 90, h: 20 },
      { x: 800, y: 300, w: 90, h: 20 }, { x: 1000, y: 420, w: 90, h: 20 }, { x: 1250, y: GROUND_Y, w: 250, h: 90 },
      { x: 1620, y: 470, w: 80, h: 20 }, { x: 1820, y: 380, w: 80, h: 20 }, { x: 2020, y: 290, w: 80, h: 20 },
      { x: 2220, y: 380, w: 80, h: 20 }, { x: 2420, y: 470, w: 80, h: 20 }, { x: 2650, y: GROUND_Y, w: 550, h: 90 },
    ],
    spikes: [{ x: 300, y: GROUND_Y - 20, w: 850, h: 20 }, { x: 1500, y: GROUND_Y - 20, w: 120, h: 20 }, { x: 2080, y: 560, w: 570, h: 20 }],
    bounces: [], movers: [], flipZones: [], anchors: [],
    goal: { x: 3120, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Dash & Grappin", mechanicLabel: "Dash (touche dédiée) + Grappin pour swinguer",
    doubleJump: true, dash: true, grapple: true,
    width: 3500, height: 700, start: { x: 60, y: 460 }, checkpoints: [1000, 2100, 2900],
    platforms: [
      { x: 0, y: GROUND_Y, w: 420, h: 90 }, { x: 900, y: GROUND_Y, w: 250, h: 90 },
      { x: 2350, y: GROUND_Y, w: 250, h: 90 }, { x: 2950, y: GROUND_Y, w: 550, h: 90 },
    ],
    spikes: [
      { x: 420, y: GROUND_Y - 20, w: 480, h: 20 },
      { x: 1150, y: GROUND_Y - 20, w: 1200, h: 20 },
    ],
    bounces: [], movers: [],
    anchors: [
      { x: 1350, y: 160 }, { x: 1750, y: 140 }, { x: 2150, y: 180 },
    ],
    flipZones: [],
    goal: { x: 3400, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Plateformes & rebonds", mechanicLabel: "Plateformes mobiles, rebonds et grappin",
    doubleJump: true, dash: true, grapple: true,
    width: 3400, height: 700, start: { x: 60, y: 460 }, checkpoints: [1100, 2100, 2900],
    platforms: [
      { x: 0, y: GROUND_Y, w: 350, h: 90 }, { x: 1250, y: GROUND_Y, w: 300, h: 90 },
      { x: 2000, y: GROUND_Y, w: 300, h: 90 }, { x: 2750, y: GROUND_Y, w: 650, h: 90 },
    ],
    spikes: [{ x: 350, y: GROUND_Y - 20, w: 900, h: 20 }, { x: 1550, y: GROUND_Y - 20, w: 450, h: 20 }, { x: 2300, y: GROUND_Y - 20, w: 450, h: 20 }],
    bounces: [{ x: 500, y: GROUND_Y - 24, w: 70, h: 24 }],
    movers: [
      { x: 700, y: 430, w: 110, h: 22, ax: 700, ay: 430, bx: 1000, by: 430, speed: 0.0012, t: 0 },
      { x: 1700, y: 480, w: 100, h: 22, ax: 1700, ay: 480, bx: 1700, by: 300, speed: 0.0016, t: 0 },
      { x: 2450, y: 440, w: 110, h: 22, ax: 2450, ay: 440, bx: 2700, by: 440, speed: 0.0014, t: 0 },
    ],
    anchors: [{ x: 1900, y: 170 }],
    flipZones: [],
    goal: { x: 3320, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  {
    name: "Gravité inversée", mechanicLabel: "Zones violettes = gravité inversée",
    doubleJump: true, dash: true, grapple: true,
    width: 3400, height: 760, start: { x: 60, y: 460 }, checkpoints: [1200, 2200, 3000],
    platforms: [
      { x: 0, y: GROUND_Y, w: 400, h: 90 }, { x: 700, y: GROUND_Y, w: 300, h: 90 },
      { x: 1150, y: 90, w: 500, h: 30, t: "ceil" }, { x: 1750, y: GROUND_Y, w: 350, h: 90 },
      { x: 2250, y: 90, w: 400, h: 30, t: "ceil" }, { x: 2750, y: GROUND_Y, w: 650, h: 90 },
    ],
    spikes: [{ x: 400, y: GROUND_Y - 20, w: 300, h: 20 }, { x: 2100, y: GROUND_Y - 20, w: 150, h: 20 }],
    bounces: [],
    movers: [{ x: 1950, y: 300, w: 90, h: 20, ax: 1950, ay: 150, bx: 1950, by: 480, speed: 0.001, t: 0 }],
    anchors: [{ x: 2600, y: 400 }],
    flipZones: [{ x: 1000, y: 0, w: 900, h: 760 }, { x: 2150, y: 0, w: 700, h: 760 }],
    goal: { x: 3320, y: GROUND_Y - 70, w: 60, h: 70 },
  },
  ,
  {
    name: "Les toits", mechanicLabel: "Enchaîne les sauts sur les toits",
    doubleJump: true, dash: true, grapple: false,
    width: 3600, height: 700, start: { x: 60, y: 460 }, checkpoints: [950, 1900, 2850],
    platforms: [
      { x: 0, y: 560, w: 360, h: 90 }, { x: 500, y: 470, w: 150, h: 22 },
      { x: 760, y: 380, w: 150, h: 22 }, { x: 1040, y: 470, w: 240, h: 22 },
      { x: 1390, y: 390, w: 170, h: 22 }, { x: 1660, y: 300, w: 170, h: 22 },
      { x: 1960, y: 420, w: 260, h: 22 }, { x: 2340, y: 340, w: 170, h: 22 },
      { x: 2610, y: 440, w: 180, h: 22 }, { x: 2900, y: 560, w: 700, h: 90 }
    ],
    spikes: [{ x: 360, y: 540, w: 140, h: 20 }, { x: 1280, y: 540, w: 110, h: 20 }, { x: 2220, y: 540, w: 120, h: 20 }],
    bounces: [], movers: [], anchors: [], flipZones: [],
    goal: { x: 3480, y: 490, w: 60, h: 70 }
  },
  {
    name: "Usine instable", mechanicLabel: "Attention aux plateformes mobiles",
    doubleJump: true, dash: true, grapple: true,
    width: 3800, height: 720, start: { x: 60, y: 460 }, checkpoints: [1000, 2050, 3100],
    platforms: [
      { x: 0, y: 560, w: 420, h: 90 }, { x: 930, y: 560, w: 250, h: 90 },
      { x: 1830, y: 560, w: 300, h: 90 }, { x: 2750, y: 560, w: 260, h: 90 },
      { x: 3400, y: 560, w: 400, h: 90 }, { x: 1420, y: 390, w: 130, h: 22 },
      { x: 2370, y: 360, w: 130, h: 22 }, { x: 3160, y: 420, w: 130, h: 22 }
    ],
    spikes: [{ x: 420, y: 540, w: 510, h: 20 }, { x: 1180, y: 540, w: 650, h: 20 }, { x: 2130, y: 540, w: 620, h: 20 }, { x: 3010, y: 540, w: 390, h: 20 }],
    bounces: [{ x: 650, y: 536, w: 76, h: 24 }, { x: 2540, y: 536, w: 76, h: 24 }],
    movers: [
      { x: 650, y: 420, w: 120, h: 22, ax: 650, ay: 420, bx: 850, by: 300, speed: 0.0012, t: 0 },
      { x: 1600, y: 300, w: 120, h: 22, ax: 1600, ay: 300, bx: 1750, by: 430, speed: 0.0013, t: 0 },
      { x: 2550, y: 390, w: 120, h: 22, ax: 2550, ay: 390, bx: 2700, by: 250, speed: 0.0011, t: 0 }
    ],
    anchors: [{ x: 1300, y: 180 }, { x: 2250, y: 170 }, { x: 3200, y: 180 }], flipZones: [],
    goal: { x: 3700, y: 490, w: 60, h: 70 }
  },
  {
    name: "Néon", mechanicLabel: "Un parcours rapide : dash au bon moment",
    doubleJump: true, dash: true, grapple: true,
    width: 4000, height: 740, start: { x: 60, y: 460 }, checkpoints: [1050, 2100, 3150],
    platforms: [
      { x: 0, y: 560, w: 300, h: 90 }, { x: 650, y: 440, w: 130, h: 22 },
      { x: 1000, y: 330, w: 150, h: 22 }, { x: 1430, y: 460, w: 220, h: 22 },
      { x: 1950, y: 560, w: 260, h: 90 }, { x: 2500, y: 420, w: 130, h: 22 },
      { x: 2820, y: 300, w: 150, h: 22 }, { x: 3200, y: 440, w: 180, h: 22 },
      { x: 3500, y: 560, w: 500, h: 90 }
    ],
    spikes: [{ x: 300, y: 540, w: 350, h: 20 }, { x: 780, y: 540, w: 220, h: 20 }, { x: 1650, y: 540, w: 300, h: 20 }, { x: 2210, y: 540, w: 290, h: 20 }, { x: 2970, y: 540, w: 230, h: 20 }],
    bounces: [{ x: 1150, y: 536, w: 75, h: 24 }], movers: [],
    anchors: [{ x: 850, y: 170 }, { x: 1780, y: 170 }, { x: 2700, y: 150 }, { x: 3350, y: 180 }], flipZones: [],
    goal: { x: 3880, y: 490, w: 60, h: 70 }
  },
  {
    name: "Zone zéro", mechanicLabel: "Maîtrise les changements de gravité",
    doubleJump: true, dash: true, grapple: true,
    width: 3900, height: 760, start: { x: 60, y: 460 }, checkpoints: [1000, 2050, 3100],
    platforms: [
      { x: 0, y: 560, w: 380, h: 90 }, { x: 700, y: 560, w: 250, h: 90 },
      { x: 1120, y: 90, w: 400, h: 28, t: "ceil" }, { x: 1660, y: 560, w: 300, h: 90 },
      { x: 2200, y: 90, w: 460, h: 28, t: "ceil" }, { x: 2800, y: 560, w: 300, h: 90 },
      { x: 3330, y: 90, w: 350, h: 28, t: "ceil" }, { x: 3500, y: 560, w: 400, h: 90 }
    ],
    spikes: [{ x: 380, y: 540, w: 320, h: 20 }, { x: 1960, y: 540, w: 240, h: 20 }, { x: 3100, y: 540, w: 400, h: 20 }],
    bounces: [], movers: [{ x: 1550, y: 300, w: 100, h: 22, ax: 1550, ay: 170, bx: 1550, by: 470, speed: 0.0012, t: 0 }],
    anchors: [{ x: 1000, y: 220 }, { x: 2050, y: 190 }, { x: 3000, y: 210 }],
    flipZones: [{ x: 900, y: 0, w: 760, h: 760 }, { x: 2050, y: 0, w: 850, h: 760 }, { x: 3200, y: 0, w: 500, h: 760 }],
    goal: { x: 3800, y: 490, w: 60, h: 70 }
  },
  {
    name: "Le sprint final", mechanicLabel: "Dernier défi : toutes les mécaniques",
    doubleJump: true, dash: true, grapple: true,
    width: 4400, height: 760, start: { x: 60, y: 460 }, checkpoints: [1100, 2200, 3350],
    platforms: [
      { x: 0, y: 560, w: 330, h: 90 }, { x: 720, y: 450, w: 120, h: 22 },
      { x: 1050, y: 340, w: 130, h: 22 }, { x: 1400, y: 560, w: 250, h: 90 },
      { x: 1900, y: 430, w: 130, h: 22 }, { x: 2250, y: 560, w: 260, h: 90 },
      { x: 2750, y: 350, w: 130, h: 22 }, { x: 3100, y: 560, w: 260, h: 90 },
      { x: 3650, y: 430, w: 130, h: 22 }, { x: 3950, y: 560, w: 450, h: 90 }
    ],
    spikes: [{ x: 330, y: 540, w: 390, h: 20 }, { x: 840, y: 540, w: 210, h: 20 }, { x: 1180, y: 540, w: 220, h: 20 }, { x: 1650, y: 540, w: 600, h: 20 }, { x: 2510, y: 540, w: 590, h: 20 }, { x: 3360, y: 540, w: 290, h: 20 }],
    bounces: [{ x: 560, y: 536, w: 76, h: 24 }, { x: 2950, y: 536, w: 76, h: 24 }],
    movers: [{ x: 1700, y: 350, w: 110, h: 22, ax: 1700, ay: 350, bx: 1850, by: 230, speed: 0.0014, t: 0 }, { x: 3500, y: 330, w: 110, h: 22, ax: 3500, ay: 330, bx: 3650, by: 220, speed: 0.0013, t: 0 }],
    anchors: [{ x: 900, y: 180 }, { x: 1800, y: 150 }, { x: 2650, y: 170 }, { x: 3550, y: 150 }],
    flipZones: [{ x: 1250, y: 0, w: 500, h: 760 }, { x: 3000, y: 0, w: 500, h: 760 }],
    goal: { x: 4280, y: 490, w: 60, h: 70 }
  }

];

// OVO-inspired level select: fast access to every time-trial stage.
if (levelSelect) {
  levelSelect.innerHTML = "";
  LEVELS.forEach((lvl, index) => {
    const card = document.createElement("button");
    card.className = "level-card";
    card.innerHTML = `${String(index + 1).padStart(2, "0")}<span>${index < 5 ? "STARTER" : index < 8 ? "ADVANCED" : "EXPERT"}</span>`;
    card.title = lvl.name;
    card.addEventListener("click", () => {
      myName = nameInput.value.trim() || "Joueur";
      settings.name = myName; saveSettings();
      if (socket && roomCode) { toast("Quitte la room pour jouer un niveau en solo."); return; }
      startGame(index);
    });
    levelSelect.appendChild(card);
  });
}

// ---------- Input ----------
const keys = {};
window.addEventListener("keydown", (e) => {
  if (document.activeElement === chatInput) return;
  if (e.key === "Enter") { chatInput.style.display = "block"; chatInput.focus(); return; }
  if (e.code === settings.keys.pause && running) { togglePause(); return; }
  keys[e.code] = true;
});
window.addEventListener("keyup", (e) => { keys[e.code] = false; });
function keyDown(action) { return !!keys[settings.keys[action]]; }

function bindHold(id, action) {
  const el = document.getElementById(id);
  const set = (v) => (e) => { e.preventDefault(); keys[settings.keys[action]] = v; };
  el.addEventListener("touchstart", set(true));
  el.addEventListener("touchend", set(false));
  el.addEventListener("mousedown", set(true));
  el.addEventListener("mouseup", set(false));
}
bindHold("btnLeft", "left");
bindHold("btnRight", "right");
bindHold("btnJump", "jump");
bindHold("btnDash", "dash");
if (document.getElementById("btnSlide")) bindHold("btnSlide", "slide");
bindHold("btnGrapple", "grapple");

// ---------- Player ----------
const player = {
  x: 60, y: 460, w: 28, h: 40, vx: 0, vy: 0,
  onGround: false, facing: 1, jumpsLeft: 1, coyote: 0, jumpBuffer: 0, wallDir: 0, sliding: false, slideTimer: 0,
  dashCooldown: 0, dashTime: 0, dashDir: 1,
  levelIndex: 0, spawn: { x: 60, y: 460 }, gravityFlipped: false,
  finished: false, grappling: false, anchor: null, ropeLen: 0,
  wasOnGround: false, legPhase: 0,
};
const particles = [];
function spawnParticles(x, y, n, color, spread = 80, life = 0.5) {
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y, vx: (Math.random() - 0.5) * spread, vy: (Math.random() - 0.8) * spread,
      life, maxLife: life, color,
    });
  }
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
}

let cameraX = 0;
let running = false;
let paused = false;
let lastTime = 0;

function currentLevel() { return LEVELS[player.levelIndex]; }
function resetToSpawn() {
  player.x = player.spawn.x; player.y = player.spawn.y; player.w = 28; player.h = 40; player.vx = 0; player.vy = 0;
  player.gravityFlipped = false; player.grappling = false; player.anchor = null; player.coyote = 0; player.jumpBuffer = 0; player.sliding = false; player.wallDir = 0;
}
function loadLevel(i) {
  player.levelIndex = i;
  const lvl = LEVELS[i];
  player.spawn = { x: lvl.start.x, y: lvl.start.y };
  resetToSpawn();
  player.finished = false;
  levelBadge.textContent = `LEVEL ${String(i + 1).padStart(2,"0")} · ${lvl.name.toUpperCase()}`;
  levelStartTime = performance.now(); currentRunTime = 0;
  if (timerBadge) timerBadge.textContent = "00:00.00";
  toast(lvl.name);
  setTimeout(() => toast(lvl.mechanicLabel, 2200), 500);
}
function startGame(levelIndex = 0) {
  menuAnimRunning = false;
  menu.style.display = "none";
  gameWrap.style.display = "block";
  roomBadge.textContent = roomCode ? `ROOM ${roomCode}` : "SOLO";
  loadLevel(levelIndex);
  running = true; paused = false;
  lastTime = 0;
  requestAnimationFrame(loop);
}
function togglePause() {
  paused = !paused;
  pauseOverlay.classList.toggle("hidden", !paused);
}
pauseBtn.onclick = togglePause;
resumeBtn.onclick = togglePause;
quitBtn.onclick = () => {
  running = false; paused = false;
  pauseOverlay.classList.add("hidden");
  gameWrap.style.display = "none";
  menu.style.display = "flex";
  menuAnimRunning = true;
  requestAnimationFrame(menuLoop);
};

// ---------- Physics constants ----------
const GRAVITY = 1700;
const MOVE_SPEED = 390;
const JUMP_VEL = 690;
const SLIDE_SPEED = 570;
const WALL_JUMP_X = 430;
const COYOTE_TIME = 0.105;
const JUMP_BUFFER = 0.12;
const DASH_SPEED = 900;
const DASH_DURATION = 0.16;
const DASH_COOLDOWN = 0.6;
const GRAPPLE_RANGE = 260;

function rectsOverlap(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function inFlipZone(lvl, px, py) {
  for (const z of (lvl.flipZones || [])) if (px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h) return true;
  return false;
}
function updateMovers(lvl, dt) {
  for (const m of (lvl.movers || [])) {
    m.t += dt * 1000 * m.speed;
    const s = (Math.sin(m.t * Math.PI * 2) + 1) / 2;
    const prevX = m.x, prevY = m.y;
    m.x = m.ax + (m.bx - m.ax) * s; m.y = m.ay + (m.by - m.ay) * s;
    m.dx = m.x - prevX; m.dy = m.y - prevY;
  }
}

let prevGrappleKey = false;
function updateGrapple(lvl, dt) {
  const pcx = player.x + player.w / 2, pcy = player.y + player.h / 2;
  const gKey = lvl.grapple && keyDown("grapple");
  if (gKey && !prevGrappleKey) {
    if (player.grappling) {
      // release with a little swing boost
      player.grappling = false; player.anchor = null;
    } else {
      let best = null, bestD = GRAPPLE_RANGE;
      for (const a of (lvl.anchors || [])) {
        const d = Math.hypot(a.x - pcx, a.y - pcy);
        if (d < bestD) { bestD = d; best = a; }
      }
      if (best) {
        player.grappling = true; player.anchor = best;
        player.ropeLen = Math.max(60, bestD);
      }
    }
  }
  prevGrappleKey = gKey;

  if (player.grappling && player.anchor) {
    const a = player.anchor;
    let dx = pcx - a.x, dy = pcy - a.y;
    let dist = Math.hypot(dx, dy) || 0.001;
    // shorten rope slowly while holding jump to climb? keep simple: swing only
    const nx = dx / dist, ny = dy / dist;
    // constrain position to circle
    const targetX = a.x + nx * player.ropeLen, targetY = a.y + ny * player.ropeLen;
    player.x += (targetX - pcx); player.y += (targetY - pcy);
    // remove radial velocity component (keep tangential = swinging)
    const vRadial = player.vx * nx + player.vy * ny;
    player.vx -= vRadial * nx; player.vy -= vRadial * ny;
    // slight air control while swinging
    if (keyDown("left")) player.vx -= 600 * dt;
    if (keyDown("right")) player.vx += 600 * dt;
    // jump releases + boosts
    if (keyDown("jump") && !player._jumpHeld) {
      player.grappling = false; player.anchor = null;
      player.vy -= 250; // extra pop on release-jump
    }
  }
}

function update(dt) {
  const lvl = currentLevel();
  updateParticles(dt);
  player.coyote = player.onGround ? COYOTE_TIME : Math.max(0, player.coyote - dt);
  player.jumpBuffer = keyDown("jump") && !player._jumpHeld ? JUMP_BUFFER : Math.max(0, player.jumpBuffer - dt);
  player.sliding = keyDown("slide") && player.onGround && Math.abs(player.vx) > 100;
  if (player.sliding && player.h > 24) { player.y += player.h - 24; player.h = 24; }
  if (!player.sliding && player.h < 40) {
    const standBox = { x: player.x, y: player.y - 16, w: player.w, h: 40 };
    const solids = [...lvl.platforms, ...(lvl.movers || [])];
    if (!solids.some(p => rectsOverlap(standBox, p))) { player.y -= 16; player.h = 40; }
  }

  if (player.finished) {
    player.vx *= 0.9;
  } else {
    let move = 0;
    if (keyDown("left")) move -= 1;
    if (keyDown("right")) move += 1;
    if (move !== 0) player.facing = move;

    const dashing = player.dashTime > 0;
    if (!dashing && !player.grappling) {
      if (player.sliding) player.vx += (player.facing * SLIDE_SPEED - player.vx) * Math.min(1, dt * 5);
      else {
        player.vx += (move * MOVE_SPEED - player.vx) * Math.min(1, dt * (player.onGround ? 15 : 7));
        if (!move && player.onGround) player.vx *= Math.pow(0.001, dt);
      }
    }

    const jumpPressed = keyDown("jump");
    if (!player.grappling && player.jumpBuffer > 0) {
      if (player.jumpsLeft > 0 || player.coyote > 0) {
        player.vy = player.gravityFlipped ? JUMP_VEL : -JUMP_VEL;
        player.jumpsLeft = Math.max(0, player.jumpsLeft - 1);
        player.coyote = 0; player.jumpBuffer = 0;
        spawnParticles(player.x + player.w / 2, player.y + player.h, 7, "#222222", 110, 0.28);
      } else if (player.wallDir) {
        player.vy = -JUMP_VEL * 0.92;
        player.vx = -player.wallDir * WALL_JUMP_X;
        player.facing = -player.wallDir;
        player.wallDir = 0; player.jumpBuffer = 0;
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 8, "#222222", 100, 0.3);
      }
    }

    const dashPressed = keyDown("dash");
    if (lvl.dash && dashPressed && player.dashCooldown <= 0 && !dashing && !player.grappling) {
      player.dashTime = DASH_DURATION; player.dashCooldown = DASH_COOLDOWN; player.dashDir = player.facing; player.vy = 0;
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 10, "#ffe45b", 200, 0.3);
    }
    if (player.dashCooldown > 0) player.dashCooldown -= dt;

    if (dashing) {
      player.vx = player.dashDir * DASH_SPEED; player.dashTime -= dt;
      if (Math.random() < 0.6) spawnParticles(player.x + player.w / 2, player.y + player.h / 2, 1, "#ffe45b", 10, 0.25);
    } else if (!player.grappling) {
      const flipped = inFlipZone(lvl, player.x + player.w / 2, player.y + player.h / 2);
      player.gravityFlipped = flipped;
      player.vy += (flipped ? -GRAVITY : GRAVITY) * dt;
    } else {
      // still apply gravity while swinging for pendulum feel
      player.vy += GRAVITY * dt;
    }
    player._jumpHeld = jumpPressed;
  }

  updateMovers(lvl, dt);
  updateGrapple(lvl, dt);

  player.wallDir = 0;
  player.x += player.vx * dt;
  resolveCollisions(lvl, "x");
  player.y += player.vy * dt;
  resolveCollisions(lvl, "y");

  if (player.onGround && !player.wasOnGround) {
    spawnParticles(player.x + player.w / 2, player.y + player.h, 8, "#8894c7", 90, 0.3);
  }
  player.wasOnGround = player.onGround;
  if (Math.abs(player.vx) > 20 && player.onGround) player.legPhase += dt * 10;

  if (player.y > lvl.height + 200 || player.y < -400) respawnAtCheckpoint(lvl);

  const pbox = { x: player.x + 4, y: player.y + 4, w: player.w - 8, h: player.h - 8 };
  for (const s of (lvl.spikes || [])) if (rectsOverlap(pbox, s)) { respawnAtCheckpoint(lvl); break; }
  for (const b of (lvl.bounces || [])) {
    if (rectsOverlap(pbox, b) && player.vy > 0) {
      player.vy = -JUMP_VEL * 1.6; player.jumpsLeft = lvl.doubleJump ? 1 : 0;
      spawnParticles(b.x + b.w / 2, b.y, 12, "#4dffb1", 180, 0.4);
      toast("💥 Boost !", 500);
    }
  }
  for (const cx of (lvl.checkpoints || [])) if (player.x > cx && player.spawn.x < cx) player.spawn = { x: cx, y: 300 };

  if (!player.finished && rectsOverlap(pbox, lvl.goal)) {
    player.finished = true;
    const bestKey = `parkourRushBest_${player.levelIndex}`;
    const previousBest = Number(localStorage.getItem(bestKey) || 0);
    if (!previousBest || currentRunTime < previousBest) localStorage.setItem(bestKey, currentRunTime.toFixed(2));
    spawnParticles(lvl.goal.x, lvl.goal.y, 30, "#222222", 220, 0.8);
    toast(previousBest && previousBest <= currentRunTime ? `LEVEL CLEAR · ${currentRunTime.toFixed(2)}s` : `NEW BEST · ${currentRunTime.toFixed(2)}s`, 1400);
    setTimeout(() => {
      if (player.levelIndex < LEVELS.length - 1) loadLevel(player.levelIndex + 1);
      else toast("🎉 Tous les niveaux terminés !", 3000);
    }, 900);
  }

  if (player.x < 0) player.x = 0;
  if (player.x + player.w > lvl.width) player.x = lvl.width - player.w;

  const targetCamX = Math.max(0, Math.min(player.x - canvas.width / 2, lvl.width - canvas.width));
  cameraX += (targetCamX - cameraX) * Math.min(1, dt * 6);

  netSendTimer -= dt;
  if (netSendTimer <= 0 && socket && roomCode) {
    netSendTimer = 1 / 15;
    socket.emit("state", { x: player.x, y: player.y, level: player.levelIndex, finished: player.finished, anim: player.vx !== 0 ? "run" : "idle" });
  }
}
let netSendTimer = 0;

function respawnAtCheckpoint(lvl) {
  player.x = player.spawn.x; player.y = player.spawn.y; player.w = 28; player.h = 40; player.vx = 0; player.vy = 0;
  player.dashTime = 0; player.grappling = false; player.anchor = null;
  toast("💀 Oups !", 500);
}

function resolveCollisions(lvl, axis) {
  const platforms = [...lvl.platforms, ...(lvl.movers || []).map(m => ({ x: m.x, y: m.y, w: m.w, h: m.h, t: "mover", ref: m }))];
  player.onGround = false;
  const flipped = player.gravityFlipped;
  for (const p of platforms) {
    if (!rectsOverlap(player, p)) continue;
    if (axis === "x") {
      if (player.vx > 0) { player.x = p.x - player.w; player.wallDir = 1; }
      else if (player.vx < 0) { player.x = p.x + p.w; player.wallDir = -1; }
      player.vx = 0;
    } else {
      if (!flipped) {
        if (player.vy > 0) {
          player.y = p.y - player.h; player.vy = 0; player.onGround = true;
          player.jumpsLeft = currentLevel().doubleJump ? 2 : 1;
          if (p.t === "mover" && p.ref) { player.x += p.ref.dx || 0; player.y += p.ref.dy || 0; }
        } else if (player.vy < 0) { player.y = p.y + p.h; player.vy = 0; }
      } else {
        if (player.vy < 0) {
          player.y = p.y + p.h; player.vy = 0; player.onGround = true;
          player.jumpsLeft = currentLevel().doubleJump ? 2 : 1;
          if (p.t === "mover" && p.ref) { player.x += p.ref.dx || 0; player.y += p.ref.dy || 0; }
        } else if (player.vy > 0) { player.y = p.y - player.h; player.vy = 0; }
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
function drawPlatform(p) {
  ctx.fillStyle = p.t === "ceil" ? "#777777" : "#202020";
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(p.x, p.y, p.w, 3);
}

let gameTime = 0;
let levelStartTime = 0;
let currentRunTime = 0;
function render(dt) {
  gameTime += dt;
  if (!player.finished && levelStartTime) {
    currentRunTime = (performance.now() - levelStartTime) / 1000;
    if (timerBadge) {
      const m = Math.floor(currentRunTime / 60), sec = currentRunTime % 60;
      timerBadge.textContent = `${String(m).padStart(2,"0")}:${sec.toFixed(2).padStart(5,"0")}`;
    }
  }
  const lvl = currentLevel();
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#f4f4f1"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.globalAlpha = 0.32; ctx.strokeStyle = "#d9d9d4"; ctx.lineWidth = 1;
  const gridOffset = (gameTime * 9) % 44;
  for (let x = -44 + gridOffset; x < canvas.width + 44; x += 44) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y < canvas.height; y += 44) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
  ctx.restore();

  // parallax hills
  ctx.save();
  ctx.translate(-cameraX * 0.3, 0);
  ctx.fillStyle = "rgba(0,0,0,0.035)";
  for (let i = -1; i < 6; i++) {
    const bx = i * 500;
    ctx.beginPath();
    ctx.ellipse(bx + 250, canvas.height + 60, 320, 160, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(-cameraX, 0);

  for (const z of (lvl.flipZones || [])) {
    ctx.fillStyle = "rgba(30, 30, 30, 0.06)";
    ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.strokeStyle = "rgba(30, 30, 30, 0.35)"; ctx.setLineDash([8, 6]);
    ctx.strokeRect(z.x, z.y, z.w, z.h); ctx.setLineDash([]);
  }

  for (const p of lvl.platforms) drawPlatform(p);
  for (const m of (lvl.movers || [])) {
    drawRoundRect(m.x, m.y, m.w, m.h, 2, "#777777");
    ctx.fillStyle = "rgba(255,255,255,0.2)"; ctx.fillRect(m.x, m.y, m.w, 4);
  }
  for (const b of (lvl.bounces || [])) {
    const bob = Math.sin(gameTime * 6) * 2;
    drawRoundRect(b.x, b.y + bob, b.w, b.h, 3, "#e5b72d");
  }

  ctx.fillStyle = "#ed4b42";
  for (const s of (lvl.spikes || [])) {
    const count = Math.max(1, Math.round(s.w / 20)); const sw = s.w / count;
    for (let i = 0; i < count; i++) {
      ctx.beginPath(); ctx.moveTo(s.x + i * sw, s.y + s.h); ctx.lineTo(s.x + i * sw + sw / 2, s.y);
      ctx.lineTo(s.x + i * sw + sw, s.y + s.h); ctx.closePath(); ctx.fill();
    }
  }

  // anchors
  for (const a of (lvl.anchors || [])) {
    const pulse = 1 + 0.15 * Math.sin(gameTime * 4 + a.x);
    ctx.strokeStyle = "rgba(255,210,90,0.9)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(a.x, a.y, 10 * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#ffd25a"; ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  // rope
  if (player.grappling && player.anchor) {
    ctx.strokeStyle = "#ffd25a"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(player.anchor.x, player.anchor.y);
    ctx.lineTo(player.x + player.w / 2, player.y + player.h / 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  drawRoundRect(lvl.goal.x, lvl.goal.y, lvl.goal.w, lvl.goal.h, 2, "#24a56a");
  ctx.fillStyle = "#ffffff"; ctx.font = "bold 16px Arial"; ctx.textAlign = "center";
  ctx.fillText("FIN", lvl.goal.x + lvl.goal.w / 2, lvl.goal.y + lvl.goal.h / 2 + 5);

  // particles
  particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;

  // remote players
  Object.values(remotePlayers).forEach((p) => {
    if ((p.level ?? 0) !== player.levelIndex) return;
    ctx.globalAlpha = 0.9;
    drawCharacter(p.x, p.y, p.color || "#888", 1, 0, p.name);
    ctx.globalAlpha = 1;
  });

  // my player
  drawCharacter(player.x, player.y, "#171717", player.facing, player.gravityFlipped ? -1 : 1, null, true);

  ctx.restore();
}

function drawCharacter(x, y, color, facing, flip, name, isMe = false) {
  const h = isMe && player.h < 30 ? 20 : 36;
  ctx.save();
  ctx.translate(x + 14, y + (h < 30 ? 12 : 20));
  if (flip < 0) ctx.scale(1, -1);
  if (facing < 0) ctx.scale(-1, 1);
  ctx.fillStyle = isMe ? "#171717" : (color || "#555");
  ctx.beginPath();
  if (h < 30) ctx.roundRect(-17, -8, 34, 16, 8);
  else {
    ctx.roundRect(-9, -18, 18, 30, 8);
    ctx.moveTo(8, -20); ctx.arc(0, -21, 8, 0, Math.PI * 2);
  }
  ctx.fill();
  if (h >= 30) {
    ctx.fillStyle = "#f7f7f7"; ctx.beginPath(); ctx.arc(3, -23, 2, 0, Math.PI * 2); ctx.fill();
    const swing = isMe && Math.abs(player.vx) > 35 ? Math.sin(player.legPhase) * 5 : 0;
    ctx.strokeStyle = isMe ? "#171717" : (color || "#555"); ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-4, 8); ctx.lineTo(-7 + swing, 17); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, 8); ctx.lineTo(7 - swing, 17); ctx.stroke();
  }
  ctx.restore();
  if (name) { ctx.fillStyle = "#242424"; ctx.font = "600 11px Arial"; ctx.textAlign = "center"; ctx.fillText(name, x + 14, y - 10); }
}
function shade(hex, amt) {
  try {
    const c = hex.replace("#", "");
    const num = parseInt(c.length === 3 ? c.split("").map(ch => ch + ch).join("") : c, 16);
    let r = ((num >> 16) & 0xff) + amt, g = ((num >> 8) & 0xff) + amt, b = (num & 0xff) + amt;
    r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
    return `rgb(${r},${g},${b})`;
  } catch (e) { return hex; }
}

// ---------- Loop ----------
function loop(ts) {
  if (!running) return;
  if (!lastTime) lastTime = ts;
  let dt = (ts - lastTime) / 1000;
  dt = Math.min(dt, 0.033);
  lastTime = ts;
  if (!paused) { update(dt); render(dt); }
  requestAnimationFrame(loop);
}
