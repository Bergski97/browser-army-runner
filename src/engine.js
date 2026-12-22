export const WORLD = Object.freeze({
  width: 540,
  height: 960,
  roadHalfWidth: 125,
  maxPlayerX: 88,
  startCount: 10,
  speed: 92,
  levelLength: 4000,
  maxArmy: 9999,
});

const GATE_BLUEPRINTS = [
  { z: 520, left: { type: 'add', value: 2 }, right: { type: 'add', value: 111 } },
  { z: 940, left: { type: 'multiply', value: 2 }, right: { type: 'add', value: 40 } },
  { z: 1530, left: { type: 'add', value: 111 }, right: { type: 'multiply', value: 2 } },
  { z: 1960, left: { type: 'add', value: 60 }, right: { type: 'multiply', value: 3 } },
  { z: 2670, left: { type: 'multiply', value: 2 }, right: { type: 'add', value: 150 } },
  { z: 3060, left: { type: 'add', value: 200 }, right: { type: 'multiply', value: 2 } },
];

const ENCOUNTER_BLUEPRINTS = [
  { z: 1260, x: 0, count: 70, power: 0.7, boss: false },
  { z: 2310, x: 12, count: 260, power: 0.78, boss: false },
  { z: 3530, x: 0, count: 900, power: 0.98, boss: true },
];

export function effectLabel(effect) {
  if (effect.type === 'multiply') return `×${effect.value}`;
  const sign = effect.value >= 0 ? '+' : '−';
  return `${sign}${Math.abs(effect.value)}`;
}

export function applyEffect(count, effect) {
  let next = count;
  if (effect.type === 'add') next += effect.value;
  if (effect.type === 'multiply') next *= effect.value;
  if (effect.type === 'subtract') next -= effect.value;
  return Math.max(0, Math.min(WORLD.maxArmy, next));
}

export function createInitialState() {
  return {
    status: 'running',
    time: 0,
    distance: 0,
    playerX: 0,
    targetX: 0,
    count: WORLD.startCount,
    gates: GATE_BLUEPRINTS.map((gate, index) => ({
      ...gate,
      id: `gate-${index}`,
      left: { ...gate.left },
      right: { ...gate.right },
      passed: false,
    })),
    encounters: ENCOUNTER_BLUEPRINTS.map((encounter, index) => ({
      ...encounter,
      id: `encounter-${index}`,
      maxCount: encounter.count,
      dead: false,
      cooldown: 0.25 + index * 0.08,
    })),
    bullets: [],
    effects: [],
    playerCooldown: 0.12,
    combatTargetId: null,
    currentWave: 1,
    kills: 0,
    score: 0,
  };
}

function addEffect(state, effect) {
  const duration = effect.duration ?? 0.45;
  state.effects.push({ life: duration, maxLife: duration, ...effect });
  if (state.effects.length > 140) state.effects.splice(0, state.effects.length - 140);
}

function spawnVolley(state, side, encounter) {
  const sourceCount = side === 'player' ? state.count : encounter.count;
  if (sourceCount <= 0) return;

  const shotCount = Math.max(1, Math.min(16, Math.ceil(sourceCount / 12)));
  const power = side === 'player' ? 0.72 : encounter.power;
  const damage = (sourceCount * power) / shotCount;

  for (let index = 0; index < shotCount; index += 1) {
    const spread = Math.sin(index * 91.7 + state.time * 8) * (side === 'player' ? 38 : 46);
    const fromX = side === 'player' ? state.playerX + spread : encounter.x + spread;
    const fromZ = side === 'player' ? state.distance + 42 : encounter.z - 24;
    state.bullets.push({
      side,
      targetId: side === 'player' ? encounter.id : 'player',
      x: fromX,
      z: fromZ,
      previousX: fromX,
      previousZ: fromZ - 18,
      speed: side === 'player' ? 1080 : 940,
      damage,
    });
  }

  if (state.bullets.length > 320) state.bullets.splice(0, state.bullets.length - 320);
}

function removeBullet(state, index) {
  state.bullets.splice(index, 1);
}

function updateBullets(state, dt) {
  for (let index = state.bullets.length - 1; index >= 0; index -= 1) {
    const bullet = state.bullets[index];
    const encounter = bullet.side === 'player'
      ? state.encounters.find((item) => item.id === bullet.targetId)
      : null;

    if (bullet.side === 'player' && (!encounter || encounter.dead)) {
      removeBullet(state, index);
      continue;
    }

    const targetX = bullet.side === 'player' ? encounter.x : state.playerX;
    const targetZ = bullet.side === 'player' ? encounter.z : state.distance + 24;
    const dx = targetX - bullet.x;
    const dz = targetZ - bullet.z;
    const distance = Math.hypot(dx, dz);
    const step = bullet.speed * dt;

    bullet.previousX = bullet.x;
    bullet.previousZ = bullet.z;

    if (distance <= step + 22) {
      if (bullet.side === 'player') {
        const before = encounter.count;
        encounter.count = Math.max(0, encounter.count - bullet.damage);
        state.kills += before - encounter.count;
        addEffect(state, { kind: 'hit', x: encounter.x, z: encounter.z - 12, color: '#ffd166', duration: 0.22 });

        if (encounter.count <= 0 && !encounter.dead) {
          encounter.dead = true;
          state.score += encounter.maxCount * 10;
          state.combatTargetId = null;
          addEffect(state, {
            kind: 'text',
            text: encounter.boss ? 'BOSSEN ER SLÅTT!' : 'BØLGE KNUST!',
            x: encounter.x,
            z: encounter.z,
            color: '#ffe66d',
            duration: 1.5,
          });
        }
      } else {
        state.count = Math.max(0, state.count - bullet.damage);
        addEffect(state, { kind: 'hit', x: state.playerX, z: state.distance + 20, color: '#ff6b6b', duration: 0.2 });
        if (state.count <= 0) {
          state.status = 'lost';
          state.bullets.length = 0;
          return;
        }
      }
      removeBullet(state, index);
      continue;
    }

    bullet.x += (dx / distance) * step;
    bullet.z += (dz / distance) * step;
  }
}

export function updateGame(state, dt, input = {}) {
  if (state.status !== 'running' || dt <= 0) return state;

  const step = Math.min(dt, 0.05);
  state.time += step;

  if (Number.isFinite(input.pointerX)) {
    state.targetX = Math.max(-WORLD.maxPlayerX, Math.min(WORLD.maxPlayerX, input.pointerX));
  } else {
    const steer = Math.max(-1, Math.min(1, input.steer ?? 0));
    state.targetX = Math.max(
      -WORLD.maxPlayerX,
      Math.min(WORLD.maxPlayerX, state.targetX + steer * 210 * step),
    );
  }
  state.playerX += (state.targetX - state.playerX) * Math.min(1, step * 11);

  const nextEncounter = state.encounters
    .filter((encounter) => !encounter.dead && encounter.z > state.distance - 60)
    .sort((a, b) => a.z - b.z)[0];

  let blockingEncounter = null;
  if (nextEncounter && nextEncounter.z - state.distance < 680) {
    const stopZ = nextEncounter.z - (nextEncounter.boss ? 360 : 300);
    if (state.distance < stopZ) {
      state.distance = Math.min(stopZ, state.distance + WORLD.speed * step);
    } else {
      state.distance = stopZ;
      blockingEncounter = nextEncounter;
    }
  } else {
    state.distance += WORLD.speed * step;
  }

  for (const gate of state.gates) {
    if (gate.passed || state.distance < gate.z) continue;
    const side = state.playerX < 0 ? 'left' : 'right';
    const effect = gate[side];
    gate.passed = true;
    state.count = applyEffect(state.count, effect);
    addEffect(state, {
      kind: 'text',
      text: effectLabel(effect),
      x: side === 'left' ? -72 : 72,
      z: gate.z,
      color: side === 'left' ? '#69dcff' : '#ffe66d',
      duration: 1.1,
    });
    if (state.count <= 0) {
      state.status = 'lost';
      return state;
    }
  }

  const combatTarget = blockingEncounter && !blockingEncounter.dead ? blockingEncounter : null;
  state.combatTargetId = combatTarget?.id ?? null;

  if (combatTarget) {
    state.playerCooldown -= step;
    if (state.playerCooldown <= 0) {
      spawnVolley(state, 'player', combatTarget);
      state.playerCooldown += 0.4;
    }

    for (const encounter of state.encounters) {
      if (encounter.dead || encounter.z - state.distance >= 720 || encounter.z < state.distance - 60) continue;
      encounter.cooldown -= step;
      if (encounter.cooldown <= 0) {
        spawnVolley(state, 'enemy', encounter);
        encounter.cooldown += encounter.boss ? 0.46 : 0.52;
      }
    }
  } else {
    state.playerCooldown = Math.max(state.playerCooldown, 0.12);
  }

  updateBullets(state, step);

  for (const effect of state.effects) effect.life -= step;
  state.effects = state.effects.filter((effect) => effect.life > 0);

  const defeated = state.encounters.filter((encounter) => encounter.dead).length;
  state.currentWave = Math.min(state.encounters.length, defeated + 1);

  if (state.status === 'running' && defeated === state.encounters.length && state.distance >= WORLD.levelLength) {
    state.status = 'won';
    state.score += Math.ceil(state.count) * 25;
  }

  return state;
}
