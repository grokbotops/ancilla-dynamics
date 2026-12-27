import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import gsap from "gsap";
import ScrollTrigger from "gsap/ScrollTrigger";
import Lenis from "lenis";

const INK = "#0B0F14", STONE = "#E8E2D6", LUMEN = "#7EB8C9";
const YAW = 32 * Math.PI / 180;

function studio(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(INK);
  const panel = (color, power, w, h, x, y, z) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(STONE, 16, 4, 5, -3.2, 2.4, 3.4);
  panel(STONE, 8, 2, 5, 3.6, 1.2, 2.4);
  panel(LUMEN, 10, 0.7, 5, 2.6, 0.2, -3.6);
  panel(STONE, 6, 3, 2, 0, 3.4, 2.2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return texture;
}

export async function mount(chamber) {
  const host = chamber.querySelector(".chamber__visual");
  const fine = matchMedia("(pointer: fine)").matches;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;touch-action:pan-y";
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(fine ? Math.min(devicePixelRatio || 1, 1.5) : 1);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.45;
  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  const key = new THREE.DirectionalLight(STONE, 2.8);
  key.position.set(-1.4, 2.2, 3.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(STONE, 1.4);
  fill.position.set(2.2, 0.6, 2.8);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(LUMEN, 1.8);
  rim.position.set(1.6, 1.4, -2.8);
  scene.add(rim);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  const draco = new DRACOLoader().setDecoderPath("/assets/vendor/draco/");
  let gltf;
  try {
    gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync("/assets/emblem/ancilla-emblem-h35.glb");
  } catch (error) {
    renderer.dispose();
    throw error;
  } finally {
    draco.dispose();
  }
  const body = new THREE.Group();
  body.add(gltf.scene);
  scene.add(body);
  host.append(canvas);

  let target = 0, current = 0, visible = true, raf = 0, last = 0, dead = false;
  const paused = () => document.documentElement.dataset.paused === "true";

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.z = 1.85 * Math.max(1, 0.62 / camera.aspect);
    camera.updateProjectionMatrix();
    wake();
  }
  function tick(now) {
    raf = 0;
    if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    current += (target - current) * (1 - Math.exp(-6 * dt));
    const idle = paused() ? 0 : 1;
    const t = now / 1000 * Math.PI * 2;
    body.rotation.y = (current * 2 - 1) * YAW + idle * 0.026 * Math.sin(t / 9);
    body.position.y = idle * 0.012 * Math.sin(t / 7);
    renderer.render(scene, camera);
    if (idle || Math.abs(target - current) > 0.0005) raf = requestAnimationFrame(tick);
  }
  function wake() {
    if (raf || dead) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  gsap.registerPlugin(ScrollTrigger);
  const trigger = ScrollTrigger.create({ trigger: chamber, start: "top top", end: "bottom bottom",
    onUpdate: (self) => { target = self.progress; wake(); } });
  const lenis = fine ? new Lenis({ lerp: 0.12, autoRaf: false, anchors: true }) : null;
  const lenisTick = (time) => lenis.raf(time * 1000);
  if (lenis) { lenis.on("scroll", ScrollTrigger.update); gsap.ticker.add(lenisTick); gsap.ticker.lagSmoothing(0); }
  const watcher = new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; if (visible) wake(); });
  watcher.observe(host);
  const sizer = new ResizeObserver(resize);
  sizer.observe(host);
  chamber.addEventListener("click", wake);

  function destroy() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(raf);
    trigger.kill();
    watcher.disconnect();
    sizer.disconnect();
    document.removeEventListener("visibilitychange", wake);
    if (lenis) { gsap.ticker.remove(lenisTick); lenis.destroy(); }
    scene.environment.dispose();
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      Object.values(o.material).forEach((v) => { if (v && v.isTexture) v.dispose(); });
      o.material.dispose();
    });
    renderer.dispose();
    canvas.remove();
    chamber.dataset.chamber = "still";
  }
  document.addEventListener("visibilitychange", wake);
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); destroy(); });
  addEventListener("pagehide", destroy, { once: true });
  reduce.addEventListener("change", () => { if (reduce.matches) destroy(); });
  resize();
  chamber.dataset.chamber = "live";
}
