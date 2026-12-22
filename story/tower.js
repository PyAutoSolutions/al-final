// One coin for every payment of the deal the person builds. Silver coins cover
// the price; copper ones are the cost of the credit.
import { createStage, HERE, T } from "./stage.js";
import { play as sound } from "./sound.js";

const MAX = 156;
const HIGH = 13; // coins per pile
const THICK = 0.075;
const SILVER = new T.Color(0.9, 0.88, 0.84);
const COPPER = new T.Color(0.96, 0.36, 0.17);

export async function start(canvas, { still }) {
  const stage = await createStage(canvas, { distance: 6.4, width: 4.3, look: [0, 0.3, 0.05], height: 0.5, depth: 0.87, turnLimit: 0.75, still });
  // The painted wall behind the table.
  const images = new T.TextureLoader();
  const [wall, wallNormal] = await Promise.all([images.loadAsync(HERE + "wall.webp"), images.loadAsync(HERE + "wall-n.webp")]);
  wall.colorSpace = T.SRGBColorSpace;
  for (const x of [wall, wallNormal]) { x.wrapS = x.wrapT = T.MirroredRepeatWrapping; x.repeat.set(3, 1); }
  const back = new T.Mesh(new T.PlaneGeometry(40, 12), new T.MeshStandardMaterial({ map: wall, normalMap: wallNormal, roughness: 0.9 }));
  back.position.set(0, 6, -5.2);
  back.receiveShadow = true;
  stage.scene.add(back);
  stage.scene.environmentIntensity = 0.55;
  // A coin profile with a raised rim, spun around its axis.
  const outline = [[0, 0.024], [0.205, 0.024], [0.214, 0.03], [0.224, 0.03], [0.233, 0.024], [0.28, 0.024], [0.287, 0.035], [0.309, 0.035], [0.32, 0.026], [0.32, 0.0251], [0.32, -0.0251], [0.32, -0.026], [0.305, -0.036], [0, -0.036]].map(([x, y]) => new T.Vector2(x, y));
  const shape = new T.LatheGeometry(outline.reverse(), 96);
  // The ridged edge: every other line of points sits slightly inward.
  const points = shape.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const r = Math.hypot(points.getX(i), points.getZ(i));
    if (r > 0.315 && Math.floor(i / outline.length) % 2) points.setXYZ(i, points.getX(i) * 0.972, points.getY(i), points.getZ(i) * 0.972);
  }
  // Seen from above, each coin shows the flower of the real one.
  const uv = shape.attributes.uv;
  for (let i = 0; i < points.count; i++) uv.setXY(i, points.getX(i) / 0.64 + 0.5, 0.5 - points.getZ(i) / 0.64);
  const relief = await images.loadAsync(HERE + "coin-n.webp");
  shape.computeVertexNormals();
  // Dirt and shade settle in the grooves and between coins.
  const shade = new Float32Array(points.count * 3).fill(1);
  outline.forEach((p, j) => {
    const dark = p.y < -0.03 || (p.x === 0.32 && Math.abs(p.y) > 0.0255) ? 0.16 : [0.205, 0.233, 0.28].includes(p.x) ? 0.55 : 1;
    for (let i = j; i < points.count; i += outline.length) shade.fill(dark, i * 3, i * 3 + 3);
  });
  shape.setAttribute("color", new T.BufferAttribute(shade, 3));
  const coins = new T.InstancedMesh(shape, new T.MeshStandardMaterial({ metalness: 1, roughness: 1, roughnessMap: stage.metal, normalMap: relief, normalScale: new T.Vector2(2.4, 2.4), vertexColors: true, envMapIntensity: 3.2 }), MAX);
  coins.castShadow = coins.receiveShadow = true;
  coins.frustumCulled = false;
  stage.scene.add(coins);

  const list = Array.from({ length: MAX }, (_, i) => {
    const pile = Math.floor(i / HIGH);
    // Small, fixed irregularities, as in piles made by hand.
    const wobble = (n) => Math.sin(i * 12.9898 + n * 78.233) * 0.012;
    return { x: ((pile % 4) - 1.5) * 0.82 + wobble(1), z: (1 - Math.floor(pile / 4)) * 0.8 + wobble(2), rest: 0.036 + (i % HIGH) * THICK, y: 0, v: 0, turn: i * 2.4, state: "out", wait: 0 };
  });
  const matrix = new T.Matrix4();
  const turn = new T.Quaternion();
  const axis = new T.Vector3(0, 1, 0);
  const at = new T.Vector3();
  const size = new T.Vector3();

  function set(count, item) {
    let order = 0;
    list.forEach((c, i) => {
      if (i < count && c.state === "out") Object.assign(c, { state: still.matches ? "rest" : "wait", y: still.matches ? c.rest : c.rest + 2.6, v: 0, wait: Math.min(1.5, order++ * 0.016) });
      if (i >= count) c.state = "out";
      coins.setColorAt(i, i < item ? SILVER : COPPER);
    });
    coins.instanceColor.needsUpdate = true;
    stage.wake();
  }

  stage.onFrame = (dt) => {
    let busy = false;
    list.forEach((c, i) => {
      if (c.state === "wait") {
        busy = true;
        c.wait -= dt;
        if (c.wait <= 0) c.state = "fall";
      } else if (c.state === "fall") {
        busy = true;
        c.v -= 17 * dt;
        c.y += c.v * dt;
        if (c.y <= c.rest) {
          c.y = c.rest;
          if (Math.abs(c.v) < 1.4) c.state = "rest";
          else if (i % 4 === 0) sound("clink");
          c.v *= -0.22;
        }
      }
      const shown = c.state === "rest" || c.state === "fall";
      matrix.compose(at.set(c.x, c.y, c.z), turn.setFromAxisAngle(axis, c.turn), size.setScalar(shown ? 1 : 0));
      coins.setMatrixAt(i, matrix);
    });
    coins.instanceMatrix.needsUpdate = true;
    return busy;
  };
  return { set, turnBy: stage.turnBy, setScroll: stage.setScroll };
}
