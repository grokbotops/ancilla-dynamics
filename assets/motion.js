// Ancilla Dynamics V2 motion.
// 1. Reveals and header color. 2. Hero film on a 2D canvas. 3. One live 3D emblem for the whole page.
// The emblem never crosses words: it stays in its own column and only leaves it inside empty bands.

const INK = "#0B0F14", STONE = "#E8E2D6", LUMEN = "#7EB8C9";

const root = document.documentElement;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);

const header = $(".site-header");
const live = $("#emblem-webgl-canvas");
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

/* ---------- Page geometry. Measured on resize, read on every frame ---------- */

const page = { w: 0, h: 0, head: 0, wide: false, bands: [], firstSide: "right", film: null };

function measure() {
  const y = scrollY;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + y, bottom: r.bottom + y, height: r.height };
  };
  page.w = live.clientWidth;
  page.h = live.clientHeight;
  page.head = header.offsetHeight;
  page.wide = matchMedia("(min-width: 900px)").matches;
  page.bands = $$("[data-tide]").map((el) => {
    const [before, after] = el.dataset.tide.split(" ");
    return { ...box(el), before, after, to: el.classList.contains("tide--to-stone") ? 1 : 0, tide: true };
  });
  page.film = null;
  if (filmCanvas && !reduce) {
    const h = box(hero);
    const stage = heroStage.offsetHeight;
    page.film = { top: h.top, travel: Math.max(1, h.height - stage), bottom: h.bottom };
  }
  // On phones the space above the opening words is a band too.
  if (!page.wide && berth) {
    const b = berth.getBoundingClientRect(), s = heroStage.getBoundingClientRect(), top = box(hero).top;
    page.berth = b.height ? { top: top + b.top - s.top, bottom: top + b.bottom - s.top, height: b.height } : null;
    if (page.film) page.bands.unshift({ top: -1e6, bottom: page.film.bottom, height: 1e6, before: "right", after: "right" });
    else if (page.berth) page.bands.unshift({ ...page.berth, before: "right", after: "right" });
  }
}

/* ---------- Where the emblem stands. x and y are its center, h is its height, in CSS pixels ---------- */

const EMBLEM_RATIO = 0.52; // width / height, with a little air for the sway

function columns() {
  const { w, h, head, wide } = page;
  if (wide) {
    const tall = Math.min(w * 0.3 / EMBLEM_RATIO, (h - head) * 0.82);
    return { left: w * 0.18, right: w * 0.82, h: tall, transit: Math.min(tall, h * 0.5), open: (h - head) * 0.86, pad: 26 };
  }
  // Matches --gutter in styles.css. On phones the emblem leans past the right edge.
  const gutter = clamp(w * 0.22, 64, 200);
  const tall = Math.min(gutter / 0.62 / EMBLEM_RATIO, h * 0.5);
  const x = w - gutter + tall * EMBLEM_RATIO / 2;
  return { left: x, right: x, h: tall, transit: tall, open: Math.min(h * 0.62, w * 0.86 / EMBLEM_RATIO), pad: 14 };
}

function place(scroll) {
  const { w, h, head, bands } = page;
  const col = columns();
  const pose = { x: col[page.firstSide], y: head + (h - head) / 2, h: col.h, turn: 0 };
  let best = null;
  for (const band of bands) {
    const a = Math.max(head, band.top - scroll), b = Math.min(h, band.bottom - scroll);
    if ((band.top + band.bottom) / 2 - scroll < h / 2 && band.tide) pose.x = col[band.after];
    if (b > a && (!best || b - a > best.free)) best = { band, a, b, free: b - a };
  }
  if (!best) return pose;

  const { band, a, b, free } = best;
  const most = Math.min(band.height, h - head);
  const need = Math.min(col.transit + 2 * col.pad, most * 0.8);
  // Step 1: still in its column, slide and shrink until it fits inside the empty band.
  const settle = smooth((free / need - 0.3) / 0.7);
  pose.y = lerp(pose.y, (a + b) / 2, settle);
  pose.h = lerp(col.h, need - 2 * col.pad, settle);
  if (free <= need) return pose;
  // Step 2: it fits, so it can grow and leave the column.
  pose.h = Math.min(col.open, free - 2 * col.pad);
  const enter = h - need, exit = head + need - band.height;
  const u = clamp((enter - (band.top - scroll)) / (enter - exit));
  if (band.tide) pose.turn = Math.sin(Math.PI * 2 * u);
  pose.x = band.before === band.after || !page.wide
    ? lerp(col[band.before], w / 2, smooth((free - need) / (most * 0.97 - need)))
    : lerp(col[band.before], col[band.after], smooth(u));
  return pose;
}

// 0 on Ink, 1 on Stone, and every step between while a band passes behind the emblem.
function groundAt(docY) {
  let ground = 0;
  for (const band of page.bands) {
    if (!band.tide || docY < band.top) continue;
    ground = lerp(ground, band.to, smooth((docY - band.top) / band.height));
  }
  return ground;
}

/* ---------- Hero film: scroll scrubs still frames on a 2D canvas ---------- */

const film = { progress: 0, opacity: 1, pose: null };

function startFilm() {
  if (!filmCanvas) return;
  const context = filmCanvas.getContext("2d", { alpha: false });
  const set = matchMedia("(min-width: 900px)").matches ? { dir: "film-desktop", count: 68 } : { dir: "film-mobile", count: 54 };
  const frames = new Array(set.count).fill(null);
  let drawn = "";

  async function load(index) {
    const image = new Image();
    image.src = `/assets/emblem/${set.dir}/f-${String(index + 1).padStart(3, "0")}.webp`;
    await image.decode();
    frames[index] = self.createImageBitmap ? await createImageBitmap(image) : image;
    drawn = "";
  }

  // Coarse to fine, so an early scroll already has frames across the whole film.
  async function loadRest() {
    const queue = [];
    for (const step of saveData ? [8, 4] : [8, 4, 2, 1]) {
      for (let i = 0; i < set.count; i += step) if (!queue.includes(i)) queue.push(i);
    }
    if (!queue.includes(set.count - 1)) queue.splice(1, 0, set.count - 1);
    queue.shift(); // frame 1 is already here
    const worker = async () => {
      while (queue.length) await load(queue.shift()).catch(() => {});
    };
    await Promise.all(Array.from({ length: 5 }, worker));
  }

  const nearest = (index) => {
    for (let d = 0; d < set.count; d++) {
      if (frames[index - d]) return frames[index - d];
      if (frames[index + d]) return frames[index + d];
    }
    return null;
  };

  film.resize = () => {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(filmCanvas.clientWidth * ratio), h = Math.round(filmCanvas.clientHeight * ratio);
    if (filmCanvas.width === w && filmCanvas.height === h) return;
    filmCanvas.width = w;
    filmCanvas.height = h;
    drawn = "";
  };

  film.draw = () => {
    const at = clamp(film.progress / 0.9) * (set.count - 1);
    const index = Math.floor(at), mix = at - index;
    const { x, y, h } = film.pose;
    const key = [at.toFixed(2), x.toFixed(1), y.toFixed(1), h.toFixed(1)].join();
    if (key === drawn) return;
    const first = nearest(index);
    if (!first) return;
    drawn = key;
    const ratio = filmCanvas.width / filmCanvas.clientWidth;
    // The emblem fills 98.3 percent of the frame height and sits a hair above its middle.
    const fh = h / 0.983 * ratio, fw = fh * 0.8;
    const left = x * ratio - fw / 2, top = y * ratio - fh * 0.497;
    context.globalAlpha = 1;
    context.fillStyle = INK;
    context.fillRect(0, 0, filmCanvas.width, filmCanvas.height);
    context.drawImage(first, left, top, fw, fh);
    if (mix > 0.02 && frames[index] && frames[index + 1]) {
      context.globalAlpha = mix;
      context.drawImage(frames[index + 1], left, top, fw, fh);
      context.globalAlpha = 1;
    }
    // Melt the frame edges into Ink.
    for (const [from, to] of [[left - 1, left + fw * 0.13], [left + fw + 1, left + fw * 0.87]]) {
      const edge = context.createLinearGradient(from, 0, to, 0);
      edge.addColorStop(0, INK);
      edge.addColorStop(1, "rgba(11, 15, 20, 0)");
      context.fillStyle = edge;
      context.fillRect(Math.min(from, to), top - 1, Math.abs(to - from), fh + 2);
    }
  };

  film.resize();
  return load(0).then(() => {
    draw(performance.now());
    if (!reduce) loadRest();
  });
}

function stepFilm(scroll) {
  const { h, head, wide } = page;
  let start, end;
  if (page.film) {
    film.progress = clamp((scroll - page.film.top) / page.film.travel);
    end = place(page.film.top + page.film.travel);
    if (wide) {
      const tall = Math.min(h * 1.16, page.w * 0.37 / EMBLEM_RATIO);
      start = { x: page.w * 0.82, y: head + 14 + tall / 2, h: tall };
    }
  } else {
    end = place(0);
  }
  if (!wide && !page.berth) {
    const col = columns();
    start = { x: col.right, y: head + (h - head) / 2, h: col.h };
  } else if (!wide) {
    const tall = Math.min(page.berth.height - 32, columns().open);
    start = { x: page.w / 2, y: (page.berth.top + page.berth.bottom) / 2, h: tall };
  }
  const q = page.film && start ? smooth(wide ? film.progress / 0.86 : (film.progress - 0.26) / 0.6) : 1;
  film.pose = q < 1 ? { x: lerp(start.x, end.x, q), y: lerp(start.y, end.y, q), h: lerp(start.h, end.h, q) } : end;

  // Phones: the opening words leave before the emblem takes the middle of the screen.
  if (page.film && !wide) {
    const gone = smooth((film.progress - 0.06) / 0.2);
    heroCopy.style.opacity = String(1 - gone);
    heroCopy.style.transform = `translate3d(0, ${24 * gone}px, 0)`;
    heroCopy.style.visibility = gone > 0.98 ? "hidden" : "";
  } else {
    heroCopy.style.cssText = "";
  }

  // The live emblem waits underneath in the same place. Fading the film hands over to it.
  const handoff = page.film ? smooth((film.progress - 0.86) / 0.12) : 1;
  film.opacity = 1 - handoff * emblem.ready;
  filmCanvas.style.opacity = String(film.opacity);
  if (film.opacity > 0) film.draw();
}

/* ---------- Live 3D emblem ---------- */

const emblem = { ready: 0, render: null };
let playing = true;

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

async function startEmblem({ THREE, GLTFLoader, DRACOLoader }) {
  const renderer = new THREE.WebGLRenderer({ canvas: live, alpha: true, antialias: true, powerPreference: "high-performance" });
  const draco = new DRACOLoader().setDecoderPath("/assets/vendor/draco/");
  const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync("/assets/emblem/ancilla-emblem-h35.glb");
  draco.dispose();

  let quality = 1, slow = 0;
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, page.wide ? 1.5 : 1.25) * quality);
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
  const key = light(STONE, -1.4, 2.2, 3.4), fill = light(STONE, 2.2, 0.6, 2.8), rim = light(LUMEN, 1.6, 1.4, -2.8);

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
  await renderer.compileAsync(scene, camera);

  let clock = 0, last = performance.now(), born = 0, lastScroll = scrollY, push = 0;
  emblem.resize = resize;
  emblem.render = (now, scroll) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    // Slow phone: draw fewer pixels, keep moving.
    if (now - last > 40 && now - last < 400) slow++; else slow = Math.max(0, slow - 1);
    if (slow > 45 && quality > 0.6) { quality *= 0.8; slow = 0; resize(); }
    last = now;
    if (playing) clock += dt;
    if (!born) born = now;
    emblem.ready = smooth((now - born) / 700);

    push = lerp(push, clamp((scroll - lastScroll) / Math.max(dt, 0.008) / 5200, -0.2, 0.2), 1 - Math.exp(-5 * dt));
    lastScroll = scroll;
    if (film.opacity === 1 && filmCanvas && emblem.ready === 1) return; // the film covers it

    const pose = place(scroll);
    const ground = groundAt(scroll + pose.y);
    // Face forward for the handoff, then start to sway.
    const free = page.film ? smooth((scroll - page.film.top - page.film.travel * 0.98) / (page.h * 0.4)) : 1;
    const breath = Math.sin(clock * 1.25);
    const yaw = (reduce ? 0.16 : 0.36) * free * Math.sin(clock * 0.42)
      + (reduce ? 0 : pose.turn + 0.24 * free * Math.sin(scroll / page.h * 1.3) + emblem.lean);
    // The emblem is flat, so it turns wide but never shows its thin edge.
    body.rotation.set(reduce ? 0 : push * free, 1.05 * Math.tanh(yaw / 1.05), 0.014 * free * Math.sin(clock * 0.6));
    body.position.y = 0.006 * free * Math.sin(clock * 0.8);
    body.scale.setScalar(1.022 + 0.011 * breath); // 1.022 matches the film's size at the handoff
    glow.value = 0.9 + 0.75 * breath + ground * 0.5;

    renderer.toneMappingExposure = lerp(1.2, 1.12, ground);
    scene.environmentIntensity = lerp(1.35, 1.25, ground);
    key.intensity = 2.6;
    fill.intensity = lerp(1.6, 1.7, ground);
    rim.intensity = lerp(1.6, 0.7, ground);

    const vh = pose.h * VIEW, vw = vh * ASPECT;
    renderer.setViewport(pose.x - vw / 2, page.h - pose.y - vh / 2, vw, vh);
    renderer.render(scene, camera);
  };
  live.classList.add("is-live");
  root.dataset.emblem = "live";
}

emblem.lean = 0;

/* ---------- Drifting headlines and the pinned showcase ---------- */

function startScroll({ gsap, ScrollTrigger, Lenis }) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  if (reduce) return;

  // Lines drift sideways, but only across the empty part of their own column.
  $$("[data-drift]").forEach((line, i) => {
    const room = () => Math.max(0, line.parentElement.clientWidth - line.offsetWidth);
    const shift = () => Math.min(room(), innerWidth * 0.16);
    const odd = i % 2 === 1;
    gsap.fromTo(line, { x: () => (odd ? shift() : 0) }, {
      x: () => (odd ? 0 : shift()),
      ease: "none",
      scrollTrigger: { trigger: line, start: "top bottom", end: "bottom top", scrub: true, invalidateOnRefresh: true },
    });
  });

  const showcase = $(".showcase");
  if (showcase) {
    gsap.matchMedia().add("(min-width: 900px) and (min-height: 620px)", () => {
      const track = $(".showcase__track", showcase), panels = $$(".panel", showcase);
      const count = $(".showcase__count", showcase), bar = $(".showcase__bar i", showcase);
      const steps = panels.length - 1;
      const timeline = gsap.timeline({
        scrollTrigger: {
          trigger: showcase, start: "top top", end: "bottom bottom", scrub: true, invalidateOnRefresh: true,
          onUpdate: (self) => {
            count.textContent = `0${Math.round(timeline.progress() * steps) + 1} / 0${panels.length}`;
            bar.style.transform = `scaleX(${self.progress})`;
            emblem.lean = 0.5 * Math.sin(self.progress * Math.PI * steps);
          },
        },
      });
      for (let i = 1; i <= steps; i++) {
        timeline.to({}, { duration: 0.3 }).to(track, { xPercent: -100 * i, duration: 1, ease: "power2.inOut" });
      }
      timeline.to({}, { duration: 0.3 });
      return () => { emblem.lean = 0; };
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
  const scroll = scrollY;
  paintHeader(scroll);
  if (filmCanvas) stepFilm(scroll);
  if (emblem.render) emblem.render(now, scroll);
}

function tick(now) {
  if (glide) glide(now);
  draw(now);
  requestAnimationFrame(tick);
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
    return;
  }
  try {
    await startEmblem(engine);
  } catch (error) {
    console.warn("The 3D emblem did not start.", error);
  }
}

$$(".motion-toggle").forEach((button) => button.addEventListener("click", () => {
  playing = !playing;
  button.setAttribute("aria-pressed", String(!playing));
  button.textContent = playing ? "Pause motion" : "Play motion";
}));

if (live && header) {
  page.firstSide = "right";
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
