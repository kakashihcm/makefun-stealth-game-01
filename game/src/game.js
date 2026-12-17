'use strict';
/* Moonlit Vault — a tiny stealth caper.
   Slip through the guarded mansion, steal the moon-gems, and get out unseen.
   Guards patrol with flashlight vision cones; walls and crates block their sight,
   bushes and shadow hide you, lamp-light betrays you. */

const TILE = 32, COLS = 30, ROWS = 18;
const W = COLS * TILE, H = ROWS * TILE;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = id => document.getElementById(id);
const overlay = $('overlay'), card = $('card');

/* ---------- levels ---------- */
// # wall · C crate (blocks sight) · T table (blocks feet, not sight) · B bush (hide)
// G gem · E exit door · @ start · D doorway · . floor
const LEVELS = [
  {
    name: 'Level 1 · The Gallery',
    objective: 'Steal the 3 moon-gems, then slip out the door.',
    map: [
      '##############################',
      '#....#..........#............#',
      '#....#..G.......#.....C......#',
      '#....#..........D.....C..G...#',
      '#....#####.######.....C......#',
      '#............................#',
      '#..C....C......BB......##.##.#',
      '#..C....C......BB......#...#.#',
      '#.......C..............#.#.#.#',
      '#..BB..........C.......#...#.#',
      '#..BB....C.....C.......##.##.#',
      '#............................#',
      '#....#####.######.....C......#',
      '#....#..........#.....C......#',
      '#@...#....G.....#............#',
      '#....#..........#......E.....#',
      '#....#..........#............#',
      '##############################',
    ],
    guards: [
      { path: [[3, 6], [21, 6], [21, 12], [3, 12]], speed: 62 },
      { path: [[19, 2], [27, 2], [27, 5], [19, 5]], speed: 70 },
    ],
    lamps: [[8, 3], [20, 9], [8, 15], [24, 15]],
    shadows: [[1, 7, 5, 5], [17, 13, 6, 2], [23, 6, 6, 6]],
    rugs: [[6, 6, 9, 6, '#5b2340'], [18, 13, 9, 4, '#233a6b'], [18, 1, 10, 4, '#274d3d']],
  },
  {
    name: 'Level 2 · The Vault Wing',
    objective: 'Three more gems, three guards. Stay in the dark.',
    map: [
      '##############################',
      '#......#........#.....#......#',
      '#.G....#...C....D..G..#..C...#',
      '#......#...C....#.....#..C...#',
      '#..##..#####.####.#####..#...#',
      '#..##....................#.#.#',
      '#......C....BB.....C.....#...#',
      '#.####.C....BB.....C..#####..#',
      '#.#..#......C.........C......#',
      '#.#..#..C......##.##....C....#',
      '#....#..C......#...#.........#',
      '#.####.........##.##....BB...#',
      '#......C....C...........BB.G.#',
      '#..C...C....C....C...........#',
      '#@.C.........................#',
      '#..C....C....C....C....E.....#',
      '#............................#',
      '##############################',
    ],
    guards: [
      { path: [[9, 6], [21, 6], [21, 11], [9, 11]], speed: 68 },
      { path: [[2, 5], [24, 5], [24, 13], [2, 13]], speed: 60 },
      { path: [[18, 2], [20, 2], [20, 8], [25, 8], [25, 15], [18, 15]], speed: 74 },
    ],
    lamps: [[11, 2], [15, 9], [5, 15], [26, 12]],
    shadows: [[11, 6, 5, 4], [23, 11, 6, 4], [1, 12, 5, 5]],
    rugs: [[8, 5, 14, 8, '#4a2358'], [1, 1, 6, 3, '#5b2340'], [17, 13, 11, 4, '#233a6b']],
  },
];

/* ---------- tiny utils ---------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 974634) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967295; }
const tileC = t => t * TILE + TILE / 2;
const fmtTime = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/* ---------- sound ---------- */
let audio = null, muted = false;
function beep(freq, dur, type, vol, when) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + (when || 0);
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* no audio, no problem */ }
}
const sfx = {
  gem() { [880, 1174, 1568].forEach((f, i) => beep(f, 0.18, 'sine', 0.11, i * 0.07)); },
  warn() { beep(660, 0.09, 'triangle', 0.07); },
  caught() { [392, 311, 233].forEach((f, i) => beep(f, 0.28, 'sawtooth', 0.07, i * 0.13)); },
  door() { beep(523, 0.2, 'triangle', 0.1); beep(784, 0.3, 'triangle', 0.1, 0.12); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => beep(f, 0.32, 'sine', 0.11, i * 0.11)); },
  step() { beep(180 + Math.random() * 40, 0.04, 'sine', 0.018); },
};

/* ---------- game state ---------- */
let state = 'title';           // title | play | caught | clear | win
let levelIdx = 0, level = null, grid = [], gems = [], exitPos = null;
let player = null, guards = [];
let score = 0, totalTime = 0, levelTime = 0, caughtCount = 0, gemsTaken = 0;
let frozen = false, shotT = 0, warnCooldown = 0, stepTimer = 0;
const keys = {};
let clickTarget = null;

function loadLevel(idx, keepScore) {
  levelIdx = idx; level = LEVELS[idx];
  grid = level.map.map(row => row.padEnd(COLS, '#').split(''));
  gems = []; gemsTaken = 0; levelTime = 0; clickTarget = null;
  const gemColors = ['#5ee7ff', '#ff7ad9', '#ffd94d'];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = grid[y][x];
    if (c === '@') { player = { x: tileC(x), y: tileC(y), r: 11, dir: -Math.PI / 2, sneak: false, moving: false }; grid[y][x] = '.'; }
    if (c === 'G') { gems.push({ x: tileC(x), y: tileC(y), taken: false, color: gemColors[gems.length % 3] }); grid[y][x] = '.'; }
    if (c === 'E') { exitPos = { x: tileC(x), y: tileC(y), tx: x, ty: y }; grid[y][x] = '.'; }
    if (c === 'D') grid[y][x] = '.';
  }
  guards = level.guards.map(g => ({
    x: tileC(g.path[0][0]), y: tileC(g.path[0][1]), r: 12,
    path: g.path.map(p => [tileC(p[0]), tileC(p[1])]),
    wp: 1 % g.path.length, speed: g.speed, dir: 0, alert: 0, pause: 0, sweep: 0,
  }));
  if (!keepScore) { /* score carries across levels */ }
  $('levelName').textContent = level.name;
  $('objective').textContent = level.objective;
  updateHud();
}

const tileAt = (x, y) => {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return '#';
  return grid[ty][tx];
};
const solidForFeet = c => c === '#' || c === 'C' || c === 'T';
const solidForSight = c => c === '#' || c === 'C';

function collide(nx, ny, r) {
  const pts = [[nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
               [nx, ny - r], [nx, ny + r], [nx - r, ny], [nx + r, ny]];
  return pts.some(p => solidForFeet(tileAt(p[0], p[1])));
}
function moveActor(a, dx, dy) {
  if (!collide(a.x + dx, a.y, a.r)) a.x += dx;
  if (!collide(a.x, a.y + dy, a.r)) a.y += dy;
}
function losClear(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by), steps = Math.ceil(d / 6);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidForSight(tileAt(ax + (bx - ax) * t, ay + (by - ay) * t))) return false;
  }
  return true;
}
function inRects(rects, x, y) {
  return rects.some(r => x >= r[0] * TILE && x < (r[0] + r[2]) * TILE && y >= r[1] * TILE && y < (r[1] + r[3]) * TILE);
}
function lightFactor(x, y) {
  let f = 1;
  if (inRects(level.shadows, x, y)) f *= 0.35;
  for (const [lx, ly] of level.lamps) if (dist(x, y, tileC(lx), tileC(ly)) < 95) f *= 1.45;
  return f;
}

/* ---------- update ---------- */
function update(dt) {
  if (state !== 'play') return;
  totalTime += dt; levelTime += dt;
  warnCooldown = Math.max(0, warnCooldown - dt);

  // player movement
  let mx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let my = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  player.sneak = !!(keys.shift);
  if (mx || my) clickTarget = null;
  else if (clickTarget) {
    const dx = clickTarget.x - player.x, dy = clickTarget.y - player.y, d = Math.hypot(dx, dy);
    if (d < 6) clickTarget = null; else { mx = dx / d; my = dy / d; }
  }
  const len = Math.hypot(mx, my);
  player.moving = len > 0;
  if (player.moving) {
    const speed = player.sneak ? 78 : 168;
    moveActor(player, mx / (len || 1) * speed * dt, my / (len || 1) * speed * dt);
    player.dir = Math.atan2(my, mx);
    stepTimer -= dt;
    if (stepTimer <= 0 && !player.sneak) { sfx.step(); stepTimer = 0.34; }
  }
  const inBush = tileAt(player.x, player.y) === 'B';

  // gems + exit
  for (const g of gems) {
    if (!g.taken && dist(player.x, player.y, g.x, g.y) < 24) {
      g.taken = true; gemsTaken++; score += 300; sfx.gem();
      if (gemsTaken === gems.length) { $('objective').textContent = 'All gems stolen — get to the glowing door!'; sfx.door(); }
      updateHud();
    }
  }
  if (gemsTaken === gems.length && dist(player.x, player.y, exitPos.x, exitPos.y) < 26) {
    score += 500 + Math.max(0, 300 - Math.floor(levelTime) * 2);
    if (levelIdx + 1 < LEVELS.length) { state = 'clear'; showClear(); }
    else { state = 'win'; sfx.win(); showWin(); }
    updateHud(); return;
  }

  // guards
  for (const g of guards) {
    // patrol
    if (g.pause > 0) {
      g.pause -= dt; g.sweep += dt;
      g.dir += Math.sin(g.sweep * 1.7) * 0.9 * dt;
    } else {
      const [tx, ty] = g.path[g.wp];
      const dx = tx - g.x, dy = ty - g.y, d = Math.hypot(dx, dy);
      if (d < 5) { g.wp = (g.wp + 1) % g.path.length; g.pause = 1.1; g.sweep = 0; }
      else {
        const sp = g.speed * (g.alert > 0.55 ? 1.35 : 1);
        moveActor(g, dx / d * sp * dt, dy / d * sp * dt);
        const want = Math.atan2(dy, dx);
        g.dir += clamp(angDiff(want, g.dir), -3.2 * dt, 3.2 * dt);
      }
    }
    // detection
    const d = dist(g.x, g.y, player.x, player.y);
    const range = 205, fov = 1.15;
    let seen = false;
    if (d < range && Math.abs(angDiff(Math.atan2(player.y - g.y, player.x - g.x), g.dir)) < fov / 2
        && losClear(g.x, g.y, player.x, player.y)) {
      seen = true;
      let rate = (1.25 - d / range) * 1.5 * lightFactor(player.x, player.y);
      if (player.sneak) rate *= 0.45;
      if (inBush) rate = d < 58 ? rate * 0.5 : 0;
      if (rate > 0) {
        const before = g.alert;
        g.alert = clamp(g.alert + rate * dt, 0, 1);
        if (before < 0.3 && g.alert >= 0.3 && warnCooldown <= 0) { sfx.warn(); warnCooldown = 1.2; }
      } else seen = false;
    }
    // hearing: running footsteps nearby
    if (!seen && player.moving && !player.sneak && d < 78 && losClear(g.x, g.y, player.x, player.y)) {
      g.alert = clamp(g.alert + 0.55 * dt, 0, 1);
      g.dir += clamp(angDiff(Math.atan2(player.y - g.y, player.x - g.x), g.dir), -2.4 * dt, 2.4 * dt);
    }
    if (!seen) g.alert = clamp(g.alert - 0.32 * dt, 0, 1);
    if (g.alert >= 1) {
      caughtCount++; score = Math.max(0, score - 150);
      state = 'caught'; sfx.caught(); showCaught(); updateHud(); return;
    }
  }
  updateHud();
}

function updateHud() {
  $('gems').innerHTML = gems.map(g =>
    `<span style="color:${g.taken ? g.color : '#5a6aa8'}">${g.taken ? '◆' : '◇'}</span>`).join('');
  $('timer').textContent = fmtTime(totalTime);
  $('score').textContent = score;
  const alert = guards.length ? Math.max(...guards.map(g => g.alert)) : 0;
  $('alertFill').style.width = (alert * 100).toFixed(0) + '%';
}

/* ---------- painting ---------- */
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function paintFloor(t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = x * TILE, py = y * TILE;
    ctx.fillStyle = (x + y) % 2 ? '#1a2350' : '#161f47';
    ctx.fillRect(px, py, TILE, TILE);
    if (hash(x, y, 7) > 0.82) { // worn speckle
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(px + 6 + hash(x, y, 8) * 18, py + 6 + hash(x, y, 9) * 18, 3, 3);
    }
  }
  for (const [rx, ry, rw, rh, col] of level.rugs) {
    const px = rx * TILE + 4, py = ry * TILE + 4, pw = rw * TILE - 8, ph = rh * TILE - 8;
    ctx.fillStyle = col; roundRect(px, py, pw, ph, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(243,216,148,0.55)'; ctx.lineWidth = 2;
    roundRect(px + 6, py + 6, pw - 12, ph - 12, 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1;
    for (let i = 1; i < rw; i++) { ctx.beginPath(); ctx.moveTo(px + i * TILE, py + 8); ctx.lineTo(px + i * TILE, py + ph - 8); ctx.stroke(); }
  }
  for (const [sx, sy, sw, sh] of level.shadows) { // deep shadow = safe
    const grad = ctx.createRadialGradient((sx + sw / 2) * TILE, (sy + sh / 2) * TILE, 10,
      (sx + sw / 2) * TILE, (sy + sh / 2) * TILE, Math.max(sw, sh) * TILE * 0.62);
    grad.addColorStop(0, 'rgba(2,4,18,0.62)'); grad.addColorStop(1, 'rgba(2,4,18,0)');
    ctx.fillStyle = grad; ctx.fillRect(sx * TILE - 30, sy * TILE - 30, sw * TILE + 60, sh * TILE + 60);
  }
}

function paintProps(t) {
  // exit door
  const unlocked = gemsTaken === gems.length;
  const ex = exitPos.tx * TILE, ey = exitPos.ty * TILE;
  ctx.save();
  if (unlocked) {
    const glow = ctx.createRadialGradient(ex + 16, ey + 16, 4, ex + 16, ey + 16, 70 + Math.sin(t * 3) * 8);
    glow.addColorStop(0, 'rgba(120,255,190,0.5)'); glow.addColorStop(1, 'rgba(120,255,190,0)');
    ctx.fillStyle = glow; ctx.fillRect(ex - 60, ey - 60, 152, 152);
  }
  ctx.fillStyle = '#3a2a18'; roundRect(ex + 3, ey - 4, 26, 38, 12); ctx.fill();
  ctx.fillStyle = unlocked ? '#7a5326' : '#5d4020'; roundRect(ex + 6, ey - 1, 20, 35, 9); ctx.fill();
  ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 2; roundRect(ex + 6, ey - 1, 20, 35, 9); ctx.stroke();
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(ex + 21, ey + 17, 2.6, 0, 7); ctx.fill();
  ctx.font = 'bold 10px Georgia'; ctx.textAlign = 'center';
  ctx.fillStyle = unlocked ? '#9dffc9' : '#cbb27a';
  ctx.fillText(unlocked ? 'EXIT →' : '🔒 EXIT', ex + 16, ey - 9);
  ctx.restore();

  // gems
  for (const g of gems) {
    if (g.taken) continue;
    const bob = Math.sin(t * 2.4 + g.x) * 3;
    const glow = ctx.createRadialGradient(g.x, g.y + bob, 2, g.x, g.y + bob, 34);
    glow.addColorStop(0, g.color + 'aa'); glow.addColorStop(1, g.color + '00');
    ctx.fillStyle = glow; ctx.fillRect(g.x - 36, g.y - 36 + bob, 72, 72);
    ctx.fillStyle = '#2c2c44'; roundRect(g.x - 13, g.y + 8, 26, 9, 3); ctx.fill(); // pedestal
    ctx.fillStyle = g.color;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y - 14 + bob); ctx.lineTo(g.x + 9, g.y - 2 + bob);
    ctx.lineTo(g.x, g.y + 11 + bob); ctx.lineTo(g.x - 9, g.y - 2 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.moveTo(g.x, g.y - 14 + bob); ctx.lineTo(g.x + 4, g.y - 3 + bob); ctx.lineTo(g.x - 4, g.y - 3 + bob); ctx.closePath(); ctx.fill();
    if (hash(Math.floor(t * 2), g.x, 3) > 0.55) { // sparkle
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
      const sx = g.x + 12, sy = g.y - 12 + bob;
      ctx.beginPath(); ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy); ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5); ctx.stroke();
    }
  }

  // crates, tables, bushes (base), lamps
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = grid[y][x], px = x * TILE, py = y * TILE;
    if (c === 'C') {
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(px + 3, py + 6, 28, 26, 4); ctx.fill();
      ctx.fillStyle = '#8a5f33'; roundRect(px + 2, py + 2, 28, 28, 4); ctx.fill();
      ctx.fillStyle = '#a3743f'; roundRect(px + 2, py + 2, 28, 10, 4); ctx.fill();
      ctx.strokeStyle = '#5d3f1f'; ctx.lineWidth = 2; roundRect(px + 2, py + 2, 28, 28, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 2, py + 2); ctx.lineTo(px + 30, py + 30);
      ctx.moveTo(px + 30, py + 2); ctx.lineTo(px + 2, py + 30); ctx.stroke();
    } else if (c === 'T') {
      ctx.fillStyle = '#4a3560'; roundRect(px + 1, py + 4, 30, 24, 5); ctx.fill();
      ctx.fillStyle = '#6b4f8a'; roundRect(px + 1, py + 4, 30, 8, 5); ctx.fill();
    } else if (c === 'B') {
      ctx.fillStyle = '#123524'; ctx.beginPath(); ctx.arc(px + 16, py + 18, 16, 0, 7); ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = hash(x * 9 + i, y, 5) * 6.28, r = 4 + hash(x, y * 9 + i, 6) * 10;
        ctx.fillStyle = i % 2 ? '#1d5c3a' : '#27754a';
        ctx.beginPath(); ctx.arc(px + 16 + Math.cos(a) * r, py + 16 + Math.sin(a) * r * 0.8, 7.5, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(190,255,210,0.5)';
      ctx.beginPath(); ctx.arc(px + 11, py + 10, 2.4, 0, 7); ctx.fill();
    }
  }
  for (const [lx, ly] of level.lamps) {
    const cx = tileC(lx), cy = tileC(ly);
    const pool = ctx.createRadialGradient(cx, cy, 6, cx, cy, 105);
    pool.addColorStop(0, 'rgba(255,205,110,0.34)'); pool.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = pool; ctx.fillRect(cx - 110, cy - 110, 220, 220);
    ctx.fillStyle = '#2c2c44'; ctx.fillRect(cx - 2, cy - 2, 4, 14);
    ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(cx, cy - 6, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff3c9'; ctx.beginPath(); ctx.arc(cx, cy - 6, 3, 0, 7); ctx.fill();
  }
}

function paintWalls() {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (grid[y][x] !== '#') continue;
    const px = x * TILE, py = y * TILE;
    const belowOpen = y + 1 < ROWS && grid[y + 1][x] !== '#';
    ctx.fillStyle = '#2a3568'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#39488c'; ctx.fillRect(px, py, TILE, 9);
    if (hash(x, y, 11) > 0.6) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(px + 4, py + 14, 24, 2); }
    if (belowOpen) {
      ctx.fillStyle = '#1c2650'; ctx.fillRect(px, py + TILE - 7, TILE, 7);
      ctx.fillStyle = '#c9a45c'; ctx.fillRect(px, py + TILE - 8, TILE, 1.6);
      // paintings & windows on some south faces
      const h = hash(x, y, 21);
      if (h > 0.68 && y > 0) {
        ctx.fillStyle = '#8a6a2f'; ctx.fillRect(px + 4, py + 3, 24, 20);
        const skies = ['#7fb2e5', '#e58a7f', '#8ae5b0', '#c99ae5'];
        ctx.fillStyle = skies[Math.floor(h * 40) % 4]; ctx.fillRect(px + 6, py + 5, 20, 16);
        ctx.fillStyle = 'rgba(20,40,30,0.8)';
        ctx.beginPath(); ctx.moveTo(px + 6, py + 21); ctx.lineTo(px + 14, py + 11); ctx.lineTo(px + 20, py + 17);
        ctx.lineTo(px + 24, py + 13); ctx.lineTo(px + 26, py + 21); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(px + 21, py + 9, 2.6, 0, 7); ctx.fill();
      } else if (h < 0.16 && y === 0) { // moonlit window on the top wall
        ctx.fillStyle = '#0e1a3d'; roundRect(px + 6, py + 4, 20, 24, 9); ctx.fill();
        ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 1.6; roundRect(px + 6, py + 4, 20, 24, 9); ctx.stroke();
        ctx.fillStyle = '#f7ecc4'; ctx.beginPath(); ctx.arc(px + 20, py + 12, 4.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#0e1a3d'; ctx.beginPath(); ctx.arc(px + 22, py + 11, 4, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(px + 10, py + 10, 1.8, 1.8); ctx.fillRect(px + 13, py + 19, 1.8, 1.8);
      }
    }
  }
}

function paintCone(g) {
  const range = 205, fov = 1.15, steps = 26;
  const alertCol = g.alert > 0.7 ? '255,59,48' : g.alert > 0.3 ? '255,150,60' : '255,220,110';
  ctx.beginPath(); ctx.moveTo(g.x, g.y);
  for (let i = 0; i <= steps; i++) {
    const a = g.dir - fov / 2 + (fov * i) / steps;
    let d = range;
    for (let s = 8; s < range; s += 7) {
      if (solidForSight(tileAt(g.x + Math.cos(a) * s, g.y + Math.sin(a) * s))) { d = s; break; }
    }
    ctx.lineTo(g.x + Math.cos(a) * d, g.y + Math.sin(a) * d);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(g.x, g.y, 10, g.x, g.y, range);
  grad.addColorStop(0, `rgba(${alertCol},${0.34 + g.alert * 0.25})`);
  grad.addColorStop(1, `rgba(${alertCol},0.03)`);
  ctx.fillStyle = grad; ctx.fill();
}

function paintGuard(g, t) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(g.x, g.y + 11, 13, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#24356e'; ctx.beginPath(); ctx.arc(g.x, g.y, 12, 0, 7); ctx.fill();      // uniform
  ctx.fillStyle = '#31468c'; ctx.beginPath(); ctx.arc(g.x, g.y - 2, 10, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8b98d'; ctx.beginPath(); ctx.arc(g.x, g.y - 3, 6.5, 0, 7); ctx.fill(); // face
  ctx.fillStyle = '#16224d'; ctx.beginPath(); ctx.arc(g.x, g.y - 5, 7, Math.PI, 0); ctx.fill(); // cap
  ctx.fillRect(g.x - 7, g.y - 6, 14, 2.4);
  ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(g.x, g.y - 8, 2, 0, 7); ctx.fill();    // cap badge
  const fx = g.x + Math.cos(g.dir) * 14, fy = g.y + Math.sin(g.dir) * 14;
  ctx.fillStyle = '#333'; ctx.beginPath(); ctx.arc(fx, fy, 4, 0, 7); ctx.fill();             // flashlight
  ctx.fillStyle = '#fff3c9'; ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 7); ctx.fill();
  if (g.alert > 0.22) {
    const bounce = Math.sin(t * 7) * 2;
    ctx.font = 'bold 20px Georgia'; ctx.textAlign = 'center';
    ctx.fillStyle = g.alert > 0.7 ? '#ff5147' : '#ffd94d';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    const mark = g.alert > 0.7 ? '!' : '?';
    ctx.strokeText(mark, g.x, g.y - 22 + bounce); ctx.fillText(mark, g.x, g.y - 22 + bounce);
    // mini alert arc
    ctx.strokeStyle = g.alert > 0.7 ? '#ff5147' : '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(g.x, g.y, 16, -Math.PI / 2, -Math.PI / 2 + g.alert * Math.PI * 2); ctx.stroke();
  }
}

function paintPlayer(t) {
  const p = player, inBush = tileAt(p.x, p.y) === 'B';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 11, 12, 5, 0, 0, 7); ctx.fill();
  if (p.sneak || inBush) {
    ctx.strokeStyle = 'rgba(140,255,200,0.55)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y, 17 + Math.sin(t * 3) * 1.5, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  const bob = p.moving ? Math.sin(t * 11) * 1.6 : 0;
  const squash = p.sneak ? 0.82 : 1;
  ctx.save(); ctx.translate(p.x, p.y + bob); ctx.scale(1, squash);
  ctx.fillStyle = '#0f4d4a'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill();          // cloak
  ctx.fillStyle = '#17706a'; ctx.beginPath(); ctx.arc(0, -2, 10, 0, 7); ctx.fill();
  ctx.fillStyle = '#0b3835'; ctx.beginPath(); ctx.arc(0, -4, 8, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); // hood
  ctx.fillStyle = '#f0c297'; ctx.beginPath(); ctx.arc(0, -3, 5.6, 0, 7); ctx.fill();        // face
  ctx.fillStyle = '#122'; ctx.fillRect(-5.6, -5.4, 11.2, 3.4);                              // mask
  ctx.fillStyle = '#fff';
  const ex = Math.cos(p.dir) * 2, ey = Math.sin(p.dir) * 1.2;
  ctx.beginPath(); ctx.arc(-2.4 + ex, -3.8 + ey, 1.25, 0, 7); ctx.arc(2.4 + ex, -3.8 + ey, 1.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#5ee7ff'; ctx.beginPath(); ctx.arc(0, 6, 2.6, 0, 7); ctx.fill();          // stolen-gem glint
  ctx.restore();
  if (inBush) { // leaves over the thief
    ctx.fillStyle = 'rgba(29,92,58,0.75)';
    for (let i = 0; i < 5; i++) {
      const a = i * 1.35 + 0.4;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 7, 6.5, 0, 7); ctx.fill();
    }
  }
}

function render(t) {
  ctx.clearRect(0, 0, W, H);
  paintFloor(t);
  paintProps(t);
  for (const g of guards) paintCone(g);
  paintWalls();
  // redraw lamp glows above walls a touch for warmth
  for (const [lx, ly] of level.lamps) {
    const cx = tileC(lx), cy = tileC(ly);
    const pool = ctx.createRadialGradient(cx, cy, 4, cx, cy, 60);
    pool.addColorStop(0, 'rgba(255,215,140,0.20)'); pool.addColorStop(1, 'rgba(255,215,140,0)');
    ctx.fillStyle = pool; ctx.fillRect(cx - 62, cy - 62, 124, 124);
  }
  const actors = [...guards.map(g => ['g', g]), ['p', player]].sort((a, b) => a[1].y - b[1].y);
  for (const [kind, a] of actors) kind === 'g' ? paintGuard(a, t) : paintPlayer(t);
  if (clickTarget && state === 'play') {
    ctx.strokeStyle = 'rgba(160,220,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(clickTarget.x, clickTarget.y, 7 + Math.sin(t * 6) * 2, 0, 7); ctx.stroke();
  }
  // night vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(3,5,20,0)'); vig.addColorStop(1, 'rgba(3,5,20,0.5)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  if (state === 'caught') { ctx.fillStyle = 'rgba(180,20,20,0.22)'; ctx.fillRect(0, 0, W, H); }
}

/* ---------- screens ---------- */
function showCard(html) { card.innerHTML = html; overlay.classList.add('show'); }
function hideCard() { overlay.classList.remove('show'); }
function showTitle() {
  state = 'title';
  showCard(`<h1>☾ MOONLIT VAULT</h1>
    <p>The mansion sleeps. Its moon-gems do not guard themselves —<br>but the night watch does.</p>
    <p class="keys"><b>WASD / arrows</b> move · hold <b>Shift</b> to sneak · click to walk there<br>
    Stay out of the flashlight cones. Bushes and shadow hide you; lamplight betrays you.<br>
    Running is loud. Steal <b>3 gems</b> per wing, then reach the glowing door.</p>
    <button id="startBtn">Begin the heist</button>`);
  $('startBtn').onclick = startGame;
}
function showCaught() {
  showCard(`<h2>🚨 Caught!</h2>
    <p>A flashlight found you in the dark. The gems go back on their pedestals…</p>
    <p class="big">Score ${score} · Times caught ${caughtCount}</p>
    <button id="retryBtn">Try the wing again</button>`);
  $('retryBtn').onclick = () => { loadLevel(levelIdx, true); state = 'play'; hideCard(); };
}
function showClear() {
  sfx.door();
  showCard(`<h2>Wing cleared! ◆◆◆</h2>
    <p>You melt into the garden with the gallery gems. One wing remains.</p>
    <p class="big">Score ${score} · Time ${fmtTime(totalTime)}</p>
    <button id="nextBtn">Into the Vault Wing</button>`);
  $('nextBtn').onclick = () => { loadLevel(levelIdx + 1, true); state = 'play'; hideCard(); };
}
function showWin() {
  const stars = caughtCount === 0 ? '★★★' : caughtCount <= 2 ? '★★☆' : '★☆☆';
  showCard(`<h1>☾ The Vault is Yours</h1>
    <p class="big" style="color:#ffd94d;font-size:34px">${stars}</p>
    <p>All six moon-gems, lifted under the guards' noses.<br>
    ${caughtCount === 0 ? 'A flawless, ghost-quiet heist.' : 'The night watch will be telling this story for years.'}</p>
    <p class="big">Final score ${score} · Time ${fmtTime(totalTime)} · Caught ${caughtCount}×</p>
    <button id="againBtn">Steal them again</button>`);
  $('againBtn').onclick = startGame;
}
function startGame() {
  score = 0; totalTime = 0; caughtCount = 0;
  loadLevel(0, false); state = 'play'; hideCard();
}

/* ---------- input ---------- */
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys[k] = true; if (e.key === 'Shift') keys.shift = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'm') muted = !muted;
  if (k === 'r' && (state === 'play' || state === 'caught')) { loadLevel(levelIdx, true); state = 'play'; hideCard(); }
  if ((k === 'enter' || k === ' ') && state !== 'play') {
    const btn = card.querySelector('button'); if (btn) btn.click();
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; if (e.key === 'Shift') keys.shift = false; });
canvas.addEventListener('pointerdown', e => {
  if (state !== 'play') return;
  const r = canvas.getBoundingClientRect();
  clickTarget = { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
});

/* ---------- screenshot staging (?shot=1..4) ---------- */
function stageShot(n) {
  frozen = true; shotT = 2.35;
  if (n === 1) {           // gallery, one gem taken, cone sweeping close
    loadLevel(0, false); score = 300; totalTime = 47; gemsTaken = 1; gems[0].taken = true;
    player.x = tileC(13); player.y = tileC(8); player.dir = 0.5; player.sneak = true;
    guards[0].x = tileC(17); guards[0].y = tileC(6); guards[0].dir = 2.55; guards[0].alert = 0.42;
    guards[1].x = tileC(24); guards[1].y = tileC(3); guards[1].dir = Math.PI; guards[1].alert = 0;
    $('objective').textContent = 'Steal the 3 moon-gems, then slip out the door.';
  } else if (n === 2) {    // hidden in the bushes, alert rising
    loadLevel(0, false); score = 600; totalTime = 96; gemsTaken = 2; gems[0].taken = gems[2].taken = true;
    player.x = tileC(3); player.y = tileC(10); player.dir = -0.6; player.sneak = true;
    guards[0].x = tileC(7); guards[0].y = tileC(9); guards[0].dir = 2.9; guards[0].alert = 0.68;
    guards[1].x = tileC(20); guards[1].y = tileC(2); guards[1].dir = 0.2; guards[1].alert = 0;
    $('objective').textContent = 'One gem left — the guard is suspicious…';
  } else if (n === 3) {    // vault wing, three guards
    loadLevel(1, false); score = 1750; totalTime = 154; gemsTaken = 1; gems[0].taken = true;
    player.x = tileC(13); player.y = tileC(7); player.dir = -1.2; player.sneak = true;
    guards[0].x = tileC(17); guards[0].y = tileC(6); guards[0].dir = 2.8; guards[0].alert = 0.35;
    guards[1].x = tileC(5); guards[1].y = tileC(13); guards[1].dir = -0.4; guards[1].alert = 0;
    guards[2].x = tileC(25); guards[2].y = tileC(10); guards[2].dir = 1.7; guards[2].alert = 0.8;
    $('objective').textContent = 'Three more gems, three guards. Stay in the dark.';
  } else {                 // title screen over the gallery
    loadLevel(0, false); score = 0; totalTime = 0;
    player.x = tileC(10); player.y = tileC(9); player.dir = -0.8;
    guards[0].x = tileC(19); guards[0].y = tileC(11); guards[0].dir = 3.4; guards[0].alert = 0;
    guards[1].x = tileC(24); guards[1].y = tileC(3); guards[1].dir = 2.6; guards[1].alert = 0;
    showTitle(); updateHud(); return;
  }
  state = 'play'; hideCard(); updateHud();
}

/* ---------- boot + loop ---------- */
loadLevel(0, false);
const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) stageShot(parseInt(shotParam, 10) || 1);
else showTitle();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!frozen) update(dt);
  render(frozen ? shotT : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
