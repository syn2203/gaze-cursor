import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTunnelState,
  refreshTunnelState,
  stepTunnelScene
} from '../web/scenes/tunnel-scene.js';
import { createMotionState } from '../web/motions/wander-motion.js';

const holes = [
  { id: 1, x: 100, y: 100, width: 80, height: 50 },
  { id: 2, x: 700, y: 500, width: 80, height: 50 }
];
const area = { x: 0, y: 0, width: 1200, height: 800 };
const petSize = { width: 200, height: 200 };

test('pet enters one hole, teleports invisibly, and exits from another', async () => {
  const state = await createTunnelState({
    invoke: async () => holes,
    now: 0,
    random: () => 0,
    options: { minInterval: 0, maxInterval: 0, hiddenDuration: 100, exitDuration: 100 }
  });
  const motion = createMotionState(40, 25, 0, () => 0);

  let result = stepTunnelScene(state, { motion, area, petSize, now: 1, random: () => 0 });
  assert.equal(state.entrance.id, 1);
  assert.equal(state.exit.id, 2);
  assert.equal(result.controlsMotion, true);

  result = stepTunnelScene(state, { motion, area, petSize, now: 2, random: () => 0 });
  assert.equal(state.mode, 'hidden');
  assert.equal(result.opacity, 0);

  stepTunnelScene(state, { motion, area, petSize, now: 103, random: () => 0 });
  assert.equal(state.mode, 'exiting');
  assert.equal(motion.x, 640);
  assert.equal(motion.y, 425);

  result = stepTunnelScene(state, { motion, area, petSize, now: 204, random: () => 0 });
  assert.equal(state.mode, 'wandering');
  assert.equal(result.scale, 1);
  assert.equal(result.active, false);
});

test('pet keeps its full size until it is close to the hole', async () => {
  const state = await createTunnelState({
    invoke: async () => holes,
    now: 0,
    random: () => 0,
    options: { minInterval: 0, maxInterval: 0, approachSpeed: 1, shrinkDistance: 52 }
  });
  const motion = createMotionState(-40, 25, 0, () => 0);

  const result = stepTunnelScene(state, { motion, area, petSize, now: 1, random: () => 0 });

  assert.equal(result.scale, 1);
  assert.equal(result.opacity, 1);
});

test('dragged hole positions update an active tunnel target', async () => {
  const state = await createTunnelState({
    invoke: async () => holes,
    now: 0,
    random: () => 0
  });
  state.entrance = holes[0];
  const movedHoles = [{ ...holes[0], x: 320 }, holes[1]];

  await refreshTunnelState(state, { invoke: async () => movedHoles });

  assert.equal(state.entrance.x, 320);
});
