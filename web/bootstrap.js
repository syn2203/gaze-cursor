import { defaultActions } from './actions/default-actions.js';
import { cockroach } from './animals/cockroach.js';
import { createRegistry } from './core/registry.js';
import { wanderMotion } from './motions/wander-motion.js';
import { InsectMeshRenderer } from './renderers/insect-mesh-renderer.js';
import { VideoRenderer } from './renderers/video-renderer.js';

export function createPetRegistry() {
  const registry = createRegistry();
  registry.motions.register('wander', wanderMotion);
  registry.renderers.register('insect-mesh', (canvas, options) => new InsectMeshRenderer(canvas, options));
  registry.renderers.register('video', (canvas, options) => new VideoRenderer(canvas, options));
  for (const action of defaultActions) registry.actions.register(action.id, action);
  registry.animals.register(cockroach.id, cockroach);
  return registry;
}
