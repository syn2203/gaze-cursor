import test from 'node:test';
import assert from 'node:assert/strict';
import { createPetRegistry } from '../web/bootstrap.js';
import { createRegistry, resolveAnimal } from '../web/core/registry.js';

test('cockroach dependencies and interactions resolve from the registry', () => {
  const registry = createPetRegistry();
  const resolved = resolveAnimal(registry, 'cockroach');

  assert.equal(resolved.animal.renderer.type, 'insect-mesh');
  assert.equal(resolved.animal.motion.type, 'wander');
  assert.equal(resolved.animal.scene.type, 'tunnels');
  assert.equal(resolved.animal.interactions.click, 'scare');
  assert.deepEqual(
    resolved.animal.interactions.menu.filter(Boolean),
    ['settings', 'pause', 'turbo', 'decrease-count', 'increase-count', 'reset', 'quit']
  );
  assert.equal(resolved.animal.renderer.options.deformation.legs.length, 3);
});

test('the registry exposes all realistic insect choices', () => {
  const animals = createPetRegistry().animals.values();

  assert.deepEqual(
    animals.map((animal) => animal.id),
    ['cockroach', 'ant', 'rhinoceros-beetle', 'cricket', 'ladybug', 'spider']
  );
  for (const animal of animals) {
    assert.match(animal.view.source, /\.png$/);
    assert.ok([3, 4].includes(animal.renderer.options.deformation.legs.length));
  }
  assert.equal(animals.at(-1).renderer.options.deformation.legs.length, 4);
});

test('a new animal can compose custom renderer, motion, click, and menu behavior', () => {
  const registry = createRegistry();
  const renderer = () => {};
  const motion = { create() {}, step() {}, scare() {}, advanceGait() {} };
  const scene = { create() {}, step() {} };
  const wave = { id: 'wave', label: '挥手', run() {} };
  registry.renderers.register('static', renderer);
  registry.motions.register('idle', motion);
  registry.scenes.register('demo-scene', scene);
  registry.actions.register(wave.id, wave);
  registry.animals.register('demo', {
    id: 'demo',
    renderer: { type: 'static', options: {} },
    motion: { type: 'idle', options: {}, gaitCycleDistance: 1 },
    scene: { type: 'demo-scene', options: {} },
    interactions: { click: 'wave', menu: ['wave'] }
  });

  const resolved = resolveAnimal(registry, 'demo');

  assert.equal(resolved.renderer, renderer);
  assert.equal(resolved.motion, motion);
  assert.equal(resolved.scene, scene);
});

test('registry rejects duplicate and missing components with clear errors', () => {
  const registry = createRegistry();
  registry.actions.register('pause', {});

  assert.throws(() => registry.actions.register('pause', {}), /already registered/);
  assert.throws(() => registry.animals.get('missing'), /Unknown animal/);
});
