// Ancilla Dynamics V2 motion.
// 1. Reveals and header color. 2. One living film on a 2D canvas, from the top of the page to the bottom.
// The emblem stays on the center line of the screen, behind the words, on every page and at every scroll.
// It runs on its own clock. A still thumb never stops it.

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

/* ---------- The emblem's own clock ---------- */

let playing = !reduce; // with reduced motion the emblem rests until someone presses "Play motion"
const life = { clock: 0, last: 0 };
const breath = () => 1.02 + 0.024 * Math.sin(life.clock * 1.35);
const lift = () => 0.026 * Math.sin(life.clock * 1.15); // share of the emblem's height, up is positive

/* ---------- Page geometry. Measured on resize, read on every frame ---------- */

const EMBLEM_RATIO = 0.52; // width / height, with a little air

const page = { w: 0, h: 0, head: 0, wide: false, size: 0, mid: 0, tides: [], words: [], berth: null, hero: null };

function measure() {
  const y = scrollY;
  page.w = filmCanvas.clientWidth;
  page.h = filmCanvas.clientHeight;
  // Phones held sideways are so short that the browser's own bar matters. Fit what is really visible.
  if (matchMedia("(max-width: 899px) and (max-height: 520px)").matches) page.h = Math.min(page.h, innerHeight);
  page.head = header.offsetHeight;
  page.wide = matchMedia("(min-width: 900px)").matches;
  page.tides = $$(".tide").map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + y, height: r.height, to: el.classList.contains("tide--to-stone") ? 1 : 0 };
  });
  // The opening. On the homepage its stage sticks to the screen while the tall section scrolls by.
  const h = hero.getBoundingClientRect(), s = heroStage.getBoundingClientRect(), c = heroCopy.getBoundingClientRect();
  page.hero = { top: h.top + y, travel: Math.max(0, h.height - s.height), copyTop: c.top - s.top, copyBottom: c.bottom - s.top };
  // On phones the emblem starts in the space above the opening words.
  page.berth = null;
  if (!page.wide && berth && berth.offsetHeight) {
    const b = berth.getBoundingClientRect();
    page.berth = { y: (b.top + b.bottom) / 2 - s.top, height: b.height };
  }
  // On desktop the words frame the emblem: at most 30vw wide, between two columns. See --side in styles.css.
  const free = page.h - page.head;
  page.size = page.wide
    ? Math.min(page.w * 0.3 / EMBLEM_RATIO, free * 0.92)
    : Math.min(page.w * 0.86 / EMBLEM_RATIO, free * (page.berth ? 0.74 : 0.9));

  page.mid = page.head + free / 2;

  // Words that pass in front of the emblem. Framed blocks never do. presence() adds the opening words.
  const half = page.size * EMBLEM_RATIO / 2;
  page.words = $$(".col > *")
    .filter((el) => !(page.wide && el.closest(".showcase, .closing, .ledger, .door")))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height && r.right > page.w / 2 - half && r.left < page.w / 2 + half)
    .map((r) => ({ top: r.top + y, bottom: r.bottom + y }));
}

/* ---------- Where the emblem stands. x and y are its center, h is its height, in CSS pixels ---------- */

const stance = { size: 0, mid: 0, w: 0 };

// The browser's bar slides away on phones and changes the room. Ease into it, but take a new width at once.
function settle(dt) {
  const ease = stance.w === page.w ? 1 - Math.exp(-6 * dt) : 1;
  stance.size = lerp(stance.size, page.size, ease);
  stance.mid = lerp(stance.mid, page.mid, ease);
  stance.w = page.w;
}

function place(scroll) {
  const pose = { x: page.w / 2, y: stance.mid, h: stance.size };
  if (!page.berth) return pose;
  // Phones: from the space above the opening words down to the middle of the screen. x never changes.
  const q = smooth(scroll / (page.h * 0.7));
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

// The emblem is at full strength in open space and steps back a little behind words, so they stay easy to read.
const VEIL_INK = 0.66, VEIL_STONE = 0.64;

function presence(scroll, pose, gone) {
  const top = scroll + pose.y - pose.h / 2, bottom = top + pose.h;
  const over = (from, to) => Math.max(0, Math.min(bottom, to + 16) - Math.max(top, from - 16));
  let hidden = 0;
  for (const box of page.words) hidden += over(box.top, box.bottom);
  if (!page.wide) {
    const stage = clamp(scroll, page.hero.top, page.hero.top + page.hero.travel);
    hidden += (1 - gone) * over(stage + page.hero.copyTop, stage + page.hero.copyBottom);
  }
  const cover = Math.max(smooth(hidden / (pose.h * 0.1)), film.crossing);
  return lerp(1, lerp(VEIL_INK, VEIL_STONE, groundAt(scroll + pose.y)), cover);
}

/* ---------- Film frames, cut out of their Ink background as they load ---------- */

const reel = matchMedia("(min-width: 900px)").matches ? { dir: "film-desktop", count: 68 } : { dir: "film-mobile", count: 54 };
reel.frames = new Array(reel.count).fill(null);
reel.filled = false;
reel.first = null;

function sheet(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d", { willReadFrequently: true });
}

// The outline of the emblem at the size of a frame. Without it, the color key below still does most of the work.
const loadOutline = () => (reel.outline ||= (async () => {
  const image = new Image();
  image.src = "/assets/emblem/ancilla-emblem-alpha.webp";
  await image.decode();
  return image;
})().catch(() => null));

function outlineAt(image, w, h) {
  if (!image) return null;
  if (!reel.mask) {
    const pen = sheet(w, h);
    pen.imageSmoothingQuality = "high";
    pen.drawImage(image, 0, 0, w, h);
    reel.mask = pen.getImageData(0, 0, w, h).data;
  }
  return reel.mask;
}

// The frames are opaque, on Ink. Keep the emblem and the blue light around it, and drop the rest.
const FRAME_INK = [12, 16, 19];

function cutOut(image, outline) {
  const w = image.naturalWidth, h = image.naturalHeight, [r, g, b] = FRAME_INK;
  const pen = reel.pen ||= sheet(w, h);
  pen.globalCompositeOperation = "copy";
  pen.drawImage(image, 0, 0);
  const pixels = pen.getImageData(0, 0, w, h), px = pixels.data, mask = outlineAt(outline, w, h);
  for (let i = 0; i < px.length; i += 4) {
    // Only what is brighter than the background counts. Its darker blotches would smudge the Stone sections.
    const glow = Math.max(px[i] - r, px[i + 1] - g, px[i + 2] - b);
    const alpha = Math.max(mask ? mask[i + 3] / 255 : 0, Math.min(1, (glow - 6) / 24));
    if (alpha < 1) {
      const rest = 1 - alpha, solid = Math.max(alpha, 0.01);
      px[i] = (px[i] - r * rest) / solid; // the array clamps to 0..255 by itself
      px[i + 1] = (px[i + 1] - g * rest) / solid;
      px[i + 2] = (px[i + 2] - b * rest) / solid;
    }
    px[i + 3] = alpha * 255;
  }
  return pixels;
}

const idle = () => new Promise((done) => (self.requestIdleCallback ? requestIdleCallback(done, { timeout: 250 }) : setTimeout(done, 16)));

async function loadFrame(index) {
  const image = new Image();
  image.src = `/assets/emblem/${reel.dir}/f-${String(index + 1).padStart(3, "0")}.webp`;
  const [outline] = await Promise.all([loadOutline(), image.decode()]);
  if (reel.first && index) await idle(); // cut between animation frames, so loading never stutters
  const pixels = cutOut(image, outline);
  if (self.createImageBitmap) {
    reel.frames[index] = await createImageBitmap(pixels);
  } else {
    const pen = sheet(pixels.width, pixels.height);
    pen.putImageData(pixels, 0, 0);
    reel.frames[index] = pen.canvas;
  }
}

const openReel = () => (reel.first ||= loadFrame(0).catch(() => loadFrame(1)).catch(() => {}));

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

// Draws the film at 0..1, blending the two nearest frames that have loaded. Expects a clear canvas.
function paintReel(context, at, left, top, w, h) {
  const { frames, count } = reel;
  const spot = clamp(at) * (count - 1);
  let a = Math.floor(spot), b = a + 1;
  while (a >= 0 && !frames[a]) a--;
  while (b < count && !frames[b]) b++;
  if (a < 0) a = b;
  if (!frames[a]) return;
  let mix = frames[b] && b !== a ? (spot - a) / (b - a) : 0;
  if (mix <= 0.02) mix = 0;
  context.globalAlpha = 1 - mix;
  context.drawImage(frames[a], left, top, w, h);
  if (mix) {
    // Adding the two shares gives a true cross-fade, see-through edges included.
    context.globalCompositeOperation = "lighter";
    context.globalAlpha = mix;
    context.drawImage(frames[b], left, top, w, h);
    context.globalCompositeOperation = "source-over";
  }
  context.globalAlpha = 1;
}

// The armor opens and closes on its own, about every 8 seconds. The Lumen lights peak near 0.72.
const REEL_OPEN = 0.72;
const pingPong = () => 0.5 - 0.5 * Math.cos(life.clock * 0.75);

// The emblem fills 98.3 percent of the frame height and sits a hair above its middle.
const FRAME_FILL = 0.983, FRAME_MID = 0.497, FRAME_RATIO = 0.8;
const MATCH = 1.022; // the breath at which the emblem is exactly as tall as its place

/* ---------- The living film: one canvas behind the words, for the whole page ---------- */

// crossing: 0..1 while a showcase panel slides in front of the emblem.
const film = { opacity: -1, crossing: 0, context: null };

function resizeFilm() {
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  const w = Math.round(filmCanvas.clientWidth * ratio), h = Math.round(filmCanvas.clientHeight * ratio);
  if (filmCanvas.width === w && filmCanvas.height === h) return;
  filmCanvas.width = w;
  filmCanvas.height = h;
}

function startFilm() {
  film.context = filmCanvas.getContext("2d");
  resizeFilm();
  return openReel().then(() => {
    if (playing) fillReel();
  });
}

function drawFilm({ x, y, h }) {
  const ratio = filmCanvas.width / filmCanvas.clientWidth;
  const fh = h * breath() / MATCH / FRAME_FILL * ratio, fw = fh * FRAME_RATIO;
  film.context.clearRect(0, 0, filmCanvas.width, filmCanvas.height);
  paintReel(film.context, REEL_OPEN * pingPong(), x * ratio - fw / 2, (y - lift() * h) * ratio - fh * FRAME_MID, fw, fh);
}

function stepFilm(scroll, dt) {
  // Phones: the opening words leave before the emblem takes the middle of the screen.
  let gone = 0;
  if (page.hero.travel && !page.wide) {
    gone = smooth(((scroll - page.hero.top) / page.hero.travel - 0.06) / 0.2);
    heroCopy.style.opacity = String(1 - gone);
    heroCopy.style.transform = `translate3d(0, ${24 * gone}px, 0)`;
    heroCopy.style.visibility = gone > 0.98 ? "hidden" : "";
  } else {
    heroCopy.style.cssText = "";
  }

  settle(dt);
  const pose = place(scroll), target = presence(scroll, pose, gone);
  film.opacity = film.opacity < 0 ? target : lerp(film.opacity, target, 1 - Math.exp(-5 * dt));
  filmCanvas.style.opacity = film.opacity.toFixed(3);
  drawFilm(pose);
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
            // Each step rests, then slides. Only the slide puts words over the emblem.
            const slide = clamp(timeline.time() % (1 + REST) - REST);
            film.crossing = smooth(2.5 * Math.sin(Math.PI * slide));
          },
        },
      });
      for (let i = 1; i <= steps; i++) {
        timeline.to({}, { duration: REST }).to(track, { xPercent: -100 * i, duration: 1, ease: "power2.inOut" });
      }
      timeline.to({}, { duration: REST });
      return () => { film.crossing = 0; };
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
  stepFilm(scroll, dt);
}

function tick(now) {
  requestAnimationFrame(tick); // first, so one bad frame cannot stop the loop
  if (glide) glide(now);
  draw(now);
}

function relayout() {
  measure();
  resizeFilm();
}

async function startEngine() {
  try {
    startScroll(await import("/assets/vendor/v2-engine.min.js"));
  } catch (error) {
    root.classList.remove("js"); // the showcase falls back to a plain stack
    console.warn("Motion engine did not load.", error);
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

if (filmCanvas && header) {
  measure();
  new ResizeObserver(relayout).observe(document.body);
  addEventListener("resize", relayout);
  const painted = startFilm();
  requestAnimationFrame(tick);
  // Words and film paint first. The scroll engine comes after them.
  const loaded = new Promise((done) => {
    if (document.readyState === "complete") done();
    else addEventListener("load", done, { once: true });
  });
  Promise.allSettled([painted, loaded, document.fonts.ready])
    .then(() => requestAnimationFrame(() => setTimeout(startEngine, 60)));
}
