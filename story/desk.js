// The table to touch. A tapped object comes up close, where it can be turned.
import { addSteam, createStage, HERE, T } from "./stage.js";
import { play as sound } from "./sound.js";

// name: [x, z, turn, size, distance when seen up close]; 1 unit = 10 cm
const PLACES = {
  notebook: [0, 0.05, 0.12, 1, 4.6], calc: [1.62, 0.25, -0.25, 1, 3.3], jar: [-1.45, -0.75, 2.5, 1.05, 2.9],
  tag: [-1.45, 0.72, 0.38, 1.15, 2.7], receipt: [1.42, -1.35, 0.16, 0.85, 3], coin: [0.95, 1.32, 0.6, 1.7, 1.45],
};

export async function start(canvas, { onTouch, still }) {
  const names = Object.keys(PLACES);
  const [stage, ...loaded] = await Promise.all([
    createStage(canvas, { distance: 7.2, width: 4.9, look: [0, 0, 0.1], still }),
    ...names.map((n) => new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).loadAsync(HERE + n + ".glb")),
  ]);
  const { scene, camera } = stage;
  const objects = {};
  names.forEach((name, i) => {
    const [x, z, turn, size, near] = PLACES[name];
    const group = new T.Group();
    group.add(loaded[i].scene);
    group.position.set(x, 0.013, z);
    group.rotation.y = turn;
    group.scale.setScalar(size);
    group.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      m.userData.name = name;
    });
    scene.add(group);
    objects[name] = { group, near, home: group.position.clone(), rest: group.quaternion.clone(), up: 0, goal: 0, spin: 0 };
  });
  for (const [x, z, turn] of [[0.35, 1.5, 2], [1.5, 1.12, 4]]) {
    const extra = objects.coin.group.clone();
    extra.position.set(x, 0.013, z);
    extra.rotation.y = turn;
    scene.add(extra);
  }

  stage.ambient = addSteam(objects.jar.group, 0, 0.75, 0);

  // Behind the chosen object the table goes dim, and a soft light faces it.
  const veil = new T.Mesh(new T.PlaneGeometry(60, 60), new T.MeshBasicMaterial({ color: 0x1a0a1c, transparent: true, opacity: 0, depthWrite: false }));
  veil.visible = false;
  scene.add(veil);
  const fill = new T.DirectionalLight(0xfff1e0, 0);
  scene.add(fill, fill.target);

  // The calculator's screen really types the sum.
  const paper = Object.assign(document.createElement("canvas"), { width: 432, height: 144 });
  const ink = paper.getContext("2d");
  const lcd = new T.CanvasTexture(paper);
  lcd.colorSpace = T.SRGBColorSpace;
  const screen = new T.Mesh(new T.PlaneGeometry(0.72, 0.24), new T.MeshStandardMaterial({ map: lcd, roughness: 0.6 }));
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, 0.1585, -0.47);
  screen.userData.name = "calc";
  screen.receiveShadow = true;
  objects.calc.group.add(screen);
  const KEYS = ["1", "10", "104", "104×", "1", "19", "199", "=", "20696"];
  let typed = "20696";
  function writeScreen(text) {
    typed = text;
    ink.fillStyle = "#aab594";
    ink.fillRect(0, 0, 432, 144);
    ink.fillStyle = "#1b1d18";
    ink.font = "600 112px Plex, monospace";
    ink.textAlign = "right";
    ink.textBaseline = "middle";
    ink.fillText(text, 412, 78);
    lcd.needsUpdate = true;
  }
  writeScreen(typed);

  let chosen = null;
  function choose(name) {
    if (chosen) objects[chosen].goal = 0;
    chosen = chosen === name ? null : name;
    if (chosen) {
      objects[chosen].goal = 1;
      objects[chosen].spin = 0;
      objects[chosen].since = 0;
      sound(chosen);
    }
    stage.wake();
    return chosen;
  }

  const ray = new T.Raycaster();
  stage.onTap = (e) => {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
    const hit = ray.intersectObjects(scene.children, true).find((h) => h.object.userData.name);
    onTouch(choose(hit ? hit.object.userData.name : chosen));
  };
  stage.onDrag = (move) => {
    if (!chosen) return false;
    objects[chosen].spin += move * 1.6;
    return true;
  };

  const right = new T.Vector3();
  const up = new T.Vector3();
  const back = new T.Vector3();
  const basis = new T.Matrix4();
  const face = new T.Quaternion();
  const twist = new T.Quaternion();
  const place = new T.Vector3();
  stage.onFrame = (dt) => {
    let busy = false;
    let focus = 0;
    camera.matrixWorld.extractBasis(right, up, back);
    for (const [name, o] of Object.entries(objects)) {
      if (o.up !== o.goal) {
        o.up += (o.goal - o.up) * Math.min(1, dt * 7);
        if (still.matches || Math.abs(o.goal - o.up) < 0.002) o.up = o.goal;
        else busy = true;
      }
      if (o.goal && !still.matches) o.since += dt;
      if (!o.up) {
        o.group.position.copy(o.home);
        o.group.quaternion.copy(o.rest);
        continue;
      }
      // Flat things show their face; the mug stays upright.
      const lift = up.clone();
      if (name === "jar") basis.makeBasis(right, lift, back);
      else basis.makeBasis(right, back, lift.negate());
      face.setFromRotationMatrix(basis);
      // A little life of its own: the coin is tossed, the tag swings.
      let extra = 0;
      const t = o.since || 0;
      if (o.goal && !still.matches) {
        if (name === "coin" && t < 1.5) { extra = Math.PI * 6 * (1 - (1 - t / 1.5) ** 3); busy = true; }
        if (name === "tag" && t < 3) { extra = Math.sin(t * 5) * 0.55 * Math.exp(-t * 1.3); busy = true; }
        if (name === "calc" && t < 2.4) {
          const text = KEYS[Math.min(KEYS.length - 1, Math.floor(t / 0.24))];
          if (text !== typed) { writeScreen(text); sound("key"); }
          busy = true;
        }
      }
      twist.setFromAxisAngle(up, o.spin + extra);
      face.premultiply(twist);
      const step = o.near * Math.max(1, 1.12 / camera.aspect);
      place.copy(camera.position).addScaledVector(back, -step);
      if (name === "jar") place.addScaledVector(up, -0.42);
      const k = o.up * o.up * (3 - 2 * o.up);
      if (k > focus) {
        focus = k;
        veil.position.copy(camera.position).addScaledVector(back, -step - 0.9);
        veil.quaternion.copy(camera.quaternion);
      }
      o.group.position.lerpVectors(o.home, place, k);
      o.group.quaternion.slerpQuaternions(o.rest, face, k);
    }
    veil.visible = focus > 0;
    veil.material.opacity = focus * 0.58;
    fill.intensity = focus * 0.75;
    fill.position.copy(camera.position);
    return busy;
  };
  stage.wake();
  return { choose, turnBy: stage.turnBy, setScroll: stage.setScroll };
}
