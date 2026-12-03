// Standalone 3D character models. Coordinates are Y-up, facing +Z.
const palette = { ink: '#263649', teal: '#208a96', navy: '#2b4964', white: '#f5e7d4' };

const crew = [
  { name: 'Scout', skin: '#eeb189', hair: '#573027', hat: 'cap', accent: '#ec5158' },
  { name: 'Captain', skin: '#edb28c', hair: '#382625', hat: 'officer', accent: '#344e7e' },
  { name: 'Navigator', skin: '#db976a', hair: '#44291e', hat: 'cap', accent: '#3a9ac8' },
  { name: 'Comms', skin: '#f5bd9e', hair: '#fa6b9d', hat: 'headset', accent: '#ff8cb2' },
  { name: 'Analyst', skin: '#a86447', hair: '#492c2e', hat: 'curls', accent: '#db9f55' },
  { name: 'Engineer', skin: '#da966f', hair: '#593139', hat: 'beanie', accent: '#76b955' },
  { name: 'Operator', skin: '#f3af96', hair: '#f16d9d' },
  { name: 'Specialist', skin: '#a76750', hair: '#914acc', hat: 'quiff' },
  { name: 'Researcher', skin: '#f2ae83', hair: '#f4c43d', hat: 'sprout' }
];

const order = [1, 0, 8, 7, 6, 5, 4, 3, 2];

export const characterIds = Object.freeze([
  'manager',
  ...Array.from({ length: 8 }, (_, i) => 'agent-' + (i + 1))
]);

/** Returns local-space triangle meshes, with linear RGB vertex colors. */
export function createCharacterGeometry(id) {
  const index = characterIds.indexOf(id);
  if (index === -1) throw new RangeError('Unknown character: ' + id);
  const c = crew[order[index]];
  const vertices = [];
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const triangle = (a, b, cPt, color, glow = 0) => {
    const u = b.map((v, i) => v - a[i]);
    const v = cPt.map((n, i) => n - a[i]);
    const n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]
    ];
    const light = (n[0] * 0.42 + n[1] * 0.85 + n[2] * 0.31) / (Math.hypot(...n) || 1);
    const shade = 0.68 + 0.32 * Math.max(0, light);
    const tint = rgb(color).map(value => Math.min(1, value * (shade + glow)));
    for (const [x, y, z] of [a, b, cPt]) {
      vertices.push(x, y, z, ...tint);
    }
  };
  const quad = (a, b, cPt, d, color, glow) => {
    triangle(a, b, cPt, color, glow);
    triangle(a, cPt, d, color, glow);
  };
  function box(x, y, z, w, h, d, color, glow) {
    const a = x - w / 2, b = x + w / 2, l = y - h / 2, t = y + h / 2, f = z + d / 2, k = z - d / 2;
    quad([a, l, f], [b, l, f], [b, t, f], [a, t, f], color, glow);
    quad([b, l, k], [a, l, k], [a, t, k], [b, t, k], color, glow);
    quad([b, l, f], [b, l, k], [b, t, k], [b, t, f], color, glow);
    quad([a, l, k], [a, l, f], [a, t, f], [a, t, k], color, glow);
    quad([a, t, f], [b, t, f], [b, t, k], [a, t, k], color, glow);
    quad([a, l, k], [b, l, k], [b, l, f], [a, l, f], color, glow);
  }
  function round(x, y, z, rx, ry, rz, color, kind = 'sphere', glow = 0, lean = 0) {
    const sides = 16, rows = kind === 'sphere' ? 10 : 3;
    const point = (i, j) => {
      const a = i * Math.PI * 2 / sides;
      const t = j / rows;
      const ring = kind === 'sphere' ? Math.sin(t * Math.PI) : (j === 0 || j === rows ? 0 : 1);
      const dy = kind === 'sphere' ? -Math.cos(t * Math.PI) * ry : (j < 2 ? -ry : ry);
      const dx = Math.cos(a) * rx * ring;
      return [
        x + dx * Math.cos(lean) - dy * Math.sin(lean),
        y + dx * Math.sin(lean) + dy * Math.cos(lean),
        z + Math.sin(a) * rz * ring
      ];
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < sides; i++) {
        quad(point(i, j), point(i, j + 1), point(i + 1, j + 1), point(i + 1, j), color, glow);
      }
    }
  }

  const bounds = () => vertices.length / 6;
  const limbs = [];
  const uniform = c.hat === 'officer' ? '#37527d' : palette.teal;
  for (const side of [-1, 1]) {
    const leg = bounds();
    round(side * 0.13, 0.338, 0, 0.103, 0.129, 0.112, palette.navy);
    limbs.push({ range: [leg, bounds() - leg], pivot: 0.43, side, arm: false });
    const shin = bounds();
    round(side * 0.13, 0.14, 0, 0.093, 0.137, 0.10, palette.navy);
    round(side * 0.13, 0.082, 0.047, 0.109, 0.073, 0.15, palette.ink);
    limbs.push({ range: [shin, bounds() - shin], pivot: 0.24, side, arm: false, shin: true });
    const arm = bounds();
    round(side * 0.277, 0.58, 0.025, 0.080, 0.164, 0.084, uniform, 'sphere', 0, side * 0.15);
    round(side * 0.291, 0.433, 0.10, 0.074, 0.080, 0.073, c.skin);
    limbs.push({ range: [arm, bounds() - arm], pivot: 0.71, side, arm: true });
  }
  const body = bounds();
  round(0, 0.58, 0, 0.245, 0.264, 0.163, uniform);
  box(0, 0.58, 0.163, 0.019, 0.28, 0.016, '#16616b');
  box(0.103, 0.65, 0.146, 0.073, 0.038, 0.025, '#9eeddf', 0.08);
  if (c.hat === 'officer') {
    box(0, 0.661, 0.164, 0.102, 0.22, 0.024, palette.white);
    box(0, 0.65, 0.184, 0.042, 0.205, 0.024, palette.ink);
  }
  round(0, 0.802, 0, 0.101, 0.095, 0.10, c.skin);
  round(0, 1.055, -0.005, 0.301, 0.319, 0.274, c.hair);
  round(0, 1.011, 0.077, 0.269, 0.258, 0.223, c.skin);
  for (const side of [-1, 1]) {
    round(side * 0.267, 1.018, 0.057, 0.056, 0.079, 0.061, c.skin);
    round(side * 0.101, 1.052, 0.282, 0.029, 0.047, 0.019, '#302835');
    round(side * 0.103 + 0.009, 1.069, 0.298, 0.010, 0.014, 0.008, '#ffefdb', 0.27);
    round(side * 0.153, 0.986, 0.263, 0.042, 0.018, 0.013, '#db917e');
  }
  round(0, 0.948, 0.276, 0.062, 0.027, 0.014, '#783e44');
  if (c.hat === 'cap' || c.hat === 'officer') {
    round(0, 1.266, -0.025, 0.32, 0.177, 0.291, c.accent);
    round(0, 1.217, 0.176, 0.307, 0.053, 0.235, c.accent);
    if (c.hat === 'officer') round(0, 1.291, 0.254, 0.059, 0.042, 0.028, '#ffd578', 'sphere', 0.25);
  } else if (c.hat === 'beanie') {
    round(0, 1.25, -0.016, 0.316, 0.189, 0.292, c.accent);
    round(0, 1.205, 0, 0.323, 0.055, 0.294, '#599041', 'disk');
    round(0, 1.435, -0.065, 0.087, 0.086, 0.087, '#91c96e');
  } else if (c.hat === 'curls') {
    for (let j = 0; j < 12; j++) {
      const a = j * Math.PI / 6;
      round(Math.cos(a) * 0.26, 1.23 + Math.sin(j * 2) * 0.038, Math.sin(a) * 0.205, 0.122, 0.135, 0.131, c.hair);
    }
  } else {
    for (let j = 0; j < 5; j++) {
      round(-0.174 + j * 0.087, 1.19 + Math.sin(j) * 0.045, 0.187, 0.095, 0.115, 0.093, c.hair, 'sphere', 0, -0.48);
    }
    if (c.hat === 'headset') {
      round(0.16, 1.21, -0.225, 0.166, 0.23, 0.144, c.hair);
      for (const s of [-1, 1]) round(s * 0.292, 1.055, 0.041, 0.059, 0.097, 0.077, palette.ink);
      box(0.213, 0.966, 0.217, 0.133, 0.029, 0.038, palette.ink);
    }
    if (c.hat === 'quiff') round(0, 1.325, 0.085, 0.211, 0.144, 0.157, '#a759db', 'sphere', 0, -0.45);
    if (c.hat === 'sprout') {
      for (const s of [-1, 1]) round(s * 0.082, 1.436, 0, 0.061, 0.128, 0.043, '#5fa451', 'sphere', 0, -s * 0.59);
    }
  }

  const segments = [{ range: [body, bounds() - body], pivot: 0 }, ...limbs];
  const parts = segments.map(({ range: [start, count], pivot, side, arm, shin }) => {
    const position = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      for (let axis = 0; axis < 3; axis++) {
        position[i * 3 + axis] = vertices[(i + start) * 6 + axis] - (axis === 1 ? pivot : 0);
        const srgb = vertices[(i + start) * 6 + axis + 3];
        color[i * 3 + axis] = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
      }
    }
    return {
      position,
      color,
      pivot,
      side,
      kind: side === undefined ? 'body' : arm ? 'arm' : shin ? 'shin' : 'thigh'
    };
  });
  return { id, name: c.name, parts };
}

/** Creates a Three.js Group using the Three.js instance supplied by your app. */
export function createOfficeCharacter(THREE, id) {
  const { name, parts } = createCharacterGeometry(id);
  const object = new THREE.Group();
  object.name = name;
  const body = new THREE.Group();
  object.add(body);
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const meshes = parts.map(({ position, color, pivot }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = pivot;
    body.add(mesh);
    return mesh;
  });

  // Ground contact shadow ellipse
  const shadowGeo = new THREE.CircleGeometry(0.28, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  shadowGeo.scale(1, 1, 0.82);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x141821,
    transparent: true,
    opacity: 0.28,
    depthWrite: false
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.012;
  object.add(shadow);

  // seat, motion, reach and typing are weights from 0 to 1.
  // Advance stride in radians while walking and time in seconds while typing.
  function setPose({ seat = 0, motion = 0, stride = 0, reach = 0, typing = 0, time = 0 } = {}) {
    const typeWeight = typing * seat;
    body.position.y = Math.abs(Math.sin(stride)) * 0.054 * motion - 0.11 * seat;
    // Slight forward lean while typing or walking
    body.rotation.x = 0.06 * motion + 0.08 * typeWeight;
    shadow.scale.setScalar(1 - 0.12 * seat);

    parts.forEach(({ kind, pivot, side }, i) => {
      if (kind === 'body') return;
      const mesh = meshes[i];
      const swing = Math.sin(stride) * motion * side;
      const thigh = 0.67 * swing - 1.25 * seat;
      mesh.position.y = pivot;
      mesh.position.z = 0;
      if (kind === 'arm') {
        mesh.rotation.x =
          -0.43 * swing -
          0.94 * reach * (1 - typeWeight) -
          1.77 * typeWeight +
          Math.sin(time * 22) * side * 0.13 * typeWeight;
        mesh.position.z = 0.075 * typeWeight;
      } else if (kind === 'shin') {
        mesh.rotation.x = 0.67 * swing;
        mesh.position.y += 0.19 * (1 - Math.cos(thigh));
        mesh.position.z = -0.19 * Math.sin(thigh);
      } else {
        mesh.rotation.x = thigh;
      }
    });
  }

  function dispose() {
    object.removeFromParent();
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
  }
  return { object, body, setPose, dispose };
}

/** Creates a 3D AMACTI Investigation Dossier folder mesh (manila folder + paper + red stamp). */
export function createDossierMesh(THREE) {
  const group = new THREE.Group();

  const folderMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const backMat = new THREE.MeshBasicMaterial({ color: 0xd97706 });
  const paperMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const stampMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x232024 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.21), backMat);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.018, 0.18), paperMat);
  paper.position.y = 0.012;
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.20), folderMat);
  cover.position.y = 0.022;
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 0.03), folderMat);
  tab.position.set(-0.07, 0.022, -0.11);
  const stamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.006, 0.055), stampMat);
  stamp.position.set(0, 0.032, 0.02);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.022, 0.22), inkMat);
  edge.position.y = -0.002;

  group.add(edge, base, paper, cover, tab, stamp);

  function dispose() {
    group.removeFromParent();
    group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
    });
    folderMat.dispose();
    backMat.dispose();
    paperMat.dispose();
    stampMat.dispose();
    inkMat.dispose();
  }

  return { object: group, dispose };
}
