import { PetApp } from './app/pet-app.js';
import { createPetRegistry } from './bootstrap.js';

const animalId = new URLSearchParams(location.search).get('animal') || 'cockroach';
const app = new PetApp({
  animalId,
  document,
  invoke: window.__TAURI__.core.invoke,
  registry: createPetRegistry()
});

app.start().catch((error) => console.error('Failed to start the desktop pet.', error));
