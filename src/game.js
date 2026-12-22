import { WORLD, createInitialState, effectLabel, updateGame } from './engine.js';

const canvas = document.querySelector('#game-canvas');
const ctx = canvas.getContext('2d');
const ui = {
  armyCount: document.querySelector('#army-count'),
  waveLabel: document.querySelector('#wave-label'),
  enemyLabel: document.querySelector('#enemy-label'),
  progressFill: document.querySelector('#progress-fill'),
  bottomHint: document.querySelector('#bottom-hint'),
  startScreen: document.querySelector('#start-screen'),
  pauseScreen: document.querySelector('#pause-screen'),
  endScreen: document.querySelector('#end-screen'),
  endEyebrow: document.querySelector('#end-eyebrow'),
  endTitle: document.querySelector('#end-title'),
  endMessage: document.querySelector('#end-message'),
  statSoldiers: document.querySelector('#stat-soldiers'),
  statKills: document.querySelector('#stat-kills'),
  statScore: document.querySelector('#stat-score'),
  pauseButton: document.querySelector('#pause-button'),
  soundButton: document.querySelector('#sound-button'),
};

const input = { steer: 0, pointerX: null };
const pressedKeys = new Set();
let state = createInitialState();
state.status = 'ready';
let activePointer = null;
let lastFrame = performance.now();
let accumulator = 0;
let endShown = false;
let previousPassedGates = 0;
let previousDefeated = 0;
let lastShotSound = -1;
let soundEnabled = true;
let audioContext = null;

const formatNumber = (value) => Math.max(0, Math.ceil(value)).toLocaleString('nb-NO');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(rect.width * ratio));
  const height = Math.max(1, Math.round(rect.height * ratio));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function project(x, z) {
  const depth = z - (state.distance - 320);
  const safeDepth = Math.max(80, depth);
  return {
    x: WORLD.width / 2 + (x * 600) / safeDepth,
    y: 180 + 198000 / safeDepth,
    scale: 600 / safeDepth,
    depth,
  };
}

function polygon(points, fill, stroke = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index].x, points[index].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function roundedRectPath(x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, '#58b9e8');
  sky.addColorStop(0.65, '#b9e9f4');
  sky.addColorStop(1, '#e9f5ec');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD.width, 390);

  ctx.fillStyle = '#fff4cf88';
  ctx.beginPath();
  ctx.arc(425, 105, 46, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff55';
  for (const cloud of [[85, 105, 1], [350, 155, 0.7], [185, 62, 0.55]]) {
    ctx.beginPath();
    ctx.ellipse(cloud[0], cloud[1], 55 * cloud[2], 13 * cloud[2], 0, 0, Math.PI * 2);
    ctx.ellipse(cloud[0] + 35 * cloud[2], cloud[1] - 8 * cloud[2], 35 * cloud[2], 15 * cloud[2], 0, 0, Math.PI * 2);
    ctx.fill();
  }

  polygon([{ x: 0, y: 245 }, { x: 85, y: 178 }, { x: 155, y: 245 }], '#6c9fa8');
  polygon([{ x: 380, y: 245 }, { x: 475, y: 165 }, { x: 540, y: 245 }], '#6b98a4');

  const water = ctx.createLinearGradient(0, 210, 0, WORLD.height);
  water.addColorStop(0, '#3ba9c7');
  water.addColorStop(1, '#07538f');
  ctx.fillStyle = water;
  ctx.fillRect(0, 220, WORLD.width, WORLD.height - 220);

  ctx.strokeStyle = '#b9f2ff35';
  ctx.lineWidth = 2;
  for (let index = 0; index < 13; index += 1) {
    const y = 245 + index * index * 4.2;
    ctx.beginPath();
    ctx.moveTo((index * 67) % 170, y);
    ctx.lineTo(45 + ((index * 67) % 170), y);
    ctx.moveTo(360 + ((index * 43) % 150), y + 9);
    ctx.lineTo(410 + ((index * 43) % 150), y + 9);
    ctx.stroke();
  }
}

function drawBridge() {
  const cameraZ = state.distance - 320;
  const nearZ = cameraZ + 225;
  const farZ = cameraZ + 2400;
  const nearLeft = project(-WORLD.roadHalfWidth, nearZ);
  const nearRight = project(WORLD.roadHalfWidth, nearZ);
  const farLeft = project(-WORLD.roadHalfWidth, farZ);
  const farRight = project(WORLD.roadHalfWidth, farZ);

  polygon([
    project(-158, farZ), project(-125, farZ), project(-125, nearZ), project(-158, nearZ),
  ], '#a94f62');
  polygon([
    project(125, farZ), project(158, farZ), project(158, nearZ), project(125, nearZ),
  ], '#a94f62');
  polygon([farLeft, farRight, nearRight, nearLeft], '#b9b8c7', '#d9d8df', 2);

  const shoulder = ctx.createLinearGradient(0, 250, 0, WORLD.height);
  shoulder.addColorStop(0, '#ffffff0c');
  shoulder.addColorStop(1, '#5c557918');
  polygon([farLeft, farRight, nearRight, nearLeft], shoulder);

  const firstSeam = Math.floor(cameraZ / 85) * 85;
  for (let z = firstSeam; z < farZ; z += 85) {
    if (z < nearZ) continue;
    const left = project(-122, z);
    const right = project(122, z);
    ctx.strokeStyle = `rgba(70, 65, 88, ${clamp(0.2 - left.depth / 18000, 0.025, 0.16)})`;
    ctx.lineWidth = clamp(left.scale * 1.2, 0.5, 2);
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f7f2df38';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 18]);
  const dashNear = project(0, nearZ);
  const dashFar = project(0, farZ);
  ctx.beginPath();
  ctx.moveTo(dashNear.x, dashNear.y);
  ctx.lineTo(dashFar.x, dashFar.y);
  ctx.stroke();
  ctx.setLineDash([]);

  const firstTower = Math.floor(cameraZ / 850) * 850;
  for (let z = firstTower + 850; z < farZ; z += 850) {
    if (z < nearZ + 80) continue;
    const left = project(-170, z);
    const right = project(170, z);
    const scale = left.scale;
    const height = 175 * scale;
    const width = 30 * scale;
    const beamY = left.y - height * 0.82;
    const gradient = ctx.createLinearGradient(left.x - width, 0, left.x + width, 0);
    gradient.addColorStop(0, '#78364a');
    gradient.addColorStop(0.45, '#d46b78');
    gradient.addColorStop(1, '#74334a');
    ctx.fillStyle = gradient;
    ctx.fillRect(left.x - width / 2, beamY, width, height);
    ctx.fillRect(right.x - width / 2, beamY, width, height);
    ctx.fillStyle = '#e08a8d';
    ctx.fillRect(left.x - width * 0.65, beamY, width * 1.3, 8 * scale);
    ctx.fillRect(right.x - width * 0.65, beamY, width * 1.3, 8 * scale);
    ctx.fillStyle = '#763449';
    ctx.fillRect(left.x, beamY, right.x - left.x, 15 * scale);
    ctx.fillStyle = '#d77a83';
    ctx.fillRect(left.x, beamY, right.x - left.x, 4 * scale);
  }

  for (const side of [-1, 1]) {
    const posts = [];
    const firstPost = Math.floor(cameraZ / 65) * 65;
    for (let z = firstPost; z < cameraZ + 1900; z += 65) {
      if (z < nearZ) continue;
      const point = project(side * 148, z);
      posts.push({ point, z });
    }
    posts.sort((a, b) => b.z - a.z);
    ctx.strokeStyle = '#3b3c4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    posts.forEach(({ point }, index) => {
      const topY = point.y - 30 * point.scale;
      if (index === 0) ctx.moveTo(point.x, topY);
      else ctx.lineTo(point.x, topY);
    });
    ctx.stroke();
    ctx.strokeStyle = '#e08a95';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    posts.forEach(({ point }, index) => {
      const topY = point.y - 33 * point.scale;
      if (index === 0) ctx.moveTo(point.x, topY);
      else ctx.lineTo(point.x, topY);
    });
    ctx.stroke();
    for (const { point } of posts) {
      const height = 34 * point.scale;
      ctx.strokeStyle = '#414253';
      ctx.lineWidth = clamp(4 * point.scale, 0.7, 4);
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(point.x, point.y - height);
      ctx.stroke();
    }
  }
}

function drawGate(gate) {
  for (const side of ['left', 'right']) {
    const worldX = side === 'left' ? -72 : 72;
    const point = project(worldX, gate.z);
    if (point.depth < 215 || point.depth > 2300) continue;
    const scale = point.scale;
    const width = 92 * scale;
    const baseHeight = 13 * scale;
    const postHeight = 88 * scale;
    const signHeight = 43 * scale;
    const color = side === 'left' ? '#238fe0' : '#e5ad28';
    const light = side === 'left' ? '#75dcff' : '#ffe685';

    ctx.save();
    ctx.globalAlpha = clamp((2300 - point.depth) / 450, 0, 1);
    ctx.fillStyle = '#252a38';
    ctx.fillRect(point.x - width * 0.58, point.y - baseHeight, width * 1.16, baseHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(point.x - width * 0.58, point.y - baseHeight, width * 1.16, baseHeight);
    ctx.clip();
    ctx.strokeStyle = '#f7cf4a';
    ctx.lineWidth = Math.max(1, 5 * scale);
    for (let stripe = -width; stripe < width * 1.5; stripe += 15 * scale) {
      ctx.beginPath();
      ctx.moveTo(point.x + stripe, point.y);
      ctx.lineTo(point.x + stripe + baseHeight, point.y - baseHeight);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#3b4050';
    ctx.fillRect(point.x - width / 2, point.y - postHeight, Math.max(1, 7 * scale), postHeight);
    ctx.fillRect(point.x + width / 2 - Math.max(1, 7 * scale), point.y - postHeight, Math.max(1, 7 * scale), postHeight);

    const signY = point.y - postHeight - signHeight * 0.25;
    const gradient = ctx.createLinearGradient(0, signY, 0, signY + signHeight);
    gradient.addColorStop(0, light);
    gradient.addColorStop(0.25, color);
    gradient.addColorStop(1, side === 'left' ? '#1761b5' : '#a86d13');
    roundedRectPath(point.x - width / 2, signY, width, signHeight, 5 * scale);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = '#e9fbff';
    ctx.lineWidth = Math.max(0.6, 2 * scale);
    ctx.stroke();

    const fontSize = Math.max(7, 26 * scale);
    ctx.font = `900 ${fontSize}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1, 3.5 * scale);
    ctx.strokeStyle = '#17324d';
    ctx.strokeText(effectLabel(gate[side]), point.x, signY + signHeight * 0.53, width * 0.9);
    ctx.fillStyle = '#fff';
    ctx.fillText(effectLabel(gate[side]), point.x, signY + signHeight * 0.53, width * 0.9);
    ctx.restore();
  }
}

function armyPositions(count, centerX, centerZ, team) {
  const limit = team === 'player' ? 100 : 110;
  const visible = Math.min(limit, Math.ceil(count));
  const columns = Math.min(10, Math.max(2, Math.ceil(Math.sqrt(visible * 1.25))));
  const positions = [];
  for (let index = 0; index < visible; index += 1) {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const itemsInRow = Math.min(columns, visible - row * columns);
    const spacing = team === 'player' ? 12 : 13;
    const x = centerX + (column - (itemsInRow - 1) / 2) * spacing + (row % 2) * 2;
    const z = team === 'player' ? centerZ + 66 - row * 11 : centerZ - 12 + row * 10;
    positions.push({ x, z, index });
  }
  return positions;
}

function drawSoldier(position, team) {
  const point = project(position.x, position.z);
  if (point.depth < 185 || point.depth > 2300 || point.y < -40 || point.y > 1040) return;
  const scale = Math.max(0.16, point.scale);
  const bob = Math.sin(state.time * 9 + position.index * 1.73) * 1.2 * scale;
  const player = team === 'player';
  const body = player ? '#168cf2' : '#c93349';
  const light = player ? '#63e6ff' : '#ff7180';
  const dark = player ? '#07529d' : '#741d35';

  ctx.fillStyle = '#15203335';
  ctx.beginPath();
  ctx.ellipse(point.x, point.y + 2 * scale, 7 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(point.x, point.y + bob);
  ctx.scale(scale, scale);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-2.5, -5);
  ctx.lineTo(-3, 1);
  ctx.moveTo(2.5, -5);
  ctx.lineTo(3, 1);
  ctx.stroke();

  roundedRectPath(-4.5, -14, 9, 10, 2.5);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.fillStyle = light;
  ctx.fillRect(-3.5, -13, 2, 7);

  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(0, -17, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(-0.8, -18, 3.2, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9f8ff';
  ctx.fillRect(player ? 0 : -2.5, -17, 2.5, 1);

  ctx.strokeStyle = '#202a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, -10);
  ctx.lineTo(player ? 3 : 5, player ? -23 : 1);
  ctx.stroke();
  ctx.strokeStyle = '#a9c4d4';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(4, -11);
  ctx.lineTo(player ? 3 : 5, player ? -22 : 0);
  ctx.stroke();

  const firing = player
    ? state.combatTargetId !== null
    : state.encounters.some((encounter) => !encounter.dead && Math.abs(encounter.x - position.x) < 80 && state.combatTargetId === encounter.id);
  if (firing && Math.sin(state.time * 28 + position.index) > 0.25) {
    ctx.fillStyle = player ? '#e8ffff' : '#ffd27a';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(player ? 3 : 5, player ? -24 : 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBoss(encounter) {
  const point = project(encounter.x, encounter.z + 24);
  if (point.depth < 200 || point.depth > 2200) return;
  const scale = point.scale * 1.75;
  const pulse = 0.75 + Math.sin(state.time * 5) * 0.25;

  ctx.fillStyle = '#180d1c55';
  ctx.beginPath();
  ctx.ellipse(point.x, point.y + 4 * scale, 38 * scale, 10 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#641d35';
  roundedRectPath(-23, -35, 17, 36, 5);
  ctx.fill();
  roundedRectPath(6, -35, 17, 36, 5);
  ctx.fill();
  ctx.fillStyle = '#a92e45';
  roundedRectPath(-25, -76, 50, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#e14b59';
  polygon([{ x: -20, y: -72 }, { x: 18, y: -72 }, { x: 12, y: -38 }, { x: -13, y: -38 }], '#d93c50');
  ctx.fillStyle = '#751d36';
  ctx.beginPath();
  ctx.arc(-29, -66, 15, 0, Math.PI * 2);
  ctx.arc(29, -66, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f05a64';
  ctx.beginPath();
  ctx.arc(-31, -69, 10, 0, Math.PI * 2);
  ctx.arc(31, -69, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4b2133';
  roundedRectPath(-15, -94, 30, 24, 8);
  ctx.fill();
  ctx.fillStyle = '#ff4b55';
  ctx.shadowColor = '#ff3344';
  ctx.shadowBlur = 12 * pulse;
  ctx.fillRect(-10, -85, 7, 3);
  ctx.fillRect(3, -85, 7, 3);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3b2333';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(34, -59);
  ctx.lineTo(46, -28);
  ctx.stroke();
  ctx.strokeStyle = '#b7c4ce';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(42, -35);
  ctx.lineTo(48, -4);
  ctx.stroke();
  ctx.fillStyle = '#ffcf67';
  ctx.beginPath();
  ctx.arc(0, -54, 5 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWorld() {
  const items = [];
  for (const gate of state.gates) {
    if (!gate.passed) items.push({ z: gate.z, draw: () => drawGate(gate) });
  }
  for (const encounter of state.encounters) {
    if (encounter.dead) continue;
    for (const position of armyPositions(encounter.count, encounter.x, encounter.z, 'enemy')) {
      items.push({ z: position.z, draw: () => drawSoldier(position, 'enemy') });
    }
    if (encounter.boss) items.push({ z: encounter.z + 24, draw: () => drawBoss(encounter) });
  }
  for (const position of armyPositions(state.count, state.playerX, state.distance, 'player')) {
    items.push({ z: position.z, draw: () => drawSoldier(position, 'player') });
  }
  items.sort((a, b) => b.z - a.z);
  for (const item of items) item.draw();
}

function drawBullets() {
  ctx.save();
  ctx.lineCap = 'round';
  for (const bullet of state.bullets) {
    const from = project(bullet.previousX, bullet.previousZ);
    const to = project(bullet.x, bullet.z);
    if (from.depth < 180 || to.depth < 180 || from.depth > 2400 || to.depth > 2400) continue;
    const player = bullet.side === 'player';
    ctx.strokeStyle = player ? '#e5ffff' : '#ffc06a';
    ctx.shadowColor = player ? '#36dfff' : '#ff653d';
    ctx.shadowBlur = player ? 8 : 6;
    ctx.lineWidth = player ? 1.8 : 1.5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects() {
  for (const effect of state.effects) {
    const point = project(effect.x, effect.z);
    if (point.depth < 170 || point.depth > 2400) continue;
    const progress = 1 - effect.life / effect.maxLife;
    ctx.save();
    ctx.globalAlpha = clamp(effect.life / effect.maxLife, 0, 1);
    if (effect.kind === 'hit') {
      ctx.fillStyle = effect.color;
      ctx.shadowColor = effect.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(point.x, point.y, (4 + progress * 18) * Math.max(0.4, point.scale), 0, Math.PI * 2);
      ctx.fill();
    } else if (effect.kind === 'text') {
      const y = point.y - progress * 58;
      ctx.font = '900 24px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#15213b';
      ctx.strokeText(effect.text, point.x, y);
      ctx.fillStyle = effect.color;
      ctx.fillText(effect.text, point.x, y);
    }
    ctx.restore();
  }
}

function drawEncounterHuds() {
  for (const encounter of state.encounters) {
    if (encounter.dead) continue;
    const point = project(encounter.x, encounter.z + 80);
    if (point.depth < 260 || point.depth > 1150) continue;
    const scale = Math.max(0.65, point.scale);
    const width = (encounter.boss ? 148 : 102) * scale;
    const height = 39 * scale;
    const y = point.y - (encounter.boss ? 185 : 72) * point.scale;
    const x = point.x - width / 2;

    ctx.save();
    roundedRectPath(x, y, width, height, 6 * scale);
    ctx.fillStyle = '#251a2de8';
    ctx.fill();
    ctx.strokeStyle = encounter.boss ? '#ffcf67' : '#ff7b88';
    ctx.lineWidth = 2 * scale;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = encounter.boss ? '#ffe083' : '#ffb0b8';
    ctx.font = `800 ${8 * scale}px Arial, sans-serif`;
    ctx.fillText(encounter.boss ? 'BOSS' : 'FIENDER', point.x, y + 9 * scale);
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${21 * scale}px Arial, sans-serif`;
    ctx.fillText(formatNumber(encounter.count), point.x, y + 26 * scale);

    const barY = y + height + 7 * scale;
    roundedRectPath(x, barY, width, 7 * scale, 4 * scale);
    ctx.fillStyle = '#160f1dcc';
    ctx.fill();
    const healthWidth = width * clamp(encounter.count / encounter.maxCount, 0, 1);
    if (healthWidth > 0) {
      roundedRectPath(x, barY, healthWidth, 7 * scale, 4 * scale);
      ctx.fillStyle = encounter.boss ? '#ffc95c' : '#f04f64';
      ctx.fill();
    }
    ctx.restore();
  }
}

function render() {
  ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
  ctx.clearRect(0, 0, WORLD.width, WORLD.height);
  drawBackground();
  drawBridge();
  drawWorld();
  drawBullets();
  drawEffects();
  drawEncounterHuds();
}

function ensureAudio() {
  if (!soundEnabled) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  if (!audioContext) audioContext = new AudioContextClass();
  if (audioContext.state === 'suspended') audioContext.resume();
}

function playTone(frequency, duration, type = 'sine', volume = 0.025, delay = 0) {
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;
  const start = audioContext.currentTime + delay;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function updateAudio() {
  const passedGates = state.gates.filter((gate) => gate.passed).length;
  if (passedGates > previousPassedGates) {
    playTone(520, 0.12, 'square', 0.025);
    playTone(780, 0.18, 'square', 0.02, 0.08);
  }
  previousPassedGates = passedGates;

  const defeated = state.encounters.filter((encounter) => encounter.dead).length;
  if (defeated > previousDefeated) {
    playTone(130, 0.35, 'sawtooth', 0.045);
    playTone(260, 0.25, 'square', 0.025, 0.12);
  }
  previousDefeated = defeated;

  if (state.bullets.length > 0 && state.time - lastShotSound > 0.11) {
    playTone(190 + Math.sin(state.time * 20) * 35, 0.035, 'square', 0.007);
    lastShotSound = state.time;
  }
}

function updateUi() {
  ui.armyCount.textContent = formatNumber(state.count);
  const defeated = state.encounters.filter((encounter) => encounter.dead).length;
  ui.waveLabel.textContent = defeated === state.encounters.length
    ? 'BROEN ER SIKRET'
    : `BØLGE ${state.currentWave} / ${state.encounters.length}`;
  const target = state.encounters.find((encounter) => encounter.id === state.combatTargetId && !encounter.dead);
  ui.enemyLabel.textContent = target
    ? `${target.boss ? 'BOSS' : 'FIENDER'}: ${formatNumber(target.count)}`
    : 'VELG NESTE PORT';
  ui.enemyLabel.classList.toggle('combat', Boolean(target));
  ui.progressFill.style.width = `${clamp((state.distance / WORLD.levelLength) * 100, 0, 100)}%`;
  ui.bottomHint.classList.toggle('hidden', state.status !== 'running');
  ui.bottomHint.textContent = target ? 'Hæren skyter automatisk' : 'Dra for å styre • A/D eller ←/→';
  ui.pauseButton.textContent = state.status === 'paused' ? '▶' : 'Ⅱ';
  ui.pauseButton.setAttribute('aria-label', state.status === 'paused' ? 'Fortsett' : 'Pause');

  if ((state.status === 'won' || state.status === 'lost') && !endShown) showEndScreen();
}

function showEndScreen() {
  endShown = true;
  const won = state.status === 'won';
  ui.endScreen.classList.toggle('defeat', !won);
  ui.endEyebrow.textContent = won ? 'OPPDRAG FULLFØRT' : 'OPPDRAG MISLYKKET';
  ui.endTitle.textContent = won ? 'SEIER!' : 'HÆREN FALT';
  ui.endMessage.textContent = won
    ? 'Broen er trygg. Godt kjempet, sjef!'
    : 'Velg portene med omhu og bygg en større hær neste gang.';
  ui.statSoldiers.textContent = formatNumber(state.count);
  ui.statKills.textContent = formatNumber(state.kills);
  ui.statScore.textContent = formatNumber(state.score);
  ui.endScreen.classList.remove('hidden');
  if (won) {
    playTone(523, 0.2, 'square', 0.03);
    playTone(659, 0.2, 'square', 0.03, 0.16);
    playTone(784, 0.4, 'square', 0.03, 0.32);
  } else {
    playTone(180, 0.45, 'sawtooth', 0.035);
  }
}

function startGame() {
  ensureAudio();
  state = createInitialState();
  input.pointerX = null;
  input.steer = 0;
  pressedKeys.clear();
  activePointer = null;
  accumulator = 0;
  endShown = false;
  previousPassedGates = 0;
  previousDefeated = 0;
  lastShotSound = -1;
  ui.startScreen.classList.add('hidden');
  ui.pauseScreen.classList.add('hidden');
  ui.endScreen.classList.add('hidden');
  lastFrame = performance.now();
  playTone(440, 0.1, 'square', 0.025);
  playTone(660, 0.16, 'square', 0.025, 0.08);
}

function togglePause() {
  if (state.status === 'running') {
    state.status = 'paused';
    ui.pauseScreen.classList.remove('hidden');
  } else if (state.status === 'paused') {
    ensureAudio();
    state.status = 'running';
    ui.pauseScreen.classList.add('hidden');
    lastFrame = performance.now();
    accumulator = 0;
  }
}

function updateSteer() {
  const left = pressedKeys.has('arrowleft') || pressedKeys.has('a');
  const right = pressedKeys.has('arrowright') || pressedKeys.has('d');
  input.steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (input.steer !== 0) input.pointerX = null;
}

function setPointer(event) {
  if (state.status !== 'running') return;
  const rect = canvas.getBoundingClientRect();
  const screenX = ((event.clientX - rect.left) / rect.width) * WORLD.width;
  input.pointerX = (screenX - WORLD.width / 2) * (320 / 600);
}

document.querySelector('#start-button').addEventListener('click', startGame);
document.querySelector('#restart-button').addEventListener('click', startGame);
document.querySelector('#restart-from-pause').addEventListener('click', startGame);
document.querySelector('#resume-button').addEventListener('click', togglePause);
ui.pauseButton.addEventListener('click', togglePause);
ui.soundButton.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (soundEnabled) ensureAudio();
  ui.soundButton.textContent = soundEnabled ? '♪' : '×';
  ui.soundButton.setAttribute('aria-pressed', String(soundEnabled));
  ui.soundButton.setAttribute('aria-label', soundEnabled ? 'Slå lyd av' : 'Slå lyd på');
});

canvas.addEventListener('pointerdown', (event) => {
  activePointer = event.pointerId;
  canvas.setPointerCapture(event.pointerId);
  setPointer(event);
});
canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId === activePointer) setPointer(event);
});
canvas.addEventListener('pointerup', (event) => {
  if (event.pointerId === activePointer) activePointer = null;
});
canvas.addEventListener('pointercancel', () => {
  activePointer = null;
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'a', 'd'].includes(key)) {
    pressedKeys.add(key);
    updateSteer();
    event.preventDefault();
  }
  if (key === 'p') {
    togglePause();
    event.preventDefault();
  }
  if (key === 'enter' && ['ready', 'won', 'lost'].includes(state.status)) {
    startGame();
    event.preventDefault();
  }
});
window.addEventListener('keyup', (event) => {
  pressedKeys.delete(event.key.toLowerCase());
  updateSteer();
});
window.addEventListener('blur', () => {
  pressedKeys.clear();
  updateSteer();
  activePointer = null;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.status === 'running') togglePause();
});

new ResizeObserver(resizeCanvas).observe(canvas);
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function frame(now) {
  const elapsed = clamp((now - lastFrame) / 1000, 0, 0.1);
  lastFrame = now;

  if (state.status === 'running') {
    accumulator += elapsed;
    let iterations = 0;
    while (accumulator >= 1 / 60 && iterations < 6) {
      updateGame(state, 1 / 60, input);
      accumulator -= 1 / 60;
      iterations += 1;
    }
    updateAudio();
  } else {
    accumulator = 0;
    if (state.status === 'ready') state.time += elapsed * 0.35;
  }

  render();
  updateUi();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
