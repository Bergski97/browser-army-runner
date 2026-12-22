import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD,
  applyEffect,
  createInitialState,
  updateGame,
} from '../src/engine.js';

function emptyState() {
  const state = createInitialState();
  state.gates = [];
  state.encounters = [];
  return state;
}

function runUntil(state, predicate, input = {}, maxSteps = 60 * 120) {
  let steps = 0;
  while (state.status === 'running' && !predicate(state) && steps < maxSteps) {
    updateGame(state, 1 / 60, typeof input === 'function' ? input(state) : input);
    steps += 1;
  }
  return steps;
}

test('initial state contains three encounters and six gates', () => {
  const state = createInitialState();
  assert.equal(state.status, 'running');
  assert.equal(state.count, WORLD.startCount);
  assert.equal(state.gates.length, 6);
  assert.equal(state.encounters.length, 3);
  assert.equal(state.encounters.at(-1).boss, true);
});

test('army effects add, multiply, subtract and clamp', () => {
  assert.equal(applyEffect(10, { type: 'add', value: 111 }), 121);
  assert.equal(applyEffect(10, { type: 'multiply', value: 3 }), 30);
  assert.equal(applyEffect(10, { type: 'subtract', value: 4 }), 6);
  assert.equal(applyEffect(2, { type: 'subtract', value: 4 }), 0);
  assert.equal(applyEffect(9998, { type: 'add', value: 20 }), WORLD.maxArmy);
});

test('a gate applies only once and uses the chosen side', () => {
  const state = emptyState();
  state.gates = [{
    id: 'test-gate',
    z: 100,
    left: { type: 'add', value: 2 },
    right: { type: 'add', value: 111 },
    passed: false,
  }];
  state.distance = 99;
  state.playerX = -80;
  state.targetX = -80;

  updateGame(state, 0.02, { pointerX: -80 });
  assert.equal(state.gates[0].passed, true);
  assert.equal(state.count, 12);

  updateGame(state, 0.02, { pointerX: -80 });
  assert.equal(state.count, 12);
});

test('steering is clamped to the road', () => {
  const state = emptyState();
  for (let index = 0; index < 100; index += 1) updateGame(state, 0.05, { steer: 1 });
  assert.equal(state.targetX, WORLD.maxPlayerX);
  assert.ok(state.playerX <= WORLD.maxPlayerX);

  updateGame(state, 0.05, { pointerX: -10000 });
  assert.equal(state.targetX, -WORLD.maxPlayerX);
});

test('paused games do not advance', () => {
  const state = emptyState();
  state.status = 'paused';
  const distance = state.distance;
  const time = state.time;
  updateGame(state, 1, { steer: 1 });
  assert.equal(state.distance, distance);
  assert.equal(state.time, time);
});

test('a stronger army defeats an encounter', () => {
  const state = emptyState();
  state.count = 120;
  state.distance = 200;
  state.encounters = [{
    id: 'test-enemy', z: 500, x: 0, count: 20, maxCount: 20,
    power: 0.2, boss: false, dead: false, cooldown: 0.1,
  }];

  runUntil(state, (current) => current.encounters[0].dead);
  assert.equal(state.encounters[0].dead, true);
  assert.equal(state.status, 'running');
  assert.ok(state.count > 0);
  assert.ok(Math.abs(state.kills - 20) < 0.0001);
});

test('an overwhelming enemy defeats the player', () => {
  const state = emptyState();
  state.count = 5;
  state.distance = 200;
  state.encounters = [{
    id: 'test-enemy', z: 500, x: 0, count: 200, maxCount: 200,
    power: 1.5, boss: false, dead: false, cooldown: 0.1,
  }];

  runUntil(state, (current) => current.status === 'lost');
  assert.equal(state.status, 'lost');
  assert.equal(state.count, 0);
});

test('the full level is winnable with good gate choices', () => {
  const state = createInitialState();
  runUntil(state, (current) => current.status === 'won', (current) => {
    const gate = current.gates.find((item) => !item.passed);
    if (!gate) return { pointerX: 0 };
    const left = applyEffect(current.count, gate.left);
    const right = applyEffect(current.count, gate.right);
    return { pointerX: left > right ? -WORLD.maxPlayerX : WORLD.maxPlayerX };
  }, 60 * 120);

  assert.equal(state.status, 'won');
  assert.ok(state.encounters.every((encounter) => encounter.dead));
  assert.ok(state.count > 0);
  assert.ok(state.distance >= WORLD.levelLength);
});

test('consistently choosing the weak opening gate loses the level', () => {
  const state = createInitialState();
  runUntil(state, (current) => current.status === 'lost', { pointerX: -WORLD.maxPlayerX }, 60 * 60);
  assert.equal(state.status, 'lost');
  assert.equal(state.encounters[0].dead, false);
});
