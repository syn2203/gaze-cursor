function createCollection(label) {
  const items = new Map();

  return {
    register(id, value) {
      if (!id || !value) throw new Error(`${label} registration requires an id and value`);
      if (items.has(id)) throw new Error(`${label} "${id}" is already registered`);
      items.set(id, value);
      return value;
    },

    get(id) {
      const value = items.get(id);
      if (!value) throw new Error(`Unknown ${label}: "${id}"`);
      return value;
    },

    has(id) {
      return items.has(id);
    },

    values() {
      return [...items.values()];
    }
  };
}

export function createRegistry() {
  return {
    animals: createCollection('animal'),
    actions: createCollection('action'),
    motions: createCollection('motion'),
    renderers: createCollection('renderer'),
    scenes: createCollection('scene')
  };
}

export function resolveAnimal(registry, animalId) {
  const animal = registry.animals.get(animalId);
  const clickAction = animal.interactions.click;
  const menuActions = animal.interactions.menu.filter(Boolean);

  if (clickAction) registry.actions.get(clickAction);
  for (const actionId of menuActions) registry.actions.get(actionId);

  return {
    animal,
    motion: registry.motions.get(animal.motion.type),
    renderer: registry.renderers.get(animal.renderer.type),
    scene: animal.scene ? registry.scenes.get(animal.scene.type) : null
  };
}
