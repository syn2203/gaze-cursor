import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'node_modules/@mediapipe/tasks-vision');
const target = resolve(root, 'web/vendor/mediapipe');

await mkdir(target, { recursive: true });
await cp(resolve(source, 'vision_bundle.mjs'), resolve(target, 'vision_bundle.mjs'));
await cp(resolve(source, 'wasm'), resolve(target, 'wasm'), { recursive: true, force: true });
