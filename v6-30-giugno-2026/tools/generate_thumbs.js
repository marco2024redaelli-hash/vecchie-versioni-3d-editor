// Generate PNG thumbnails for all GLBs shown in catalog / library.
// Uses headless Chromium with three.js + GLTFLoader (+ Meshopt, Draco decoders
// explicitly configured). Origin is set to the Pages site so R2 CORS allows fetches.
//
// Output: public/thumbs/<escaped-path>.png

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PAGES_ORIGIN = 'https://glb-3d-editor.pages.dev';
const R2_BASE = 'https://pub-dc6e5a7c74054fed9756db7c19699e5b.r2.dev/';
const OUT_DIR = path.join(ROOT, 'public', 'thumbs');
const LOG = path.join(ROOT, 'tools', 'thumbs_log.txt');
const SIZE = 256;
const LOAD_TIMEOUT = 90000;
const STABILIZE_MS = 200;

function glbToThumbName(glbPath) {
  return glbPath.replace(/[\/\\:]/g, '_').replace(/\.glb$/i, '.png');
}

function findFirstGlb(node, base = '') {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node._files)) {
    const glb = node._files.find(f => typeof f === 'string' && f.toLowerCase().endsWith('.glb'));
    if (glb) return (base ? base + '/' : '') + glb;
  }
  for (const k of Object.keys(node)) {
    if (k === '_files') continue;
    const found = findFirstGlb(node[k], (base ? base + '/' : '') + k);
    if (found) return found;
  }
  return null;
}

function walkAllFolders(node, base, collect) {
  if (!node || typeof node !== 'object') return;
  const first = findFirstGlb(node, base);
  if (first) collect.add(first);
  for (const k of Object.keys(node)) {
    if (k === '_files') continue;
    walkAllFolders(node[k], base ? base + '/' + k : k, collect);
  }
}

const RENDERER_HTML = `<!DOCTYPE html><html><head>
<style>
  html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
  canvas { display: block; }
</style>
<script type="importmap">
{
  "imports": {
    "three": "https://unpkg.com/three@0.163.0/build/three.module.js",
    "three/addons/": "https://unpkg.com/three@0.163.0/examples/jsm/"
  }
}
</script>
</head><body>
<script type="module">
  import * as THREE from 'three';
  import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
  import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
  import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
  import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

  const SIZE = ${SIZE};
  const canvas = document.createElement('canvas');
  canvas.width = SIZE; canvas.height = SIZE;
  canvas.style.width = SIZE + 'px'; canvas.style.height = SIZE + 'px';
  document.body.appendChild(canvas);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.001, 100000);

  // Neutral IBL environment (matches model-viewer environment-image="neutral")
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
  scene.environment = envTexture;
  scene.environmentIntensity = 1.5;

  // Stronger three-point lighting so metallic parts aren't rendered near-black
  const amb = new THREE.AmbientLight(0xffffff, 0.5); scene.add(amb);
  const dir1 = new THREE.DirectionalLight(0xffffff, 1.5); dir1.position.set(5, 10, 7); scene.add(dir1);
  const dir2 = new THREE.DirectionalLight(0xffffff, 0.7); dir2.position.set(-5, -3, -5); scene.add(dir2);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xbbbbbb, 0.6); scene.add(hemi);

  const draco = new DRACOLoader();
  draco.setDecoderPath('https://unpkg.com/three@0.163.0/examples/jsm/libs/draco/');

  const loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);

  let modelRoot = null;
  window.renderGlb = (url) => new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error('load timeout')), ${LOAD_TIMEOUT});
    loader.load(url, (gltf) => {
      clearTimeout(to);
      try {
        if (modelRoot) scene.remove(modelRoot);
        modelRoot = gltf.scene;
        scene.add(modelRoot);
        const box = new THREE.Box3().setFromObject(modelRoot);
        if (box.isEmpty()) return reject(new Error('empty bounding box'));
        const size = box.getSize(new THREE.Vector3()).length();
        const center = box.getCenter(new THREE.Vector3());
        const dist = size * 0.9;
        camera.position.set(center.x + dist * 0.7, center.y + dist * 0.5, center.z + dist * 0.7);
        camera.lookAt(center);
        camera.near = Math.max(size / 1000, 0.001);
        camera.far = size * 100;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        resolve(true);
      } catch (e) { reject(e); }
    }, undefined, (err) => { clearTimeout(to); reject(err); });
  });

  window.READY = true;
</script>
</body></html>`;

(async () => {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/catalog.json'), 'utf8'));
  const dbTree = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/db_tree.json'), 'utf8'));

  const targets = new Set();
  catalog.forEach(c => { if (c.glb) targets.add(c.glb); });
  walkAllFolders(dbTree, '', targets);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const allGlbs = Array.from(targets).sort();
  const todo = allGlbs.filter(g => !fs.existsSync(path.join(OUT_DIR, glbToThumbName(g))));

  console.log(`Total: ${allGlbs.length} unique GLBs, ${todo.length} to generate`);

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-web-security',
      '--enable-webgl',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: SIZE, height: SIZE, deviceScaleFactor: 1 });
  page.on('console', msg => {
    if (msg.type() === 'error') {
      const t = msg.text();
      if (!t.includes('404')) console.log('  BROWSER:', t.slice(0, 200));
    }
  });

  // Establish Pages origin (so R2 CORS allows fetches), then replace content with renderer
  await page.goto(PAGES_ORIGIN + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.setContent(RENDERER_HTML, { waitUntil: 'networkidle2', timeout: 120000 });
  await page.waitForFunction(() => window.READY === true, { timeout: 120000 });

  const logStream = fs.createWriteStream(LOG, { flags: 'a' });
  let ok = 0, err = 0;
  const t0 = Date.now();

  for (let i = 0; i < todo.length; i++) {
    const glb = todo[i];
    const outPath = path.join(OUT_DIR, glbToThumbName(glb));
    const url = R2_BASE + encodeURI(glb);

    try {
      await page.evaluate((u) => window.renderGlb(u), url);
      await new Promise(r => setTimeout(r, STABILIZE_MS));
      await page.screenshot({ path: outPath, clip: { x: 0, y: 0, width: SIZE, height: SIZE }, omitBackground: true });
      ok++;
      if (i % 10 === 0 || i === todo.length - 1) {
        const pct = ((i + 1) / todo.length * 100).toFixed(1);
        const elapsed = (Date.now() - t0) / 1000;
        const eta = elapsed / (i + 1) * (todo.length - i - 1);
        const line = `[${i + 1}/${todo.length} ${pct}%] OK ${glb} (ETA ${Math.round(eta / 60)}m)`;
        console.log(line);
        logStream.write(line + '\n');
      }
    } catch (e) {
      err++;
      const line = `[${i + 1}/${todo.length}] ERR ${glb}: ${e.message}`;
      console.error(line);
      logStream.write(line + '\n');
    }
  }

  const total = ((Date.now() - t0) / 1000 / 60).toFixed(1);
  const summary = `\nDone: ${ok} OK, ${err} ERR in ${total} min`;
  console.log(summary);
  logStream.write(summary + '\n');
  logStream.end();
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
