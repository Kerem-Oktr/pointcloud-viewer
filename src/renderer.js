import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PCDLoader } from 'three/addons/loaders/PCDLoader.js';

const canvas = document.getElementById('three-canvas');
const dropzone = document.getElementById('dropzone');
const hud = document.getElementById('hud');
const hudFile = document.getElementById('hud-file');
const hudPoints = document.getElementById('hud-points');
const hudBounds = document.getElementById('hud-bounds');
const statusMsg = document.getElementById('status-msg');
const toast = document.getElementById('toast');

const btnOpen = document.getElementById('btn-open');
const btnReset = document.getElementById('btn-reset');
const dzBtn = document.getElementById('dz-btn');
const inputSize = document.getElementById('point-size');
const selColor = document.getElementById('color-mode');
const selBg = document.getElementById('bg-mode');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

const scene = new THREE.Scene();
const bgColors = {
  dark: new THREE.Color(0x0b0d10),
  grid: new THREE.Color(0x0e1217),
  light: new THREE.Color(0xe8ecef),
};
scene.background = bgColors.dark;

const camera = new THREE.PerspectiveCamera(60, 1, 0.01, 5000);
camera.position.set(8, 8, 8);
camera.up.set(0, 0, 1);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.rotateSpeed = 0.9;
controls.zoomSpeed = 1.1;
controls.panSpeed = 0.9;
controls.screenSpacePanning = true;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.PAN,
};

const axes = new THREE.AxesHelper(1.5);
axes.visible = false;
scene.add(axes);

let grid = null;
function makeGrid(size, divisions) {
  if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); }
  grid = new THREE.GridHelper(size, divisions, 0x2a3340, 0x1a2028);
  grid.rotation.x = Math.PI / 2;
  grid.visible = selBg.value === 'grid';
  scene.add(grid);
}
makeGrid(20, 20);

let cloud = null;
let cloudInfo = null;
let savedHome = { pos: camera.position.clone(), target: new THREE.Vector3(0, 0, 0) };

function resize() {
  const r = canvas.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / r.height || 1;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);
resize();

function animate() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();

function showToast(msg, isError = false, ms = 2200) {
  toast.textContent = msg;
  toast.classList.toggle('error', !!isError);
  toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.remove('show'), ms);
}

function setStatus(msg) { statusMsg.textContent = msg; }

function disposeCloud() {
  if (!cloud) return;
  scene.remove(cloud);
  cloud.geometry.dispose();
  cloud.material.dispose();
  cloud = null;
  cloudInfo = null;
}

function computeStats(geom) {
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  const bb = geom.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const center = new THREE.Vector3();
  bb.getCenter(center);
  const count = geom.attributes.position.count;
  return { bb, size, center, count, sphere: geom.boundingSphere };
}

function applyColorMode(geom, mode) {
  const pos = geom.attributes.position;
  const count = pos.count;
  const hasColor = !!geom.attributes.color;
  const hasIntensity = !!geom.attributes.intensity;

  let colors = geom.attributes._origColor;
  if (hasColor && !colors) {
    geom.setAttribute('_origColor', geom.attributes.color.clone());
  }

  if (mode === 'rgb') {
    if (hasColor) {
      geom.setAttribute('color', geom.attributes._origColor.clone());
    } else {
      mode = 'height';
    }
  }

  if (mode === 'height') {
    const arr = new Float32Array(count * 3);
    let zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i < count; i++) {
      const z = pos.getZ(i);
      if (z < zmin) zmin = z; if (z > zmax) zmax = z;
    }
    const span = (zmax - zmin) || 1;
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const t = (pos.getZ(i) - zmin) / span;
      // turbo-ish gradient: blue -> cyan -> green -> yellow -> red
      const h = (1 - t) * 0.66; // 0.66 (blue) -> 0 (red)
      c.setHSL(h, 0.95, 0.55);
      arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  } else if (mode === 'intensity') {
    if (!hasIntensity) {
      // fall back: use distance from origin in xy
      const arr = new Float32Array(count * 3);
      let dmax = 0;
      for (let i = 0; i < count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const d = Math.sqrt(x * x + y * y);
        if (d > dmax) dmax = d;
      }
      const inv = 1 / (dmax || 1);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const x = pos.getX(i), y = pos.getY(i);
        const t = Math.sqrt(x * x + y * y) * inv;
        c.setHSL(0.58 - t * 0.58, 0.85, 0.2 + 0.55 * t);
        arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
      }
      geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    } else {
      const ints = geom.attributes.intensity;
      const arr = new Float32Array(count * 3);
      let imin = Infinity, imax = -Infinity;
      for (let i = 0; i < count; i++) {
        const v = ints.getX(i);
        if (v < imin) imin = v; if (v > imax) imax = v;
      }
      const span = (imax - imin) || 1;
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const t = (ints.getX(i) - imin) / span;
        c.setHSL(0.58 - t * 0.58, 0.85, 0.2 + 0.55 * t);
        arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
      }
      geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
  } else if (mode === 'single') {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = 0.55; arr[i * 3 + 1] = 0.75; arr[i * 3 + 2] = 1.0;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }
  geom.attributes.color.needsUpdate = true;
}

function frameTo(stats) {
  const r = Math.max(stats.sphere.radius, 0.5);
  const c = stats.sphere.center;
  controls.target.copy(c);
  const dir = new THREE.Vector3(1, -1, 0.7).normalize();
  camera.position.copy(c).addScaledVector(dir, r * 2.6);
  camera.near = Math.max(r / 1000, 0.001);
  camera.far = r * 100;
  camera.updateProjectionMatrix();
  controls.update();
  savedHome = { pos: camera.position.clone(), target: controls.target.clone() };
}

const loader = new PCDLoader();

async function loadFromBuffer(name, buffer) {
  setStatus(`Loading ${name}…`);
  try {
    const points = loader.parse(buffer, name);
    disposeCloud();

    const geom = points.geometry;
    const mat = new THREE.PointsMaterial({
      size: parseFloat(inputSize.value),
      sizeAttenuation: false,
      vertexColors: true,
      transparent: false,
    });
    cloud = new THREE.Points(geom, mat);
    scene.add(cloud);

    const hasColor = !!geom.attributes.color;
    selColor.value = hasColor ? 'rgb' : 'height';
    applyColorMode(geom, selColor.value);

    const stats = computeStats(geom);
    cloudInfo = { name, stats };
    frameTo(stats);

    hudFile.textContent = name;
    hudPoints.textContent = stats.count.toLocaleString();
    hudBounds.textContent =
      `${stats.size.x.toFixed(2)} × ${stats.size.y.toFixed(2)} × ${stats.size.z.toFixed(2)}`;
    hud.classList.add('show');

    dropzone.classList.add('hidden');
    btnReset.disabled = false;
    inputSize.disabled = false;
    selColor.disabled = false;
    axes.visible = true;
    const axesScale = Math.max(stats.sphere.radius * 0.15, 0.5);
    axes.scale.setScalar(axesScale);

    setStatus(`Loaded ${stats.count.toLocaleString()} points`);
    showToast(`Loaded ${name} · ${stats.count.toLocaleString()} pts`);
  } catch (err) {
    console.error(err);
    setStatus('Failed to load');
    showToast(`Failed to parse ${name}: ${err.message || err}`, true, 4000);
  }
}

// --- file open via dialog ---
async function openViaDialog() {
  const res = await window.api.pickFile();
  if (!res) return;
  await loadFromBuffer(res.name, res.buffer);
}
btnOpen.addEventListener('click', openViaDialog);
dzBtn.addEventListener('click', openViaDialog);

// --- file open from main process (CLI / open-with) ---
window.api.onOpenFile(async (payload) => {
  await loadFromBuffer(payload.name, payload.buffer);
});
window.api.onError((msg) => showToast(msg, true, 4000));

// --- drag & drop ---
let dragDepth = 0;
function isPcd(file) { return file && /\.pcd$/i.test(file.name); }

window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  dropzone.classList.remove('hidden');
  dropzone.classList.add('dragover');
});
window.addEventListener('dragover', (e) => { e.preventDefault(); });
window.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    dropzone.classList.remove('dragover');
    if (cloud) dropzone.classList.add('hidden');
  }
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  dropzone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (!file) return;
  if (!isPcd(file)) {
    showToast('Only .pcd files are supported', true);
    if (cloud) dropzone.classList.add('hidden');
    return;
  }
  const filePath = file.path;
  try {
    if (filePath) {
      const res = await window.api.readDropped(filePath);
      await loadFromBuffer(res.name, res.buffer);
    } else {
      const buf = await file.arrayBuffer();
      await loadFromBuffer(file.name, buf);
    }
  } catch (err) {
    showToast(`Failed: ${err.message || err}`, true, 4000);
  }
});

// --- controls ---
btnReset.addEventListener('click', () => {
  if (!cloudInfo) return;
  camera.position.copy(savedHome.pos);
  controls.target.copy(savedHome.target);
  controls.update();
});

inputSize.addEventListener('input', () => {
  if (cloud) {
    cloud.material.size = parseFloat(inputSize.value);
    cloud.material.needsUpdate = true;
  }
});

selColor.addEventListener('change', () => {
  if (cloud) applyColorMode(cloud.geometry, selColor.value);
});

selBg.addEventListener('change', () => {
  scene.background = bgColors[selBg.value] || bgColors.dark;
  if (grid) grid.visible = selBg.value === 'grid';
});

// --- keyboard ---
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.key === 'o' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openViaDialog(); }
  else if (e.key === 'r' || e.key === 'R') { btnReset.click(); }
  else if (e.key === 'f' || e.key === 'F') { if (cloudInfo) frameTo(cloudInfo.stats); }
  else if (e.key === 'g' || e.key === 'G') {
    if (grid) grid.visible = !grid.visible;
  }
  else if (e.key === 'a' || e.key === 'A') { axes.visible = !axes.visible; }
});

setStatus('Drop a .pcd file to begin');
