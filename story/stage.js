// What both 3D scenes share: the wooden table, the window light from a real
// room (HDR), turning with a finger, and lowering quality on slow devices.
import * as T from "../vendor/three/three.bundle.min.js";
export { T };

export const HERE = new URL(".", import.meta.url).href;
const images = new T.TextureLoader();
let files = null; // downloaded once for both scenes
const loadFiles = () => (files ??= Promise.all([
  new T.EXRLoader().loadAsync(HERE + "window.exr"),
  images.loadAsync(HERE + "wood.webp"), images.loadAsync(HERE + "wood-n.webp"), images.loadAsync(HERE + "metal-r.webp"),
]));

export async function createStage(canvas, { distance, width, look, height = 0.86, depth = 0.5, turnLimit = 0.9, still }) {
  const probe = document.createElement("canvas").getContext("webgl2");
  if (!probe) throw new Error("no WebGL");
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const [hdr, wood, woodNormal, metal] = await loadFiles();

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  let quality = Math.min(devicePixelRatio || 1, 1.75);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, 0.1, 60);
  const sun = new T.DirectionalLight(0xffd2a4, 5.2);
  sun.position.set(4.4, 5.2, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 20 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 3;
  scene.add(sun);

  const pmrem = new T.PMREMGenerator(renderer);
  hdr.mapping = T.EquirectangularReflectionMapping;
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.68;
  pmrem.dispose();

  wood.colorSpace = T.SRGBColorSpace;
  for (const t of [wood, woodNormal]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(3, 2.5);
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  const sunlight = addWindow(scene, sun);

  const table = new T.Mesh(new T.PlaneGeometry(18, 15), new T.MeshStandardMaterial({ map: wood, normalMap: woodNormal, roughness: 0.55 }));
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  scene.add(table);

  const stage = { sun, ambient: null, setScroll, scene, camera, renderer, table, metal, turn: 0, onFrame: () => false, onDrag: null, onTap: null, wake };
  let goal = 0; // turned by the person
  let scrolled = 0; // turned a little by scrolling past
  let d = distance;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(quality);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Step back on narrow screens so everything fits.
    d = Math.max(distance, width / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
    camera.updateProjectionMatrix();
    placeCamera();
    wake();
  }
  function placeCamera() {
    camera.position.set(Math.sin(stage.turn) * d * depth, d * height, Math.cos(stage.turn) * d * depth);
    camera.lookAt(look[0], look[1], look[2]);
    camera.updateMatrixWorld();
  }

  // ---- Dragging sideways turns the table; up and down still scrolls ----
  let down = null;
  canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, last: e.clientX, moved: false }; });
  canvas.addEventListener("pointermove", (e) => {
    if (!down) return;
    if (Math.abs(e.clientX - down.x) > 7) {
      if (!down.moved) canvas.setPointerCapture?.(e.pointerId);
      down.moved = true;
    }
    if (!down.moved) return;
    const move = ((e.clientX - down.last) / canvas.clientWidth) * 3;
    down.last = e.clientX;
    if (!stage.onDrag?.(move)) turnBy(-move);
    wake();
  });
  const release = (e) => {
    if (down && !down.moved && e.type === "pointerup") stage.onTap?.(e);
    down = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  function turnBy(amount) {
    goal = Math.max(-turnLimit, Math.min(turnLimit, goal + amount));
    wake();
  }
  stage.turnBy = turnBy;
  function setScroll(progress) {
    scrolled = still.matches ? 0 : (progress - 0.5) * 0.5;
    wake();
  }

  // ---- Drawing only while something moves and the scene is on screen ----
  let visible = false;
  let running = false;
  let last = 0;
  let slow = 0;
  let clock = 0;
  let drawn = 0;
  let touched = 0;
  function wake() {
    touched = performance.now();
    if (running || !visible) return;
    running = true;
    last = drawn = 0;
    requestAnimationFrame(frame);
  }
  function lowerQuality() {
    slow = 0;
    quality = Math.max(0.6, quality * 0.72);
    if (quality < 1 && sun.shadow.mapSize.x > 512) {
      sun.shadow.mapSize.set(512, 512);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    renderer.setPixelRatio(quality);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  function frame(now) {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    if (last && now - last > 42) slow++;
    if (slow > 14 && quality > 0.6) lowerQuality();
    last = now;
    const target = goal + scrolled;
    const gap = target - stage.turn;
    stage.turn = still.matches || Math.abs(gap) < 0.0008 ? target : stage.turn + gap * Math.min(1, dt * 7);
    placeCamera();
    const busy = stage.onFrame(dt) || stage.turn !== target;
    // Leaves and steam keep moving for a while, at half speed to save battery.
    const alive = !still.matches && quality > 0.75 && now - touched < 30000;
    if (alive) {
      clock += dt;
      sunlight(clock);
      stage.ambient?.(clock);
    }
    if (busy || now - drawn > 30) {
      renderer.render(scene, camera);
      drawn = now;
    }
    if ((busy || alive) && visible) requestAnimationFrame(frame);
    else running = false;
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((e) => { visible = e[0].isIntersecting; wake(); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); canvas.closest("section").classList.remove("on3d"); });
  resize();
  return stage;
}

// The window: a frame with bars and the leaves of a plant outside. Nobody sees
// them, only the shadows they throw on the table.
function addWindow(scene, sun) {
  const dark = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide });
  const frame = new T.Group();
  frame.position.copy(sun.position).multiplyScalar(0.72);
  frame.lookAt(0, 0, 0);
  const add = (shape, x, y, parent = frame) => {
    const mesh = new T.Mesh(shape, dark);
    mesh.position.set(x, y, 0);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const board = (x, y, w, h) => add(new T.PlaneGeometry(w, h), x, y);
  board(-7.2, 0, 9, 24);
  board(7.2, 0, 9, 24);
  board(0, 7.2, 6, 10);
  board(0, -7.2, 6, 10);
  board(0, 0, 0.13, 6);
  board(0, 0.5, 6, 0.13);

  const leaf = new T.Shape();
  leaf.moveTo(0, 0);
  leaf.quadraticCurveTo(0.2, 0.3, 0, 0.78);
  leaf.quadraticCurveTo(-0.2, 0.3, 0, 0);
  const leafShape = new T.ShapeGeometry(leaf, 6);
  const branches = [[-2.6, 1.9, -0.95], [2.5, 1.7, 0.9]].map(([x, y, lean], b) => {
    const branch = new T.Group();
    branch.position.set(x, y, 0.1);
    branch.rotation.z = lean;
    const stem = add(new T.PlaneGeometry(0.035, 2.3), 0, -1.1, branch);
    stem.rotation.z = 0.04;
    const leaves = Array.from({ length: 11 }, (_, i) => {
      const mesh = add(leafShape, 0, -0.25 - i * 0.19, branch);
      mesh.rotation.z = (i % 2 ? -1 : 1) * (1.15 + (i % 3) * 0.2);
      mesh.scale.setScalar(0.75 + ((i * 7 + b) % 5) * 0.09);
      return { mesh, rest: mesh.rotation.z, i };
    });
    frame.add(branch);
    return { branch, lean, leaves };
  });
  scene.add(frame);
  return (time) => branches.forEach(({ branch, lean, leaves }, b) => {
    branch.rotation.z = lean + Math.sin(time * 0.8 + b * 2) * 0.05 + Math.sin(time * 1.9 + b) * 0.02;
    for (const { mesh, rest, i } of leaves) mesh.rotation.z = rest + Math.sin(time * 2.1 + i * 1.3) * 0.09;
  });
}

// Soft puffs of steam. Returns the function that moves them.
export function addSteam(parent, x, y, z) {
  const c = Object.assign(document.createElement("canvas"), { width: 64, height: 64 });
  const g = c.getContext("2d");
  const fade = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, "#fff9");
  fade.addColorStop(1, "#fff0");
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(c);
  const puffs = Array.from({ length: 7 }, () => {
    const puff = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    parent.add(puff);
    return puff;
  });
  return (time) => puffs.forEach((p, i) => {
    const life = (time * 0.2 + i / puffs.length) % 1;
    p.position.set(x + Math.sin(time * 0.9 + i * 2) * 0.1 * life, y + life * 1.15, z + Math.cos(time * 0.7 + i) * 0.07 * life);
    p.scale.setScalar(0.22 + life * 0.55);
    p.material.opacity = Math.sin(life * Math.PI) * 0.34;
  });
}
