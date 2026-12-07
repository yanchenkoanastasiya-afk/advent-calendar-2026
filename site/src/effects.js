import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const TAU = Math.PI * 2;
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = value => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t); };

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
function plastic(color, options = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: .24, metalness: .06, clearcoat: 1, clearcoatRoughness: .15, ...options });
}
function tubeBetween(start, end, radius, material, parent) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const result = mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 16), material, parent);
  result.position.copy(a).add(b).multiplyScalar(.5);
  result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  return result;
}

function makeCoin() {
  const coin = new THREE.Group();
  const gold = plastic('#ffc448', { metalness: .92, roughness: .22, envMapIntensity: 1.5 });
  const inset = plastic('#e9a621', { metalness: .88, roughness: .3 });
  const body = mesh(new THREE.CylinderGeometry(.56, .56, .13, 48), gold, coin);
  body.rotation.x = Math.PI / 2;
  for (const direction of [1, -1]) {
    const face = new THREE.Group();
    face.rotation.y = direction === 1 ? 0 : Math.PI;
    coin.add(face);
    mesh(new THREE.CircleGeometry(.49, 48), inset, face, 0, 0, .068);
    mesh(new THREE.TorusGeometry(.5, .033, 8, 48), gold, face, 0, 0, .076);
    mesh(new THREE.TorusGeometry(.44, .009, 6, 48), gold, face, 0, 0, .08);
    // Raised ruble sign, built as geometry so it catches the light while turning.
    mesh(new THREE.BoxGeometry(.065, .59, .025), gold, face, -.125, -.005, .092);
    mesh(new THREE.BoxGeometry(.36, .045, .025), gold, face, -.025, -.16, .092);
    const bowl = new THREE.Shape();
    bowl.moveTo(-.14, .29); bowl.lineTo(.055, .29);
    bowl.bezierCurveTo(.34, .29, .34, -.055, .055, -.055);
    bowl.lineTo(-.14, -.055); bowl.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-.07, .225); hole.lineTo(.05, .225);
    hole.bezierCurveTo(.23, .225, .23, .012, .05, .012);
    hole.lineTo(-.07, .012); hole.closePath(); bowl.holes.push(hole);
    mesh(new THREE.ExtrudeGeometry(bowl, { depth: .025, bevelEnabled: false, curveSegments: 12 }), gold, face, 0, 0, .08);
  }
  return coin;
}

function makePacifier(color) {
  const pacifier = new THREE.Group();
  const shell = plastic(color);
  const accent = plastic('#fff9ec', { roughness: .16 });
  const shield = new THREE.Shape();
  shield.moveTo(0, .22);
  shield.bezierCurveTo(.32, .59, .85, .42, .84, -.04);
  shield.bezierCurveTo(.83, -.47, .28, -.59, 0, -.34);
  shield.bezierCurveTo(-.28, -.59, -.83, -.47, -.84, -.04);
  shield.bezierCurveTo(-.85, .42, -.32, .59, 0, .22);
  for (const x of [-.47, .47]) {
    const hole = new THREE.Path(); hole.absellipse(x, -.035, .105, .13, 0, TAU, true); shield.holes.push(hole);
  }
  mesh(new THREE.ExtrudeGeometry(shield, { depth: .1, bevelEnabled: true, bevelSize: .045, bevelThickness: .045, bevelSegments: 3, curveSegments: 16 }), shell, pacifier);
  const silicone = plastic('#ffe7bf', { transparent: true, opacity: .8, transmission: .1, roughness: .12, metalness: 0 });
  const nipple = mesh(new THREE.LatheGeometry([
    new THREE.Vector2(.27, 0), new THREE.Vector2(.25, .12), new THREE.Vector2(.14, .3),
    new THREE.Vector2(.16, .48), new THREE.Vector2(.24, .65), new THREE.Vector2(.21, .86),
    new THREE.Vector2(.12, .98), new THREE.Vector2(0, 1.01),
  ], 32), silicone, pacifier, 0, -.025, -.02);
  nipple.rotation.x = -Math.PI / 2;
  const button = mesh(new THREE.SphereGeometry(.24, 20, 12), accent, pacifier, 0, -.02, .16);
  button.scale.set(1, .9, .45);
  const ring = mesh(new THREE.TorusGeometry(.34, .075, 10, 40), shell, pacifier, 0, -.4, .26);
  ring.rotation.x = -.3;
  return pacifier;
}

function rainScene(scene, kind) {
  const prototypes = kind === 'coins' ? [makeCoin()] : ['#ffc6d9', '#b9ebdb', '#cabafa', '#a8d7fc'].map(makePacifier);
  const particles = Array.from({ length: kind === 'coins' ? 26 : 20 }, (_, index) => {
    const object = prototypes[index % prototypes.length].clone(true);
    scene.add(object);
    return { object, index, phase: (Math.sin(index * 17.13 + .7) * 43758.5453) % 1 + 1, duration: 6.5 + (index % 5) * .63 };
  });
  return {
    update(time, width, height) {
      const mobile = width < 700;
      const worldWidth = 10 * width / height;
      particles.forEach(({ object, index, phase, duration }) => {
        object.visible = !mobile || index < (kind === 'coins' ? 15 : 12);
        const progress = (phase + time / duration) % 1;
        const lane = ((index * .38196601125) % 1) * .96 + .02;
        object.position.set((lane - .5) * worldWidth + Math.sin(time * .65 + index) * .18, 6.3 - progress * 12.6, Math.sin(index * 2.4) * .8);
        object.rotation.set(index * .62 + time * .72, index * 1.1 + time * 1.12, Math.sin(index) * .7 + time * .3);
        object.scale.setScalar((kind === 'coins' ? .64 : .43) + (index % 4) * .065);
      });
    },
  };
}

function makePitcher(color) {
  const pitcher = new THREE.Group();
  const ceramic = plastic('#fff1dc');
  const belly = mesh(new THREE.SphereGeometry(.5, 24, 16), ceramic, pitcher, -.57, .41, 0);
  belly.scale.set(1, .93, .85);
  mesh(new THREE.CylinderGeometry(.35, .43, .48, 32, 1, true), ceramic, pitcher, -.57, .68, 0);
  const opening = mesh(new THREE.TorusGeometry(.35, .035, 8, 32), ceramic, pitcher, -.57, .92, 0);
  opening.rotation.x = Math.PI / 2;
  const liquid = mesh(new THREE.CircleGeometry(.32, 32), plastic(color), pitcher, -.57, .91, 0);
  liquid.rotation.x = -Math.PI / 2;
  const handle = mesh(new THREE.TorusGeometry(.29, .07, 8, 28), ceramic, pitcher, -1.02, .5, 0);
  handle.scale.y = 1.2;
  tubeBetween([-.26, .65, 0], [0, 0, 0], .13, ceramic, pitcher);
  const mouth = mesh(new THREE.TorusGeometry(.125, .025, 8, 24), ceramic, pitcher, 0, 0, 0);
  mouth.rotation.x = Math.PI / 2;
  return pitcher;
}

function makeDrink(kind, color) {
  const group = new THREE.Group();
  const glass = plastic('#e8faff', { transparent: true, opacity: .23, roughness: .09, metalness: .1, depthWrite: false, side: THREE.DoubleSide });
  const rimMaterial = plastic('#eefbff', { transparent: true, opacity: .72, roughness: .13 });
  const profile = [[.47, .03], [.48, .1], [.62, 1.84], [.625, 1.89], [.59, 1.89], [.45, .13], [.02, .13]].map(([x, y]) => new THREE.Vector2(x, y));
  mesh(new THREE.LatheGeometry(profile, 40), glass, group);
  for (const [radius, y] of [[.62, 1.88], [.47, .055]]) {
    const rim = mesh(new THREE.TorusGeometry(radius, .025, 8, 40), rimMaterial, group, 0, y, 0);
    rim.rotation.x = Math.PI / 2;
  }
  const drinkMaterial = plastic(color, { roughness: kind === 'juice' ? .18 : .28, metalness: 0 });
  const liquid = mesh(new THREE.CylinderGeometry(.57, .445, 1.65, 40), drinkMaterial, group);
  const surfaceMaterial = plastic(kind === 'coffee' ? '#d9ac72' : kind === 'milkshake' ? '#ffdce7' : '#ffc12b', { roughness: .48 });
  const surface = mesh(new THREE.CylinderGeometry(.565, .565, .045, 40), surfaceMaterial, group);
  const bubbles = new THREE.Group(); group.add(bubbles);
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.4, radius = .43 * Math.sqrt((i + .5) / 13);
    const bubble = mesh(new THREE.SphereGeometry(.025 + (i % 3) * .012, 8, 6), surfaceMaterial, bubbles, Math.cos(angle) * radius, .022, Math.sin(angle) * radius);
    bubble.scale.y = .3;
  }
  if (kind === 'juice') {
    const orange = plastic('#ff8c17');
    const pulp = plastic('#ffd55b');
    const slice = mesh(new THREE.CylinderGeometry(.25, .25, .07, 32), orange, group, .48, 1.83, .11);
    slice.rotation.z = .3; slice.rotation.x = Math.PI / 2;
    const inside = mesh(new THREE.CircleGeometry(.21, 32), pulp, slice, 0, .039, 0); inside.rotation.x = -Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const angle = i * TAU / 8;
      tubeBetween([0, .041, 0], [Math.cos(angle) * .2, .041, Math.sin(angle) * .2], .008, rimMaterial, slice);
    }
  }
  if (kind === 'milkshake') {
    const straw = tubeBetween([.3, .48, -.1], [.51, 2.4, -.1], .045, plastic('#ff91bc'), group);
    for (let i = 0; i < 7; i++) {
      const stripe = mesh(new THREE.CylinderGeometry(.047, .047, .09, 12), plastic('#fff8ed'), straw, 0, -.7 + i * .23, 0);
      stripe.rotation.y = .2;
    }
  }
  const pitcher = makePitcher(color); pitcher.position.set(0, 3.05, 0); group.add(pitcher);
  const stream = mesh(new THREE.CylinderGeometry(.045, .062, 1, 12), drinkMaterial, group);
  const splashes = Array.from({ length: 5 }, (_, i) => mesh(new THREE.SphereGeometry(.035, 8, 6), drinkMaterial, group));
  return { group, liquid, surface, bubbles, pitcher, stream, splashes, update(time, index) {
    const phase = ((time + index * .55) % 7.6) / 7.6;
    const entry = smooth(phase / .09);
    const exit = smooth((phase - .91) / .09);
    group.position.y = -4.5 * (1 - entry + exit);
    const fill = smooth((phase - .15) / .53);
    const level = .045 + fill * .92;
    liquid.scale.y = level; liquid.position.y = .13 + .825 * level;
    surface.position.y = .15 + 1.65 * level;
    surface.scale.setScalar(mix(.79, 1, level));
    bubbles.position.y = surface.position.y + .025;
    const pouring = phase > .15 && phase < .7;
    pitcher.rotation.z = -.25 + smooth((phase - .09) / .08) * .32 - smooth((phase - .7) / .1) * .6;
    pitcher.position.y = 3.05 + smooth((phase - .8) / .1) * 2;
    pitcher.visible = phase < .91;
    stream.visible = pouring;
    const streamLength = 3.05 - surface.position.y;
    stream.scale.set(1 + Math.sin(time * 16) * .07, streamLength, 1);
    stream.position.set(0, surface.position.y + streamLength / 2, 0);
    splashes.forEach((drop, i) => {
      const p = (time * 2 + i * .2) % 1, angle = i * 2.4;
      drop.visible = pouring;
      drop.position.set(Math.cos(angle) * p * .21, surface.position.y + Math.sin(p * Math.PI) * .13, Math.sin(angle) * p * .21);
      drop.scale.setScalar(1 - p * .7);
    });
  } };
}

function drinksScene(scene) {
  const drinks = [makeDrink('coffee', '#63351e'), makeDrink('milkshake', '#eea0bb'), makeDrink('juice', '#ffae16')];
  drinks.forEach(({ group }) => scene.add(group));
  return { update(time, width, height) {
    const spacing = Math.min(3.4, (4.4 * width / height) / 3.5);
    drinks.forEach((drink, i) => {
      drink.group.position.x = (i - 1) * spacing + .22;
      drink.group.rotation.y = (i - 1) * -.16;
      drink.update(time, i);
    });
  } };
}

/** A single, disposable scene per open card; no rendering continues behind the calendar. */
export function createCardEffect(host, kind, initiallyPaused = false) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' }); }
  catch { return createCSSEffect(host, kind, initiallyPaused); }
  const scene = new THREE.Scene();
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environmentTarget = pmrem.fromScene(environment, .025);
  scene.environment = environmentTarget.texture;
  environment.dispose(); pmrem.dispose();
  scene.add(new THREE.HemisphereLight('#fff8e9', '#8198c3', 2.5));
  const key = new THREE.DirectionalLight('#fff5d8', 3.2); key.position.set(-5, 9, 8); scene.add(key);
  const rim = new THREE.DirectionalLight('#d5e7ff', 2); rim.position.set(7, 4, -5); scene.add(rim);
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, .1, 100);
  const content = kind === 'drinks' ? drinksScene(scene) : rainScene(scene, kind);
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.dataset.renderer = 'webgl';
  let width = 1, height = 1, paused = true, disposed = false, frame = 0, previous = 0;
  let elapsed = initiallyPaused ? (kind === 'drinks' ? 4.5 : 1.6) : 0;
  function draw() { content.update(elapsed, width, height); renderer.render(scene, camera); }
  function resize() {
    width = Math.max(host.clientWidth, 1); height = Math.max(host.clientHeight, 1);
    const halfHeight = kind === 'drinks' ? 2.2 : 5;
    camera.left = -halfHeight * width / height; camera.right = -camera.left;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    if (kind === 'drinks') { camera.position.set(0, 5.2, 20); camera.lookAt(0, 1.8, 0); }
    else { camera.position.set(0, 0, 30); camera.lookAt(0, 0, 0); }
    camera.updateProjectionMatrix(); renderer.setSize(width, height, false); draw();
  }
  function tick(now) {
    if (paused || disposed) return;
    if (previous) elapsed += Math.min((now - previous) / 1000, .05);
    previous = now; draw(); frame = requestAnimationFrame(tick);
  }
  function setPaused(value) {
    if (disposed || paused === value) return;
    paused = value; host.dataset.paused = String(value); previous = 0;
    cancelAnimationFrame(frame);
    if (!paused) frame = requestAnimationFrame(tick);
  }
  const observer = new ResizeObserver(resize); observer.observe(host);
  resize(); host.dataset.paused = String(initiallyPaused); setPaused(initiallyPaused);
  return {
    setPaused,
    dispose() {
      disposed = true; cancelAnimationFrame(frame); observer.disconnect();
      const resources = new Set();
      scene.traverse(object => {
        if (object.geometry) resources.add(object.geometry);
        if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) resources.add(material);
      });
      for (const resource of resources) resource.dispose();
      environmentTarget.dispose(); renderer.dispose(); renderer.forceContextLoss();
      host.replaceChildren();
    },
  };
}

// Keep the decorative loop available on devices with hardware rendering disabled.
function createCSSEffect(host, kind, initiallyPaused) {
  host.dataset.renderer = 'css';
  const count = kind === 'drinks' ? 3 : 14;
  for (let i = 0; i < count; i++) {
    const item = document.createElement('div');
    item.className = `effect-fallback ${kind}`;
    item.style.setProperty('--i', i);
    item.style.setProperty('--fall-time', `${7 + i % 4}s`);
    item.style.setProperty('--fall-delay', `${-i * .71}s`);
    item.style.setProperty('--x', `${(i * 37 + 6) % 97}%`);
    const shape = document.createElement('span'); shape.className = 'effect-fallback-shape';
    if (kind === 'coins') shape.textContent = '₽';
    else {
      const parts = kind === 'pacifiers' ? ['nipple', 'shield', 'ring'] : ['stream', 'glass', 'liquid'];
      for (const name of parts) { const part = document.createElement('i'); part.className = `fallback-${name}`; shape.append(part); }
    }
    item.append(shape); host.append(item);
  }
  const setPaused = value => { host.dataset.paused = String(value); };
  setPaused(initiallyPaused);
  return { setPaused, dispose() { host.replaceChildren(); } };
}
