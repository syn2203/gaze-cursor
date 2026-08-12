import { defaultActions } from './actions/default-actions.js';
import { cockroach } from './animals/cockroach.js';
import { realisticInsects } from './animals/realistic-insects.js';
import { createRegistry } from './core/registry.js';
import { wanderMotion } from './motions/wander-motion.js';
import { InsectMeshRenderer } from './renderers/insect-mesh-renderer.js';
import { tunnelScene } from './scenes/tunnel-scene.js';

export function createPetRegistry() {
  const registry = createRegistry();
  registry.motions.register('wander', wanderMotion);
  registry.renderers.register('insect-mesh', (canvas, options) => new InsectMeshRenderer(canvas, options));
  registry.scenes.register('tunnels', tunnelScene);
  for (const action of defaultActions) registry.actions.register(action.id, action);
  registry.animals.register(cockroach.id, cockroach);
  for (const insect of realisticInsects) registry.animals.register(insect.id, insect);
  return registry;
}
