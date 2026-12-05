import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
fs.mkdirSync(DIST, { recursive: true });

await Promise.all([
  build({
    entryPoints: [path.join(ROOT, 'src/index.ts')],
    outfile: path.join(DIST, 'index.js'),
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    sourcemap: true,
    external: ['three', 'three/*', 'react', 'react-dom', 'remotion', '@remotion/three', '@react-three/fiber', '@dimforge/rapier3d-compat', 'gsap', 'pngjs', 'jpeg-js', 'node:*', 'fs', 'path', 'child_process', 'os', 'http', 'crypto'],
  }),
  build({
    entryPoints: [path.join(ROOT, 'src/browser.ts')],
    outfile: path.join(DIST, 'browser.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    sourcemap: true,
    external: ['three', 'three/*', 'react', 'react-dom', '@dimforge/rapier3d-compat', 'gsap'],
  }),
  build({
    entryPoints: [path.join(ROOT, 'src/browser.ts')],
    outfile: path.join(DIST, 'browser-bundle.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(ROOT, 'harness/harness.ts')],
    outfile: path.join(ROOT, 'harness/harness.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    sourcemap: true,
  }),
  build({
    entryPoints: [path.join(ROOT, 'remotion/UniversalWorldComposition.tsx')],
    outfile: path.join(DIST, 'remotion.js'),
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    sourcemap: true,
    external: ['three', 'three/*', 'react', 'react-dom', 'remotion', '@remotion/three', '@react-three/fiber', '@dimforge/rapier3d-compat', 'gsap', 'node:*'],
  }),
]);

console.log('Built 3d-engine dist bundles cleanly.');
