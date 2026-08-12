import { startHoleView } from './app/hole-app.js';
import { PetApp } from './app/pet-app.js';
import { createPetRegistry } from './bootstrap.js';

const params = new URLSearchParams(location.search);

if (params.get('view') === 'hole') {
  startHoleView(document, window.__TAURI__.core.invoke, Number(params.get('hole')) || 1);
} else {
  const app = new PetApp({
    animalId: params.get('animal') || 'cockroach',
    document,
    invoke: window.__TAURI__.core.invoke,
    registry: createPetRegistry()
  });
  app.start().catch((error) => console.error('Failed to start the desktop pet.', error));
}
