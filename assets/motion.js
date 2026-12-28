// Ancilla Dynamics V2 motion.
// 1. Reveals and header color. 2. Hero film on a 2D canvas. 3. One live 3D emblem for the whole page.
// The emblem stays on the center line of the screen, behind the words, on every page and at every scroll.
// It runs on its own clock. Scroll can add to the motion, but a still thumb never stops it.

const INK = "#0B0F14", STONE = "#E8E2D6", LUMEN = "#7EB8C9";

const root = document.documentElement;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);

const header = $(".site-header");
let live = $("#emblem-webgl-canvas"); // startFallback swaps in a fresh canvas
const filmCanvas = $("#hero-film-canvas");
const hero = $(".opening");
const heroStage = $(".opening__stage");
const heroCopy = $(".opening__copy");
const berth = $(".berth");

/* ---------- Reveals ---------- */

const revealer = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
  entry.target.classList.add("is-in");
  revealer.unobserve(entry.target);
}), { rootMargin: "0px 0px -8% 0px" });
$$("[data-reveal], .ledger > li").forEach((el) => revealer.observe(el));

/* ---------- The emblem's own clock. Film and 3D share it, so they breathe together ---------- */

let playing = !reduce; // with reduced motion the emblem rests until someone presses "Play motion"
const life = { clock: 0, last: 0 };
const breath = () => 1.02 + 0.024 * Math.sin(life.clock * 1.35);
const lift = () => 0.026 * Math.sin(life.clock * 1.15); // share of the emblem's height, up is positive
const sway = () => 0.42 * Math.sin(life.clock * 0.95) + 0.09 * Math.sin(life.clock * 0.41);

/* ---------- Page geometry. Measured on resize, read on every frame ---------- */

const EMBLEM_RATIO = 0.52; // width / height, with a little air for the sway

const page = { w: 0, h: 0, head: 0, wide: false, size: 0, tides: [], words: [], berth: null, film: null };

function measure() {
  const y = scrollY;
  page.w = live.clientWidth;
  page.h = live.clientHeight;
  page.head = header.offsetHeight;
  page.wide = matchMedia("(min-width: 900px)").matches;
  page.tides = $$(".tide").map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + y, height: r.height, to: el.classList.contains("tide--to-stone") ? 1 : 0 };
  });
  page.film = null;
  if (filmCanvas && !reduce) {
    const h = hero.getBoundingClientRect();
    page.film = { top: h.top + y, travel: Math.max(1, h.height - heroStage.offsetHeight), bottom: h.bottom + y };
  }
  // On phones the emblem starts in the space above the opening words.
  page.berth = null;
  if (!page.wide && berth && berth.offsetHeight) {
    const b = berth.getBoundingClientRect(), s = heroStage.getBoundingClientRect();
    page.berth = { y: (b.top + b.bottom) / 2 - s.top, height: b.height };
  }
  // On desktop the words frame the emblem: at most 30vw wide, between two columns. See --side in styles.css.
  const free = page.h - page.head;
  page.size = page.wide
    ? Math.min(page.w * 0.3 / EMBLEM_RATIO, free * 0.92)
    : Math.min(page.w * 0.86 / EMBLEM_RATIO, free * (page.berth ? 0.74 : 0.9));

  // Words that pass in front of the emblem. Framed blocks and the film's own copy never do.
  const half = page.size * EMBLEM_RATIO / 2;
  page.words = $$(".col > *, .opening__copy")
    .filter((el) => !(page.wide && el.closest(".opening, .showcase, .closing, .ledger, .door")))
    .filter((el) => !(page.film && el.closest(".opening")))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height && r.right > page.w / 2 - half && r.left < page.w / 2 + half)
    .map((r) => ({ top: r.top + y, bottom: r.bottom + y }));
}

/* ---------- Where the emblem stands. x and y are its center, h is its height, in CSS pixels ---------- */

function place(scroll) {
  const pose = { x: page.w / 2, y: page.head + (page.h - page.head) / 2, h: page.size };
  if (!page.berth) return pose;
  // Phones: from the space above the opening words down to the middle of the screen. x never changes.
  const from = page.film ? page.film.top + page.film.travel * 0.1 : 0;
  const to = page.film ? page.film.top + page.film.travel * 0.8 : page.h * 0.7;
  const q = smooth((scroll - from) / (to - from));
  pose.y = lerp(page.berth.y, pose.y, q);
  pose.h = lerp(Math.min(page.berth.height - 48, pose.h), pose.h, q);
  return pose;
}

// 0 on Ink, 1 on Stone, and every step between while a tide passes behind the emblem.
function groundAt(docY) {
  let ground = 0;
  for (const tide of page.tides) {
    if (docY < tide.top) continue;
    ground = lerp(ground, tide.to, smooth((docY - tide.top) / tide.height));
  }
  return ground;
}

// The emblem is at full strength in open space and steps back behind words, so they stay easy to read.
const VEIL_INK = 0.5, VEIL_STONE = 0.4;

function presence(scroll, pose, ground) {
  const top = scroll + pose.y - pose.h / 2, bottom = top + pose.h;
  let hidden = 0;
  for (const box of page.words) hidden += Math.max(0, Math.min(bottom, box.bottom + 16) - Math.max(top, box.top - 16));
  const cover = Math.max(smooth(hidden / (pose.h * 0.1)), emblem.crossing);
  return lerp(1, lerp(VEIL_INK, VEIL_STONE, ground), cover);
}

/* ---------- Film frames. The hero uses them, and so does the fallback ---------- */

const reel = matchMedia("(min-width: 900px)").matches ? { dir: "film-desktop", count: 68 } : { dir: "film-mobile", count: 54 };
reel.frames = new Array(reel.count).fill(null);
reel.filled = false;
reel.first = null;

async function loadFrame(index) {
  const image = new Image();
  image.src = `/assets/emblem/${reel.dir}/f-${String(index + 1).padStart(3, "0")}.webp`;
  await image.decode();
  reel.frames[index] = self.createImageBitmap ? await createImageBitmap(image) : image;
}

const openReel = () => (reel.first ||= loadFrame(0).catch(() => {}));

// Coarse to fine, so an early scroll already has frames across the whole film.
function fillReel() {
  if (reel.filled) return;
  reel.filled = true;
  const queue = [];
  for (const step of saveData ? [8, 4] : [8, 4, 2, 1]) {
    for (let i = 0; i < reel.count; i += step) if (!queue.includes(i)) queue.push(i);
  }
  if (!queue.includes(reel.count - 1)) queue.splice(1, 0, reel.count - 1);
  queue.shift(); // frame 1 is already here
  const worker = async () => {
    while (queue.length) await loadFrame(queue.shift()).catch(() => {});
  };
  for (let i = 0; i < 5; i++) worker();
}

// Draws the film at 0..1, blending the two nearest frames that have loaded.
function paintReel(context, at, left, top, w, h, alpha = 1) {
  const { frames, count } = reel;
  const spot = clamp(at) * (count - 1);
  let a = Math.floor(spot), b = a + 1;
  while (a >= 0 && !frames[a]) a--;
  while (b < count && !frames[b]) b++;
  if (a < 0) a = b;
  if (!frames[a]) return false;
  context.globalAlpha = alpha;
  context.drawImage(frames[a], left, top, w, h);
  const mix = frames[b] && b !== a ? (spot - a) / (b - a) : 0;
  if (mix > 0.02) {
    context.globalAlpha = alpha * mix;
    context.drawImage(frames[b], left, top, w, h);
  }
  context.globalAlpha = 1;
  return true;
}

// The armor opens and closes on its own, about every 8 seconds. The Lumen lights peak near 0.72.
const REEL_OPEN = 0.72;
const pingPong = () => 0.5 - 0.5 * Math.cos(life.clock * 0.75);

// The emblem fills 98.3 percent of the frame height and sits a hair above its middle.
const FRAME_FILL = 0.983, FRAME_MID = 0.497, FRAME_RATIO = 0.8;
const MATCH = 1.022; // the 3D scale that equals the film's size

/* ---------- Hero film: its own breathing loop, plus scroll ---------- */

const film = { progress: 0, opacity: 1, pose: null, shade: 1 };

function startFilm() {
  if (!filmCanvas) return;
  const context = filmCanvas.getContext("2d", { alpha: false });

  film.resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(filmCanvas.clientWidth * ratio), h = Math.round(filmCanvas.clientHeight * ratio);
    if (filmCanvas.width === w && filmCanvas.height === h) return;
    filmCanvas.width = w;
    filmCanvas.height = h;
  };

  film.draw = () => {
    // Scroll moves the film forward. The clock keeps it moving from wherever scroll left it.
    const base = clamp(film.progress / 0.86);
    const at = base + (1 - base) * REEL_OPEN * pingPong();
    const { x, y, h } = film.pose;
    const ratio = filmCanvas.width / filmCanvas.clientWidth;
    const fh = h * breath() / MATCH / FRAME_FILL * ratio, fw = fh * FRAME_RATIO;
    const left = x * ratio - fw / 2, top = (y - lift() * h) * ratio - fh * FRAME_MID;
    context.fillStyle = INK;
    context.fillRect(0, 0, filmCanvas.width, filmCanvas.height);
    if (!paintReel(context, at, left, top, fw, fh, film.shade)) return;
    // Melt the frame edges into Ink.
    const melt = (x0, y0, x1, y1, box) => {
      const edge = context.createLinearGradient(x0, y0, x1, y1);
      edge.addColorStop(0, INK);
      edge.addColorStop(1, "rgba(11, 15, 20, 0)");
      context.fillStyle = edge;
      context.fillRect(...box);
    };
    const side = fw * 0.13, cap = fh * 0.012;
    melt(left, 0, left + side, 0, [left - 1, top - 1, side + 1, fh + 2]);
    melt(left + fw, 0, left + fw - side, 0, [left + fw - side, top - 1, side + 1, fh + 2]);
    melt(0, top, 0, top + cap, [left - 1, top - 1, fw + 2, cap + 1]);
    melt(0, top + fh, 0, top + fh - cap, [left - 1, top + fh - cap, fw + 2, cap + 1]);
  };

  film.resize();
  return openReel().then(() => {
    draw(performance.now());
    if (!reduce) fillReel();
  });
}

function stepFilm(scroll) {
  if (page.film) film.progress = clamp((scroll - page.film.top) / page.film.travel);
  film.pose = place(page.film ? scroll : 0);

  // Phones: the opening words leave before the emblem takes the middle of the screen.
  let gone = 0;
  if (page.film && !page.wide) {
    gone = smooth((film.progress - 0.06) / 0.2);
    heroCopy.style.opacity = String(1 - gone);
    heroCopy.style.transform = `translate3d(0, ${24 * gone}px, 0)`;
    heroCopy.style.visibility = gone > 0.98 ? "hidden" : "";
  } else {
    heroCopy.style.cssText = "";
  }
  // Phones held sideways have no space above the words, so the film steps back behind them.
  film.shade = page.wide || page.berth ? 1 : lerp(VEIL_INK, 1, gone);

  // The live emblem waits underneath in the same place. Fading the film hands over to it.
  const handoff = page.film ? smooth((film.progress - 0.86) / 0.12) : 1;
  film.opacity = 1 - handoff * emblem.ready;
  filmCanvas.style.opacity = String(film.opacity);
  if (film.opacity > 0 && !(page.film && scroll > page.film.bottom)) film.draw();
}

/* ---------- Live 3D emblem ---------- */

// crossing: 0..1 while a showcase panel slides in front of the emblem.
const emblem = { ready: 0, render: null, resize: null, lean: 0, crossing: 0 };

// Fades the emblem in when it starts, and again after a lost GPU context comes back.
function fadeIn() {
  let born = 0;
  return (now) => {
    if (!born) born = now;
    emblem.ready = smooth((now - born) / 700);
  };
}

function studio(THREE, renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(STONE).multiplyScalar(0.2);
  const panel = (color, power, w, h, x, y, z) => {
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(STONE, 9, 4, 5, -3.2, 2.4, 3.4);
  panel(STONE, 5, 2.4, 5, 3.6, 1.2, 2.4);
  panel(LUMEN, 5, 0.9, 5, 2.6, 0.2, -3.6);
  panel(LUMEN, 3, 0.9, 5, -2.8, -0.4, -3.4);
  panel(STONE, 5, 3, 2, 0, 3.4, 2.2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(room, 0.035).texture;
  pmrem.dispose();
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return texture;
}

// Some Android GPUs refuse the first request, so ask again for less.
function openContext(canvas) {
  const base = { alpha: true, depth: true, stencil: false, premultipliedAlpha: true };
  const context = canvas.getContext("webgl2", { ...base, antialias: true, powerPreference: "high-performance" })
    || canvas.getContext("webgl2", { ...base, antialias: false });
  if (!context) throw new Error("WebGL 2 is not available.");
  return context;
}

async function startEmblem({ THREE, GLTFLoader, DRACOLoader }) {
  const canvas = live;
  const renderer = new THREE.WebGLRenderer({ canvas, context: openContext(canvas), alpha: true });
  let lost = false, lostFor = 0, fade = fadeIn();
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault(); // tells the browser we want the context back
    lost = true;
    lostFor = 0;
  });

  const draco = new DRACOLoader().setDecoderPath("/assets/vendor/draco/");
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync("/assets/emblem/ancilla-emblem-h35.glb");
  draco.dispose();

  let quality = 1, slow = 0;
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5) * quality);
    renderer.setSize(page.w, page.h, false);
  };

  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(new THREE.Color(INK), 0);

  const scene = new THREE.Scene();
  scene.environment = studio(THREE, renderer);
  const light = (color, x, y, z) => {
    const item = new THREE.DirectionalLight(color, 1);
    item.position.set(x, y, z);
    scene.add(item);
    return item;
  };
  const key = light(STONE, -1.4, 2.2, 3.4), fill = light(STONE, 2.2, 0.6, 2.8);
  const rim = light(LUMEN, 1.6, 1.4, -2.8), sweep = light(LUMEN, 0, 0.3, 2.2);

  // The Lumen lights in the armor breathe. Only the blue parts of the texture glow.
  const glow = { value: 0 };
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = glow;
      shader.fragmentShader = "uniform float uGlow;\n" + shader.fragmentShader
        // Satin metal, to match the film.
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = max(roughnessFactor, 0.42);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.03, 0.2, diffuseColor.b - diffuseColor.r) * uGlow;");
    };
  });
  const body = new THREE.Group();
  body.add(gltf.scene);
  scene.add(body);

  // The camera only sees a box around the emblem. Moving that box moves the emblem without bending it.
  const VIEW = 1.25, ASPECT = 0.76, FOV = 20;
  const camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.1, 20);
  camera.position.z = 0.98 * VIEW / 2 / Math.tan(FOV * Math.PI / 360);

  resize();
  try {
    await Promise.race([renderer.compileAsync(scene, camera), wait(4000)]);
  } catch {
    renderer.compile(scene, camera);
  }

  canvas.addEventListener("webglcontextrestored", () => {
    // three.js uploads meshes and textures again by itself. The baked reflections are ours to redo.
    scene.environment = studio(THREE, renderer);
    resize();
    fade = fadeIn();
    lost = false;
  });

  let last = performance.now(), lastScroll = scrollY, push = 0;
  emblem.resize = resize;
  emblem.render = (now, scroll, dt) => {
    if (lost) {
      emblem.ready = 0;
      canvas.style.opacity = "0";
      lostFor += dt;
      if (lostFor > 5) startFallback();
      return;
    }
    // Slow phone: draw fewer pixels, keep moving.
    if (now - last > 40 && now - last < 400) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 45 && quality > 0.6) { quality *= 0.8; slow = 0; resize(); }
    last = now;

    push = lerp(push, clamp((scroll - lastScroll) / Math.max(dt, 0.008) / 5200, -0.2, 0.2), 1 - Math.exp(-5 * dt));
    lastScroll = scroll;
    if (film.opacity === 1 && filmCanvas && emblem.ready === 1) return; // the film covers it
    fade(now);

    const pose = place(scroll), t = life.clock;
    const ground = groundAt(scroll + pose.y);
    canvas.style.opacity = (emblem.ready * presence(scroll, pose, ground)).toFixed(3);

    // Face forward for the handoff, then start to sway. Scroll only adds a little on top.
    const free = (reduce ? 0.5 : 1) * (page.film ? smooth((scroll - page.film.top - page.film.travel * 0.9) / (page.h * 0.35)) : 1);
    const yaw = free * (sway() + (reduce ? 0 : 0.12 * Math.sin(scroll / page.h * 1.1) + emblem.lean));
    const pitch = free * (0.07 * Math.sin(t * 0.7) + (reduce ? 0 : push));
    // The emblem is flat, so it turns wide but never shows its thin edge.
    body.rotation.set(pitch, 1.05 * Math.tanh(yaw / 1.05), 0.022 * free * Math.sin(t * 0.6));
    body.position.y = lift();
    body.scale.setScalar(breath());

    // Lights travel around the armor, so the bevels shimmer even when nothing else moves.
    key.position.set(-1.4 + 1.6 * Math.sin(t * 0.7), 2.2 + 0.5 * Math.sin(t * 0.5), 3.4);
    rim.position.set(2.6 * Math.sin(t * 0.9 + 0.7), 1 + 0.7 * Math.cos(t * 0.6), -2.6);
    sweep.position.set(3.2 * Math.sin(t * 0.8), 0.3 + 0.8 * Math.cos(t * 0.55), 2.2);
    scene.environmentRotation.y = 0.35 * Math.sin(t * 0.5);
    glow.value = 1.375 + 0.525 * Math.sin(t * 1.35);

    renderer.toneMappingExposure = lerp(1.2, 1.12, ground);
    scene.environmentIntensity = lerp(1.35, 1.25, ground);
    key.intensity = 2.6 + 0.5 * Math.sin(t * 0.85);
    fill.intensity = lerp(1.6, 1.7, ground);
    rim.intensity = lerp(2.4, 1.4, ground);
    sweep.intensity = lerp(1.3, 1.1, ground);

    const vh = pose.h * VIEW, vw = vh * ASPECT;
    renderer.setViewport(pose.x - vw / 2, page.h - pose.y - vh / 2, vw, vh);
    renderer.render(scene, camera);
  };
  root.dataset.emblem = "live";
}

/* ---------- No WebGL: the film frames, cut out and kept moving on a 2D canvas ---------- */

let fallback = false;

async function startFallback() {
  if (fallback) return;
  fallback = true;
  emblem.ready = 0;
  emblem.render = emblem.resize = null;
  // A canvas that has held a WebGL context can never draw in 2D, so use a new one.
  const canvas = live.cloneNode(false);
  canvas.style.opacity = "0";
  live.replaceWith(canvas);
  live = canvas;

  const shape = new Image();
  shape.src = "/assets/emblem/ancilla-emblem-alpha.webp";
  try {
    await Promise.all([shape.decode(), openReel()]);
  } catch (error) {
    console.warn("The emblem frames did not load.", error);
    return;
  }
  if (playing) fillReel();

  const W = 540, H = 675;
  const sheet = () => {
    const el = document.createElement("canvas");
    el.width = W;
    el.height = H;
    return el;
  };
  // The outline of the emblem, a few pixels wider so the moving plates stay inside it.
  const mask = sheet(), pen = mask.getContext("2d");
  for (let i = 0; i < 8; i++) pen.drawImage(shape, 3 * Math.cos(i * Math.PI / 4), 3 * Math.sin(i * Math.PI / 4), W, H);
  const cut = sheet(), cutter = cut.getContext("2d");
  const context = canvas.getContext("2d");

  let ratio = 1;
  emblem.resize = () => {
    ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(page.w * ratio);
    canvas.height = Math.round(page.h * ratio);
  };
  emblem.resize();
  const fade = fadeIn();
  emblem.render = (now, scroll) => {
    if (film.opacity === 1 && filmCanvas && emblem.ready === 1) return; // the film covers it
    fade(now);
    const pose = place(scroll);
    canvas.style.opacity = (emblem.ready * presence(scroll, pose, groundAt(scroll + pose.y))).toFixed(3);

    cutter.clearRect(0, 0, W, H);
    paintReel(cutter, REEL_OPEN * pingPong(), 0, 0, W, H);
    cutter.globalCompositeOperation = "destination-in";
    cutter.drawImage(mask, 0, 0);
    cutter.globalCompositeOperation = "source-over";

    const fh = pose.h * breath() / MATCH / FRAME_FILL * ratio;
    const fw = fh * FRAME_RATIO * Math.cos(sway()); // narrower as it turns
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(cut, pose.x * ratio - fw / 2, (pose.y - lift() * pose.h) * ratio - fh * FRAME_MID, fw, fh);
  };
  root.dataset.emblem = "film";
}

/* ---------- Drifting headlines and the pinned showcase ---------- */

function startScroll({ gsap, ScrollTrigger, Lenis }) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  if (reduce) return;

  // Lines drift sideways, but only across the empty part of their own column.
  $$("[data-drift]").forEach((line, i) => {
    const room = () => Math.max(0, line.parentElement.clientWidth - line.offsetWidth);
    const shift = () => Math.min(room(), innerWidth * 0.16);
    const start = () => (page.wide ? -shift() / 2 : 0); // desktop lines are centered
    const odd = i % 2 === 1;
    gsap.fromTo(line, { x: () => start() + (odd ? shift() : 0) }, {
      x: () => start() + (odd ? 0 : shift()),
      ease: "none",
      scrollTrigger: { trigger: line, start: "top bottom", end: "bottom top", scrub: true, invalidateOnRefresh: true },
    });
  });

  const showcase = $(".showcase");
  if (showcase) {
    gsap.matchMedia().add("(min-width: 900px) and (min-height: 620px)", () => {
      const track = $(".showcase__track", showcase), panels = $$(".panel", showcase);
      const count = $(".showcase__count", showcase), bar = $(".showcase__bar i", showcase);
      const steps = panels.length - 1, REST = 0.3;
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: showcase, start: "top top", end: "bottom bottom", scrub: true, invalidateOnRefresh: true,
          onUpdate: (self) => {
            count.textContent = `0${Math.round(timeline.progress() * steps) + 1} / 0${panels.length}`;
            bar.style.transform = `scaleX(${self.progress})`;
            emblem.lean = 0.3 * Math.sin(self.progress * Math.PI * steps);
            // Each step rests, then slides. Only the slide puts words over the emblem.
            const slide = clamp(timeline.time() % (1 + REST) - REST);
            emblem.crossing = smooth(2.5 * Math.sin(Math.PI * slide));
          },
        },
      });
      for (let i = 1; i <= steps; i++) {
        timeline.to({}, { duration: REST }).to(track, { xPercent: -100 * i, duration: 1, ease: "power2.inOut" });
      }
      timeline.to({}, { duration: REST });
      return () => { emblem.lean = emblem.crossing = 0; };
    });
  }

  if (finePointer) {
    const lenis = new Lenis({ lerp: 0.11, autoRaf: false, anchors: { offset: -page.head - 24 } });
    lenis.on("scroll", ScrollTrigger.update);
    glide = (now) => lenis.raf(now);
  }
}
let glide = null;

/* ---------- One loop for everything ---------- */

function paintHeader(scroll) {
  const line = scroll + page.head / 2;
  const next = groundAt(line) > 0.5 ? "stone" : "ink";
  if (header.dataset.ground !== next) header.dataset.ground = next;
}

function draw(now) {
  const dt = clamp((now - life.last) / 1000, 0, 0.1);
  life.last = now;
  if (playing) life.clock += dt;
  const scroll = scrollY;
  paintHeader(scroll);
  if (filmCanvas) stepFilm(scroll);
  if (emblem.render) emblem.render(now, scroll, dt);
}

function tick(now) {
  requestAnimationFrame(tick); // first, so one bad frame cannot stop the loop
  if (glide) glide(now);
  draw(now);
}

function relayout() {
  const { w, h } = page;
  measure();
  if (film.resize) film.resize();
  if (emblem.resize && (w !== page.w || h !== page.h)) emblem.resize();
}

async function startEngine() {
  let engine;
  try {
    engine = await import("/assets/vendor/v2-engine.min.js");
    startScroll(engine);
  } catch (error) {
    root.classList.remove("js"); // the showcase falls back to a plain stack
    console.warn("Motion engine did not load.", error);
    startFallback();
    return;
  }
  try {
    await startEmblem(engine);
  } catch (error) {
    console.warn("The 3D emblem did not start. Using film frames.", error);
    startFallback();
  }
}

const toggles = $$(".motion-toggle");
const labelToggles = () => toggles.forEach((button) => {
  button.setAttribute("aria-pressed", String(!playing));
  button.textContent = playing ? "Pause motion" : "Play motion";
});
labelToggles();
toggles.forEach((button) => button.addEventListener("click", () => {
  playing = !playing;
  labelToggles();
  if (playing && reel.first) fillReel(); // reduced motion loads only the first frame up front
}));

if (live && header) {
  measure();
  new ResizeObserver(relayout).observe(document.body);
  addEventListener("resize", relayout);
  const painted = startFilm();
  requestAnimationFrame(tick);
  // Words and film paint first. The heavy 3D files come after them.
  const loaded = new Promise((done) => {
    if (document.readyState === "complete") done();
    else addEventListener("load", done, { once: true });
  });
  Promise.allSettled([painted, loaded, document.fonts.ready])
    .then(() => requestAnimationFrame(() => setTimeout(startEngine, 60)));
}
