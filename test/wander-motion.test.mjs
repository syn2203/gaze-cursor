import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGait,
  createMotionState,
  scare,
  stepMotion
} from '../web/motions/wander-motion.js';

test('pet stays inside the work area and steers away from the right edge', () => {
  const state = createMotionState(99, 20, 0);
  Object.assign(state, { dx: 1, dy: 0, nextTurnAt: 999999, wanderTarget: 0 });
  const area = { x: 0, y: 0, width: 120, height: 100 };
  const size = { width: 20, height: 20 };

  stepMotion(state, area, size, 1000, () => 0.5);

  assert.equal(state.x, 100);
  assert.ok(state.speed <= 50, 'hitting the wall should slow the pet down');

  let turnedAway = false;
  for (let index = 0; index < 120; index += 1) {
    stepMotion(state, area, size, 1000 + (index + 1) * 33, () => 0.5);
    assert.ok(state.x <= area.x + area.width - size.width + 1e-9, 'pet never leaves the area');
    if (state.dx < -0.05) {
      turnedAway = true;
      break;
    }
  }
  assert.ok(turnedAway, 'pet should smoothly steer away from the right edge');
});

test('paused pet does not move', () => {
  const state = createMotionState(10, 10, 0);
  state.paused = true;

  stepMotion(state, { x: 0, y: 0, width: 500, height: 500 }, { width: 20, height: 20 }, 1000);

  assert.equal(state.x, 10);
  assert.equal(state.y, 10);
});

test('motion options are supplied by the animal definition', () => {
  const state = createMotionState(0, 0, 0, () => 0, { normalSpeed: 40, scaredSpeed: 200 });

  assert.equal(state.speed, 40);
  scare(state, 1000, () => 0.5);
  assert.equal(state.speedTarget, 200);
});

test('scare wakes the pet and starts a temporary boost', () => {
  const state = createMotionState(0, 0, 0);
  state.paused = true;

  scare(state, 1000, () => 0.5);

  assert.equal(state.paused, false);
  assert.equal(state.boostUntil, 2400);
});

test('gait phase advances by traveled distance and stops without movement', () => {
  const state = createMotionState(0, 0, 0, () => 0);

  assert.equal(advanceGait(state, 16, 64), Math.PI / 2);
  assert.equal(advanceGait(state, 0, 64), Math.PI / 2);
  assert.equal(advanceGait(state, 48, 64), Math.PI * 2);
});
