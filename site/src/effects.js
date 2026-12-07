import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const TAU = Math.PI * 2;
function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
function plastic(color, options = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: .24, metalness: .06, clearcoat: 1, clearcoatRoughness: .15, ...options });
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
  const content = rainScene(scene, kind);
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.dataset.renderer = 'webgl';
  let width = 1, height = 1, paused = true, disposed = false, frame = 0, previous = 0;
  let elapsed = initiallyPaused ? 1.6 : 0;
  function draw() { content.update(elapsed, width, height); renderer.render(scene, camera); }
  function resize() {
    width = Math.max(host.clientWidth, 1); height = Math.max(host.clientHeight, 1);
    const halfHeight = 5;
    camera.left = -halfHeight * width / height; camera.right = -camera.left;
    camera.top = halfHeight; camera.bottom = -halfHeight;
    camera.position.set(0, 0, 30); camera.lookAt(0, 0, 0);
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
  const count = 14;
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
      const parts = ['nipple', 'shield', 'ring'];
      for (const name of parts) { const part = document.createElement('i'); part.className = `fallback-${name}`; shape.append(part); }
    }
    item.append(shape); host.append(item);
  }
  const setPaused = value => { host.dataset.paused = String(value); };
  setPaused(initiallyPaused);
  return { setPaused, dispose() { host.replaceChildren(); } };
}
