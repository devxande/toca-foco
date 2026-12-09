// Copies the app's real 3D room (and three.js) into site/room/ so the landing page can run it.
// Run after changing src/scene3d.js, src/textures3d.js or src/study-sync.js: npm run site:room
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'site/room';
mkdirSync(out, { recursive: true });
copyFileSync('node_modules/three/build/three.module.js', `${out}/three.module.js`);
copyFileSync('node_modules/three/build/three.core.js', `${out}/three.core.js`);
for (const f of ['scene3d.js', 'textures3d.js', 'study-sync.js']) {
  const src = readFileSync(`src/${f}`, 'utf8').replaceAll('../node_modules/three/build/three.module.js', './three.module.js');
  writeFileSync(`${out}/${f}`, src);
}
console.log(`room synced to ${out}/`);
