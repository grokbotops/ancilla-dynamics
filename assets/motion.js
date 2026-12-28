// Ancilla Dynamics V2 motion.
// 1. Reveals and header color.
// 2. Living 3D deep-space galaxy particle field with 4 morphing formations + Halo slipspace portal entrance.
// 3. One fixed, centered living Guardian film canvas from 0% to 100% scroll, with slow ~4.6s human breath
//    and weighty magnetic grab-and-move physics (Android touch-scroll safe).

const root = document.documentElement;
const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const isHome = location.pathname === "/" || location.pathname === "/index.html";

const header = $(".site-header");
const galaxyCanvas = $("#galaxy-canvas");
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

/* ---------- The Guardian's calm resting-human clock (~4.6s full breath cycle) ---------- */

let playing = !reduce; // with reduced motion the Guardian rests until someone presses "Play motion"
const life = { clock: 0, last: 0 };

const BREATH_PERIOD = 4.6; // seconds per full calm seated human breath
function humanBreath(t) {
  const phase = ((t % BREATH_PERIOD) + BREATH_PERIOD) % BREATH_PERIOD / BREATH_PERIOD;
  // Natural asymmetric breath: ~1.93s steady inhale, ~2.67s relaxed exhale
  if (phase < 0.42) return 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.42);
  return 0.5 + 0.5 * Math.cos((Math.PI * (phase - 0.42)) / 0.58);
}

// Heavy, grounded chest expansion and slow ~9.2s hover drift (never twitchy or bouncy)
const breath = () => 1.0 + 0.012 * humanBreath(life.clock);
const lift = () => 0.009 * Math.sin(life.clock * ((2 * Math.PI) / (BREATH_PERIOD * 2)));

/* ---------- Halo Guardian Slipspace Jump Entrance (~2.4s on / initial load) ---------- */

const PORTAL_DURATION = 2.4;
const portal = {
  active: isHome && !reduce,
  t: isHome && !reduce ? 0 : PORTAL_DURATION,
  done: !(isHome && !reduce),
  started: false,
};

// Deterministic pseudo-random helper for crisp lightning tendril geometry
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function portalMetrics(t) {
  if (portal.done || t >= PORTAL_DURATION) {
    return { active: false, voidR: 0, ringAlpha: 0, tendrilAlpha: 0, flash: 0, shockR: 0, shockAlpha: 0, guardianScale: 1, guardianAlpha: 1, auraAlpha: 0 };
  }
  // Beat 1: Black-hole void tears open (0.00 -> 0.65s), holds (0.65 -> 1.38s), collapses behind Guardian (1.38 -> 2.22s)
  const openU = smooth(t / 0.65);
  const closeU = smooth((t - 1.38) / 0.84);
  const voidR = openU * (1 - closeU);

  // Beat 2: Purple & blue plasma ring + jagged fractured-glass tendrils
  const ringAlpha = smooth(t / 0.35) * (1 - smooth((t - 1.55) / 0.72));
  const tendrilAlpha = smooth((t - 0.25) / 0.35) * (1 - smooth((t - 1.35) / 0.55));

  // Beat 3: Peak white-blue flash + expanding shockwave around t = 1.12s
  const flash = Math.exp(-Math.pow((t - 1.12) / 0.16, 2));
  const shockU = clamp((t - 0.96) / 0.78);
  const shockR = 0.45 + 2.55 * (1 - Math.pow(1 - shockU, 2.4));
  const shockAlpha = shockU > 0 && shockU < 1 ? Math.sin(Math.PI * Math.pow(shockU, 0.7)) * 0.95 : 0;

  // Guardian glides forward out of the black-hole center (0.72 -> 1.98s) in a cool blue aura
  const emergeU = clamp((t - 0.72) / 1.26);
  const emergeEase = 1 - Math.pow(1 - emergeU, 3);
  const guardianScale = lerp(0.16, 1.0, emergeEase);
  const guardianAlpha = smooth((t - 0.72) / 0.42);
  const auraAlpha = smooth((t - 0.82) / 0.30) * (1 - smooth((t - 1.55) / 0.80));

  return { active: true, voidR, ringAlpha, tendrilAlpha, flash, shockR, shockAlpha, guardianScale, guardianAlpha, auraAlpha };
}

/* ---------- Page geometry. Measured on resize, read on every frame ---------- */

const EMBLEM_RATIO = 0.52; // width / height, with a little air

const page = { w: 0, h: 0, head: 0, wide: false, size: 0, mid: 0, maxScroll: 1, tides: [], words: [], berth: null, hero: null };

function measure() {
  const y = scrollY;
  page.w = filmCanvas.clientWidth;
  page.h = filmCanvas.clientHeight;
  // Phones held sideways are so short that the browser's own bar matters. Fit what is really visible.
  if (matchMedia("(max-width: 899px) and (max-height: 520px)").matches) page.h = Math.min(page.h, innerHeight);
  page.head = header.offsetHeight;
  page.wide = matchMedia("(min-width: 900px)").matches;
  page.maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  page.tides = $$(".tide").map((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + y, height: r.height, to: el.classList.contains("tide--to-stone") ? 1 : 0 };
  });
  const h = hero.getBoundingClientRect(), s = heroStage.getBoundingClientRect(), c = heroCopy.getBoundingClientRect();
  page.hero = { top: h.top + y, travel: Math.max(0, h.height - s.height), copyTop: c.top - s.top, copyBottom: c.bottom - s.top };
  page.berth = null;
  if (!page.wide && berth && berth.offsetHeight) {
    const b = berth.getBoundingClientRect();
    page.berth = { y: (b.top + b.bottom) / 2 - s.top, height: b.height };
  }
  const free = page.h - page.head;
  page.size = page.wide
    ? Math.min(page.w * 0.3 / EMBLEM_RATIO, free * 0.92)
    : Math.min(page.w * 0.86 / EMBLEM_RATIO, free * (page.berth ? 0.74 : 0.9));

  page.mid = page.head + free / 2;

  const half = page.size * EMBLEM_RATIO / 2;
  page.words = $$(".col > *")
    .filter((el) => !(page.wide && el.closest(".showcase, .closing, .ledger, .door")))
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height && r.right > page.w / 2 - half && r.left < page.w / 2 + half)
    .map((r) => ({ top: r.top + y, bottom: r.bottom + y }));
}

/* ---------- Where the Guardian stands. x and y are its center, h is its height, in CSS pixels ---------- */

const stance = { size: 0, mid: 0, w: 0 };

function settle(dt) {
  const ease = stance.w === page.w ? 1 - Math.exp(-6 * dt) : 1;
  stance.size = lerp(stance.size, page.size, ease);
  stance.mid = lerp(stance.mid, page.mid, ease);
  stance.w = page.w;
}

function place(scroll) {
  const pose = { x: page.w / 2, y: stance.mid, h: stance.size };
  if (!page.berth) return pose;
  const q = smooth(scroll / (page.h * 0.7));
  pose.y = lerp(page.berth.y, pose.y, q);
  pose.h = lerp(Math.max(80, Math.min(page.berth.height - 48, pose.h)), pose.h, q);
  return pose;
}

// 0 on Ink, 1 on Stone, and every step between while a tide passes behind the Guardian.
function groundAt(docY) {
  let ground = 0;
  for (const tide of page.tides) {
    if (docY < tide.top) continue;
    ground = lerp(ground, tide.to, smooth((docY - tide.top) / tide.height));
  }
  return ground;
}

const VEIL_INK = 0.68, VEIL_STONE = 0.64;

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
  // While grabbed, bring the Guardian slightly forward so the interaction feels responsive
  const base = lerp(1, lerp(VEIL_INK, VEIL_STONE, groundAt(scroll + pose.y)), cover);
  return lerp(base, 1, drag.glow * 0.75);
}

/* ---------- Interactive Grab-and-Move Guardian (Weighty Magnetic Spring + Android Scroll Safety) ---------- */

const drag = {
  active: false,
  pending: false,
  pointerId: null,
  pointerType: "mouse",
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  targetX: 0,
  targetY: 0,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  rot: 0,
  vrot: 0,
  glow: 0,
  holdTimer: null,
  lastPose: { x: 0, y: 0, h: 300 },
};

const INTERACTIVE_SEL = "a, button, input, textarea, select, label, [role='button'], .site-header";

function hitGuardian(clientX, clientY, tight = false) {
  const p = drag.lastPose;
  if (!p.h) return false;
  const cx = p.x + drag.x;
  const cy = p.y + drag.y;
  const scale = tight ? 0.44 : 0.56;
  const rx = Math.max(44, p.h * EMBLEM_RATIO * (tight ? 0.55 : 0.72));
  const ry = Math.max(54, p.h * scale);
  const dx = (clientX - cx) / rx;
  const dy = (clientY - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function setGrabCursor(state) {
  if (!state) delete document.body.dataset.grab;
  else if (document.body.dataset.grab !== state) document.body.dataset.grab = state;
}

function updateDragTarget(clientX, clientY) {
  const rawX = clientX - drag.startX;
  const rawY = clientY - drag.startY;
  const maxPull = Math.min(page.w, page.h) * 0.22;
  drag.targetX = maxPull * Math.tanh(rawX / (maxPull * 1.35));
  drag.targetY = maxPull * 0.78 * Math.tanh(rawY / (maxPull * 1.35));
}

function clearHoldTimer() {
  if (drag.holdTimer !== null) {
    clearTimeout(drag.holdTimer);
    drag.holdTimer = null;
  }
}

function releaseDrag() {
  clearHoldTimer();
  drag.active = false;
  drag.pending = false;
  drag.pointerId = null;
  drag.targetX = 0;
  drag.targetY = 0;
  setGrabCursor("");
}

function stepDrag(dt) {
  if (dt <= 0) return;
  const poseH = Math.max(180, drag.lastPose.h);
  // Weighty metallic spring: deliberate magnetic resistance while held, dignified damped return on release
  const k = drag.active ? 76 : 56;
  const c = drag.active ? 15.5 : 11.4;
  const substeps = dt > 0.03 ? 2 : 1;
  const sdt = dt / substeps;

  for (let i = 0; i < substeps; i++) {
    const ax = (drag.targetX - drag.x) * k - drag.vx * c;
    const ay = (drag.targetY - drag.y) * k - drag.vy * c;
    drag.vx += ax * sdt;
    drag.vy += ay * sdt;
    drag.x += drag.vx * sdt;
    drag.y += drag.vy * sdt;

    const targetRot = clamp(drag.x / (poseH * 0.72), -0.22, 0.22);
    const arot = (targetRot - drag.rot) * (k * 0.85) - drag.vrot * (c * 0.92);
    drag.vrot += arot * sdt;
    drag.rot += drag.vrot * sdt;
  }

  if (!drag.active && Math.hypot(drag.x, drag.y) < 0.08 && Math.hypot(drag.vx, drag.vy) < 0.4) {
    drag.x = 0; drag.y = 0; drag.vx = 0; drag.vy = 0;
    drag.rot = 0; drag.vrot = 0;
  }

  const targetGlow = drag.active ? 1 : 0;
  drag.glow = lerp(drag.glow, targetGlow, 1 - Math.exp(-(drag.active ? 11 : 5) * dt));
}

function initGrabHandlers() {
  addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest(INTERACTIVE_SEL)) return;

    const isTouch = e.pointerType === "touch" || e.pointerType === "pen";
    if (!hitGuardian(e.clientX, e.clientY, isTouch)) return;

    drag.pointerId = e.pointerId;
    drag.pointerType = e.pointerType;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;

    if (!isTouch) {
      drag.active = true;
      drag.pending = false;
      setGrabCursor("active");
    } else {
      // Android scroll safety: never block vertical touch-scroll on touchstart.
      // Require an intentional 180ms hold (or clear horizontal pull) before capturing drag.
      drag.pending = true;
      drag.active = false;
      clearHoldTimer();
      drag.holdTimer = setTimeout(() => {
        drag.holdTimer = null;
        if (drag.pending) {
          drag.pending = false;
          drag.active = true;
          drag.startX = drag.lastX;
          drag.startY = drag.lastY;
          updateDragTarget(drag.lastX, drag.lastY);
        }
      }, 180);
    }
  }, { passive: true });

  addEventListener("pointermove", (e) => {
    if (drag.active && e.pointerId === drag.pointerId) {
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      updateDragTarget(e.clientX, e.clientY);
      return;
    }
    if (drag.pending && e.pointerId === drag.pointerId) {
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      const dx = Math.abs(e.clientX - drag.startX);
      const dy = Math.abs(e.clientY - drag.startY);
      // Vertical scroll intent cancels the hold immediately so Android scrolling is 100% native
      if (dy > 10 && dy >= dx * 0.9) {
        releaseDrag();
        return;
      }
      // Deliberate horizontal pull on the Guardian engages drag smoothly
      if (dx > 16 && dx > dy * 1.65) {
        clearHoldTimer();
        drag.pending = false;
        drag.active = true;
        updateDragTarget(e.clientX, e.clientY);
      }
      return;
    }
    if (e.pointerType === "mouse" && !drag.active) {
      const overInteractive = e.target && e.target.closest && e.target.closest(INTERACTIVE_SEL);
      setGrabCursor(!overInteractive && hitGuardian(e.clientX, e.clientY, false) ? "ready" : "");
    }
  }, { passive: true });

  // Prevent page scroll ONLY while an intentional touch drag is actively held
  addEventListener("touchmove", (e) => {
    if (drag.active) e.preventDefault();
  }, { passive: false });

  addEventListener("pointerup", (e) => {
    if (e.pointerId === drag.pointerId) releaseDrag();
  }, { passive: true });

  addEventListener("pointercancel", (e) => {
    if (e.pointerId === drag.pointerId) releaseDrag();
  }, { passive: true });

  addEventListener("blur", releaseDrag);
}

/* ---------- Living 3D Deep-Space Galaxy Particle Field (#galaxy-canvas) ---------- */

const galaxy = {
  ctx: null,
  w: 0,
  h: 0,
  ratio: 1,
  particles: [],
  sprites: null,
  angle: 0,
  formation: 0,
  drawnOnce: false,
};

function makeGlowSprite(size, stops) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d");
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function buildSprites() {
  return {
    // Crisp core star-white
    coreWhite: makeGlowSprite(32, [
      [0, "rgba(246, 250, 255, 1)"],
      [0.24, "rgba(232, 240, 250, 0.85)"],
      [0.58, "rgba(180, 205, 225, 0.18)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    // Soft foreground bokeh star-white (DOF)
    bokehWhite: makeGlowSprite(48, [
      [0, "rgba(242, 246, 252, 0.62)"],
      [0.42, "rgba(218, 228, 242, 0.28)"],
      [0.78, "rgba(150, 175, 205, 0.06)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    // Crisp Lumen #7EB8C9 star
    coreLumen: makeGlowSprite(32, [
      [0, "rgba(232, 249, 255, 1)"],
      [0.28, "rgba(126, 184, 201, 0.85)"],
      [0.62, "rgba(126, 184, 201, 0.18)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    // Soft bokeh Lumen #7EB8C9
    bokehLumen: makeGlowSprite(48, [
      [0, "rgba(164, 214, 230, 0.56)"],
      [0.45, "rgba(126, 184, 201, 0.24)"],
      [0.82, "rgba(86, 140, 162, 0.05)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    // Subtle deep violet/purple echoing the slipspace portal
    coreViolet: makeGlowSprite(32, [
      [0, "rgba(225, 212, 255, 0.92)"],
      [0.32, "rgba(122, 86, 184, 0.62)"],
      [0.68, "rgba(84, 54, 142, 0.14)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
    bokehViolet: makeGlowSprite(56, [
      [0, "rgba(138, 98, 204, 0.36)"],
      [0.48, "rgba(92, 60, 152, 0.16)"],
      [0.85, "rgba(56, 34, 104, 0.03)"],
      [1, "rgba(0, 0, 0, 0)"],
    ]),
  };
}

function buildGalaxyParticles() {
  const count = saveData ? 140 : (matchMedia("(min-width: 900px)").matches ? 420 : 230);
  const particles = [];

  for (let i = 0; i < count; i++) {
    const u1 = hash(i * 3.1 + 1);
    const u2 = hash(i * 7.3 + 2);
    const u3 = hash(i * 11.7 + 3);
    const u4 = hash(i * 17.9 + 4);
    const u5 = hash(i * 23.3 + 5);
    const u6 = hash(i * 31.1 + 6);

    // Palette distribution: refined star-white (56%), soft Lumen #7EB8C9 (26%), subtle deep violet (18%)
    const tone = u5 < 0.56 ? "White" : (u5 < 0.82 ? "Lumen" : "Violet");

    // Formation 0: Classic 3-arm logarithmic spiral galaxy
    const arm0 = i % 3;
    const r0 = Math.pow(u1, 0.72) * 1.15;
    const theta0 = (arm0 * Math.PI * 2) / 3 + r0 * 3.85 + (u2 - 0.5) * (0.55 + r0 * 0.45);
    const f0 = [
      Math.cos(theta0) * r0,
      Math.sin(theta0) * r0,
      (u3 - 0.5) * (0.14 + (1 - clamp(r0)) * 0.18),
    ];

    // Formation 1: Barred spiral galaxy (luminous central bar feeding 2 grand arms)
    let f1;
    if (u1 < 0.30) {
      const barPos = (u2 - 0.5) * 0.78;
      const barWidth = (u3 - 0.5) * 0.13;
      const barAng = 0.42;
      f1 = [
        barPos * Math.cos(barAng) - barWidth * Math.sin(barAng),
        barPos * Math.sin(barAng) + barWidth * Math.cos(barAng),
        (u4 - 0.5) * 0.12,
      ];
    } else {
      const arm1 = i % 2;
      const s = (u1 - 0.30) / 0.70;
      const r1 = 0.36 + Math.pow(s, 0.82) * 0.88;
      const theta1 = 0.42 + arm1 * Math.PI + Math.pow(s, 0.9) * 3.35 + (u2 - 0.5) * 0.42;
      f1 = [
        Math.cos(theta1) * r1,
        Math.sin(theta1) * r1,
        (u3 - 0.5) * 0.18,
      ];
    }

    // Formation 2: Irregular spiral / nebula clumps + swept tidal stream
    const cluster = i % 6;
    const cAngles = [0.2, 1.35, 2.4, 3.6, 4.75, 5.5];
    const cRadii = [0.22, 0.58, 0.44, 0.78, 0.62, 0.95];
    const spread = 0.24 + u2 * 0.32;
    const ca = cAngles[cluster] + (u3 - 0.5) * 1.1;
    const cr = cRadii[cluster] + (u1 - 0.5) * spread;
    const f2 = [
      Math.cos(ca) * cr + (u4 - 0.5) * 0.26,
      Math.sin(ca) * cr + (u6 - 0.5) * 0.26,
      (u2 - 0.5) * 0.52,
    ];

    // Formation 3: Swirling galaxy abyss / star-trail vortex with a dark center void
    const r3 = 0.28 + Math.pow(u1, 0.68) * 0.98; // clear dark abyss center r < 0.28
    const theta3 = u2 * Math.PI * 2 + r3 * 4.6;
    const f3 = [
      Math.cos(theta3) * r3,
      Math.sin(theta3) * r3,
      (u3 - 0.5) * 0.28 + (r3 - 0.6) * 0.16,
    ];

    // Background deep-field stars stay scattered in depth
    const isFieldStar = i % 7 === 0;
    if (isFieldStar) {
      const fx = (u1 - 0.5) * 2.5;
      const fy = (u2 - 0.5) * 2.2;
      const fz = (u3 - 0.5) * 1.4;
      f0[0] = f1[0] = f2[0] = f3[0] = fx;
      f0[1] = f1[1] = f2[1] = f3[1] = fy;
      f0[2] = f1[2] = f2[2] = f3[2] = fz;
    }

    particles.push({
      f: [f0, f1, f2, f3],
      tone,
      size: isFieldStar ? (0.8 + u4 * 1.6) : (1.1 + Math.pow(u4, 2) * 3.8),
      alpha: isFieldStar ? (0.28 + u6 * 0.45) : (0.34 + u6 * 0.62),
      twinkleSpeed: 0.4 + u3 * 1.1,
      twinklePhase: u6 * Math.PI * 2,
      field: isFieldStar,
    });
  }
  return particles;
}

function resizeGalaxy() {
  if (!galaxyCanvas) return;
  const ratio = Math.min(devicePixelRatio || 1, 1.5);
  const w = Math.round(galaxyCanvas.clientWidth * ratio);
  const h = Math.round(galaxyCanvas.clientHeight * ratio);
  if (galaxyCanvas.width === w && galaxyCanvas.height === h) return;
  galaxyCanvas.width = w;
  galaxyCanvas.height = h;
  galaxy.w = w;
  galaxy.h = h;
  galaxy.ratio = ratio;
}

function drawPortalOnGalaxy(ctx, pose, pm) {
  if (!pm.active) return;
  const ratio = galaxy.ratio;
  const cx = (pose.x + drag.x) * ratio;
  const cy = (pose.y + drag.y) * ratio;
  const maxR = Math.min(galaxy.w, galaxy.h) * (page.wide ? 0.23 : 0.28);
  const r = maxR * pm.voidR;

  ctx.save();

  // 1. Deep violet & cyan slipspace corona radiating behind the singularity
  if (pm.ringAlpha > 0.01 && r > 4) {
    const corona = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 2.35);
    corona.addColorStop(0, "rgba(0, 0, 0, 0)");
    corona.addColorStop(0.24, `rgba(128, 76, 236, ${(0.66 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(0.46, `rgba(96, 182, 224, ${(0.42 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(0.74, `rgba(72, 42, 148, ${(0.16 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Jagged fractured-glass lightning tendrils crackling outward (tapered, organic micro-segments)
  if (pm.tendrilAlpha > 0.01 && r > 6) {
    const stepTick = Math.floor(portal.t * 14);
    const tendrilCount = 16;
    ctx.lineCap = "round";
    ctx.lineJoin = "miter";
    ctx.globalCompositeOperation = "lighter";

    for (let i = 0; i < tendrilCount; i++) {
      const baseAng = (i / tendrilCount) * Math.PI * 2 + portal.t * 0.35 + (hash(i * 3 + stepTick * 0.41) - 0.5) * 0.24;
      const len = r * (0.75 + hash(i * 7 + stepTick) * 1.15);
      const segments = 10;
      const pts = [[cx + Math.cos(baseAng) * r * 0.94, cy + Math.sin(baseAng) * r * 0.94]];
      let ang = baseAng;
      for (let s = 1; s <= segments; s++) {
        const frac = s / segments;
        const kink = (hash(i * 23 + s * 11 + stepTick * 5) - 0.5) * 0.48;
        ang = baseAng + kink * (0.35 + frac * 0.85);
        const dist = r * 0.94 + len * frac;
        pts.push([cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist]);
      }

      // Draw tapered segments: luminous near the event horizon, razor-fine electric tips
      for (let s = 0; s < pts.length - 1; s++) {
        const taper = 1 - s / (pts.length - 1);
        const segAlpha = pm.tendrilAlpha * (0.28 + 0.72 * taper);

        // Soft outer plasma glow
        ctx.beginPath();
        ctx.moveTo(pts[s][0], pts[s][1]);
        ctx.lineTo(pts[s + 1][0], pts[s + 1][1]);
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(148, 94, 248, ${(0.55 * segAlpha).toFixed(3)})`
          : `rgba(116, 194, 224, ${(0.58 * segAlpha).toFixed(3)})`;
        ctx.lineWidth = (1.2 + taper * 4.4) * ratio;
        ctx.stroke();

        // Razor-crisp white-cyan lightning core
        ctx.strokeStyle = `rgba(235, 248, 255, ${(0.92 * segAlpha).toFixed(3)})`;
        ctx.lineWidth = (0.5 + taper * 1.15) * ratio;
        ctx.stroke();
      }

      // Fine fractured-glass secondary branch
      if (i % 2 === 0 && pts.length > 5) {
        const forkFrom = pts[3];
        const fAng = baseAng + (hash(i * 31 + stepTick) > 0.5 ? 0.58 : -0.58);
        const fLen = len * 0.38;
        const mX = forkFrom[0] + Math.cos(fAng) * fLen * 0.52;
        const mY = forkFrom[1] + Math.sin(fAng) * fLen * 0.52;
        const eX = mX + Math.cos(fAng + 0.28) * fLen * 0.48;
        const eY = mY + Math.sin(fAng + 0.28) * fLen * 0.48;

        ctx.beginPath();
        ctx.moveTo(forkFrom[0], forkFrom[1]);
        ctx.lineTo(mX, mY);
        ctx.lineTo(eX, eY);
        ctx.strokeStyle = `rgba(168, 130, 255, ${(0.45 * pm.tendrilAlpha).toFixed(3)})`;
        ctx.lineWidth = 2.0 * ratio;
        ctx.stroke();
        ctx.strokeStyle = `rgba(230, 246, 255, ${(0.72 * pm.tendrilAlpha).toFixed(3)})`;
        ctx.lineWidth = 0.7 * ratio;
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // 3. Pitch-black void center (black hole) with feathered gravitational-lensing event horizon
  if (r > 2) {
    const hole = ctx.createRadialGradient(cx, cy, r * 0.76, cx, cy, r * 1.18);
    hole.addColorStop(0, "rgba(0, 0, 0, 1)");
    hole.addColorStop(0.68, "rgba(0, 0, 0, 0.98)");
    hole.addColorStop(0.84, `rgba(132, 82, 240, ${(0.78 * pm.ringAlpha).toFixed(3)})`);
    hole.addColorStop(0.92, `rgba(148, 222, 248, ${(0.86 * pm.ringAlpha).toFixed(3)})`);
    hole.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting hot plasma wisps along the event horizon rim
    if (pm.ringAlpha > 0.01) {
      ctx.globalCompositeOperation = "lighter";
      for (let a = 0; a < 5; a++) {
        const startA = portal.t * (1.8 + a * 0.35) + (a * Math.PI * 2) / 5;
        const spanA = 0.45 + (a % 2) * 0.35;
        ctx.strokeStyle = a % 2 === 0
          ? `rgba(218, 244, 255, ${(0.68 * pm.ringAlpha).toFixed(3)})`
          : `rgba(166, 122, 255, ${(0.58 * pm.ringAlpha).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, r * (0.018 + (a % 3) * 0.009));
        ctx.beginPath();
        ctx.arc(cx, cy, r * (0.98 + (a % 2) * 0.03), startA, startA + spanA);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
    }
  }

  // 4. Feathered expanding shockwave band (no hard vector ring)
  if (pm.shockAlpha > 0.01) {
    const sr = maxR * pm.shockR;
    const band = Math.max(14 * ratio, sr * 0.16);
    if (sr > band) {
      const sg = ctx.createRadialGradient(cx, cy, sr - band, cx, cy, sr + band * 0.45);
      sg.addColorStop(0, "rgba(0, 0, 0, 0)");
      sg.addColorStop(0.55, `rgba(128, 86, 232, ${(0.32 * pm.shockAlpha).toFixed(3)})`);
      sg.addColorStop(0.78, `rgba(176, 232, 255, ${(0.58 * pm.shockAlpha).toFixed(3)})`);
      sg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, sr + band * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  // 5. Peak white-blue emergence flash
  if (pm.flash > 0.01) {
    const flashR = maxR * (1.7 + pm.flash * 1.5);
    if (flashR > 2) {
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
      fg.addColorStop(0, `rgba(244, 251, 255, ${(0.88 * pm.flash).toFixed(3)})`);
      fg.addColorStop(0.24, `rgba(154, 222, 248, ${(0.56 * pm.flash).toFixed(3)})`);
      fg.addColorStop(0.54, `rgba(122, 82, 224, ${(0.22 * pm.flash).toFixed(3)})`);
      fg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "source-over";
    }
  }

  ctx.restore();
}

function drawGalaxy(scroll, dt, pose, pm) {
  if (!galaxy.ctx || !galaxy.w || !galaxy.h) return;

  // Check if the entire viewport is solid Stone; if so, skip drawing to save battery/CPU
  const topGround = groundAt(scroll);
  const botGround = groundAt(scroll + page.h);
  if (topGround > 0.99 && botGround > 0.99 && !pm.active && galaxy.drawnOnce) return;

  const ctx = galaxy.ctx;
  const w = galaxy.w, h = galaxy.h, ratio = galaxy.ratio;
  const cx = w * 0.5 - drag.x * ratio * 0.14;
  const cy = h * 0.5 - drag.y * ratio * 0.14;

  // Scroll + gentle time drift morphs smoothly across the 4 galaxy formations (0..3)
  const scrollFrac = clamp(scroll / page.maxScroll);
  const timeDrift = playing ? 0.12 * Math.sin(life.clock * 0.11) : 0;
  const morphPos = clamp(scrollFrac * 3 + timeDrift, 0, 3);
  galaxy.formation = morphPos;

  const fIdxA = Math.min(3, Math.floor(morphPos));
  const fIdxB = Math.min(3, fIdxA + 1);
  const fMix = smooth(morphPos - fIdxA);
  const abyssWeight = clamp((morphPos - 2.15) / 0.85);

  if (playing) galaxy.angle += dt * 0.085;

  // Pitch-black deep-space void backdrop with ultra-subtle cosmic depth vignette
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#020408";
  ctx.fillRect(0, 0, w, h);

  // Subtle ambient galactic dust glow (dimmed in the abyss formation so the dark center reads clearly)
  const coreRadius = Math.min(w, h) * 0.58;
  const neb = ctx.createRadialGradient(cx, cy, coreRadius * (0.04 + abyssWeight * 0.14), cx, cy, coreRadius);
  if (abyssWeight > 0.3) {
    neb.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    neb.addColorStop(0.28, "rgba(22, 16, 44, 0.24)");
    neb.addColorStop(0.58, "rgba(18, 36, 48, 0.16)");
    neb.addColorStop(1, "rgba(2, 4, 8, 0)");
  } else {
    neb.addColorStop(0, "rgba(32, 54, 68, 0.24)");
    neb.addColorStop(0.38, "rgba(28, 18, 52, 0.16)");
    neb.addColorStop(0.75, "rgba(8, 14, 24, 0.08)");
    neb.addColorStop(1, "rgba(2, 4, 8, 0)");
  }
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, w, h);

  // 3D rotation matrices (inclination tilts smoothly across formations for parallax depth)
  const cosA = Math.cos(galaxy.angle);
  const sinA = Math.sin(galaxy.angle);
  const tilt = lerp(0.92, 0.52, abyssWeight) + Math.sin(life.clock * 0.07) * 0.06;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const roll = -0.24 + scrollFrac * 0.32;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);

  const focal = 2.4;
  const span = Math.min(w, h) * (page.wide ? 0.58 : 0.64);
  const sprites = galaxy.sprites;

  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < galaxy.particles.length; i++) {
    const p = galaxy.particles[i];
    const pa = p.f[fIdxA];
    const pb = p.f[fIdxB];
    const lx = pa[0] + (pb[0] - pa[0]) * fMix;
    const ly = pa[1] + (pb[1] - pa[1]) * fMix;
    const lz = pa[2] + (pb[2] - pa[2]) * fMix;

    // Spin around galactic Z axis (background field stars spin much slower)
    const rx = p.field ? lx : (lx * cosA - ly * sinA);
    const ry = p.field ? ly : (lx * sinA + ly * cosA);
    const rz = lz;

    // Tilt in 3D space (X rotation) + subtle roll (Z rotation)
    const ty = ry * cosT - rz * sinT;
    const tz = ry * sinT + rz * cosT;
    const sx3 = rx * cosR - ty * sinR;
    const sy3 = rx * sinR + ty * cosR;

    const depth = focal + tz + 0.85;
    if (depth <= 0.25) continue;
    const persp = focal / depth;
    const px = cx + sx3 * span * persp;
    const py = cy + sy3 * span * persp;

    if (px < -60 || px > w + 60 || py < -60 || py > h + 60) continue;

    // Real depth-of-field: closer particles are larger and softly blurred (bokeh sprite), focal core is crisp
    const nearness = clamp((1.15 - tz) / 1.9);
    const isBokeh = nearness > 0.64 && !p.field;
    const dofScale = isBokeh ? (1.7 + (nearness - 0.64) * 3.2) : (0.75 + nearness * 0.55);
    const drawSize = p.size * persp * dofScale * ratio * 3.4;

    const twinkle = playing ? (0.78 + 0.22 * Math.sin(life.clock * p.twinkleSpeed + p.twinklePhase)) : 0.9;
    const alpha = clamp(p.alpha * twinkle * (0.45 + nearness * 0.65), 0.05, 0.95);

    // In the Abyss formation, draw subtle tangential star-trail arcs for swirling vortex particles
    if (abyssWeight > 0.25 && !p.field && drawSize > 3) {
      const trailLen = abyssWeight * (6 + nearness * 14) * ratio;
      const dx = px - cx, dy = py - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const tx = (-dy / dist) * trailLen;
      const ty2 = (dx / dist) * trailLen;
      ctx.strokeStyle = p.tone === "Lumen"
        ? `rgba(126, 184, 201, ${(alpha * 0.42 * abyssWeight).toFixed(3)})`
        : (p.tone === "Violet"
          ? `rgba(138, 98, 204, ${(alpha * 0.36 * abyssWeight).toFixed(3)})`
          : `rgba(232, 240, 250, ${(alpha * 0.38 * abyssWeight).toFixed(3)})`);
      ctx.lineWidth = Math.max(0.8, p.size * 0.45 * ratio);
      ctx.beginPath();
      ctx.moveTo(px - tx, py - ty2);
      ctx.lineTo(px + tx * 0.35, py + ty2 * 0.35);
      ctx.stroke();
    }

    const sprite = sprites[(isBokeh ? "bokeh" : "core") + p.tone];
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, px - drawSize * 0.5, py - drawSize * 0.5, drawSize, drawSize);
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  // Dark abyssal void center in Formation 3
  if (abyssWeight > 0.15) {
    const abyssR = Math.min(w, h) * 0.14 * abyssWeight;
    if (abyssR > 2) {
    const voidG = ctx.createRadialGradient(cx, cy, 0, cx, cy, abyssR * 1.6);
    voidG.addColorStop(0, `rgba(0, 0, 0, ${(0.92 * abyssWeight).toFixed(3)})`);
    voidG.addColorStop(0.55, `rgba(2, 4, 8, ${(0.62 * abyssWeight).toFixed(3)})`);
    voidG.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = voidG;
    ctx.beginPath();
    ctx.arc(cx, cy, abyssR * 1.6, 0, Math.PI * 2);
    ctx.fill();
    }
  }

  // Draw the Halo slipspace entrance portal directly behind the Guardian during page load
  if (pm.active) drawPortalOnGalaxy(ctx, pose, pm);

  galaxy.drawnOnce = true;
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

const FRAME_INK = [12, 16, 19];

function cutOut(image, outline) {
  const w = image.naturalWidth, h = image.naturalHeight, [r, g, b] = FRAME_INK;
  const pen = reel.pen ||= sheet(w, h);
  pen.globalCompositeOperation = "copy";
  pen.drawImage(image, 0, 0);
  const pixels = pen.getImageData(0, 0, w, h), px = pixels.data, mask = outlineAt(outline, w, h);
  for (let i = 0; i < px.length; i += 4) {
    const glow = Math.max(px[i] - r, px[i + 1] - g, px[i + 2] - b);
    const alpha = Math.max(mask ? mask[i + 3] / 255 : 0, Math.min(1, (glow - 6) / 24));
    if (alpha < 1) {
      const rest = 1 - alpha, solid = Math.max(alpha, 0.01);
      px[i] = (px[i] - r * rest) / solid;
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
  if (reel.first && index) await idle();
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

function fillReel() {
  if (reel.filled) return;
  reel.filled = true;
  const queue = [];
  for (const step of saveData ? [8, 4] : [8, 4, 2, 1]) {
    for (let i = 0; i < reel.count; i += step) if (!queue.includes(i)) queue.push(i);
  }
  if (!queue.includes(reel.count - 1)) queue.splice(1, 0, reel.count - 1);
  queue.shift();
  const worker = async () => {
    while (queue.length) await loadFrame(queue.shift()).catch(() => {});
  };
  for (let i = 0; i < 5; i++) worker();
}

function paintReel(context, at, left, top, w, h, alphaScale = 1) {
  const { frames, count } = reel;
  const spot = clamp(at) * (count - 1);
  let a = Math.floor(spot), b = a + 1;
  while (a >= 0 && !frames[a]) a--;
  while (b < count && !frames[b]) b++;
  if (a < 0) a = b;
  if (!frames[a]) return;
  let mix = frames[b] && b !== a ? (spot - a) / (b - a) : 0;
  if (mix <= 0.02) mix = 0;
  context.globalAlpha = (1 - mix) * alphaScale;
  context.drawImage(frames[a], left, top, w, h);
  if (mix) {
    context.globalCompositeOperation = "lighter";
    context.globalAlpha = mix * alphaScale;
    context.drawImage(frames[b], left, top, w, h);
    context.globalCompositeOperation = "source-over";
  }
  context.globalAlpha = 1;
}

// Slow, deliberate armor & Lumen eye cycle (~15 seconds full open/close)
const REEL_OPEN = 0.72;
const pingPong = () => 0.5 - 0.5 * Math.cos(life.clock * 0.42);

const FRAME_FILL = 0.983, FRAME_MID = 0.497, FRAME_RATIO = 0.8;
const MATCH = 1.006;

/* ---------- The living Guardian film: one fixed centered canvas for the whole page ---------- */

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
  if (galaxyCanvas) {
    galaxy.ctx = galaxyCanvas.getContext("2d");
    galaxy.sprites = buildSprites();
    galaxy.particles = buildGalaxyParticles();
    resizeGalaxy();
  }
  return openReel().then(() => {
    portal.started = true;
    if (playing) fillReel();
  });
}

function drawFilm(pose, scroll, pm) {
  const ctx = film.context;
  const ratio = filmCanvas.width / filmCanvas.clientWidth;
  ctx.clearRect(0, 0, filmCanvas.width, filmCanvas.clientHeight);

  if (pm.guardianAlpha <= 0.005 || pose.h <= 4) return;

  const pullDepthScale = 1 + clamp(drag.y / (Math.max(200, pose.h) * 2.6), -0.05, 0.06);
  const totalScale = pm.guardianScale * pullDepthScale;
  const fh = Math.max(0, (pose.h * breath() / MATCH / FRAME_FILL) * totalScale * ratio);
  if (fh <= 4) return;
  const fw = fh * FRAME_RATIO;
  const cx = (pose.x + drag.x) * ratio;
  const cy = (pose.y + drag.y - lift() * pose.h * pm.guardianScale) * ratio;

  ctx.save();
  ctx.translate(cx, cy);
  if (Math.abs(drag.rot) > 0.0005) ctx.rotate(drag.rot);

  // Subtle steady blue eye/core ambient pulse on Ink, plus stronger cool blue aura during emergence or grab
  const onInk = 1 - groundAt(scroll + pose.y);
  const idleGlow = onInk * (0.10 + 0.08 * humanBreath(life.clock));
  const auraStrength = Math.max(idleGlow, pm.auraAlpha * 0.72, drag.glow * 0.65);

  if (auraStrength > 0.02) {
    const auraR = Math.max(0, fh * (0.46 + drag.glow * 0.14 + pm.auraAlpha * 0.18));
    if (auraR > 2) {
    const ag = ctx.createRadialGradient(0, -fh * 0.06, auraR * 0.08, 0, -fh * 0.04, auraR);
    ag.addColorStop(0, `rgba(168, 232, 255, ${(0.55 * auraStrength).toFixed(3)})`);
    ag.addColorStop(0.42, `rgba(126, 184, 201, ${(0.32 * auraStrength).toFixed(3)})`);
    if (pm.auraAlpha > 0.05) {
      ag.addColorStop(0.72, `rgba(122, 82, 214, ${(0.18 * pm.auraAlpha).toFixed(3)})`);
    }
    ag.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(0, -fh * 0.04, auraR, 0, Math.PI * 2);
    ctx.fill();
    }
  }

  // Soft feathered magnetic cyan halo flare while held in Grab-and-Move
  if (drag.glow > 0.03) {
    const ringR = fh * (0.44 + 0.025 * Math.sin(life.clock * 3.2));
    if (ringR > 6) {
      const mg = ctx.createRadialGradient(0, -fh * 0.04, ringR * 0.52, 0, -fh * 0.04, ringR);
      mg.addColorStop(0, "rgba(0, 0, 0, 0)");
      mg.addColorStop(0.55, `rgba(126, 184, 201, ${(0.24 * drag.glow).toFixed(3)})`);
      mg.addColorStop(0.82, `rgba(176, 234, 255, ${(0.32 * drag.glow).toFixed(3)})`);
      mg.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, -fh * 0.04, ringR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  paintReel(ctx, REEL_OPEN * pingPong(), -fw / 2, -fh * FRAME_MID, fw, fh, pm.guardianAlpha);
  ctx.restore();
}

function stepFilm(scroll, dt) {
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
  stepDrag(dt);
  const pose = place(scroll);
  drag.lastPose = pose;

  if (portal.active && portal.started && playing) {
    portal.t = Math.min(PORTAL_DURATION, portal.t + dt);
    if (portal.t >= PORTAL_DURATION) {
      portal.active = false;
      portal.done = true;
    }
  }
  const pm = portalMetrics(portal.t);

  const target = pm.active ? 1 : presence(scroll, pose, gone);
  film.opacity = film.opacity < 0 ? target : lerp(film.opacity, target, 1 - Math.exp(-5 * dt));
  filmCanvas.style.opacity = film.opacity.toFixed(3);

  drawGalaxy(scroll, dt, pose, pm);
  drawFilm(pose, scroll, pm);
}

/* ---------- Drifting headlines and the pinned showcase ---------- */

function startScroll({ gsap, ScrollTrigger, Lenis }) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
  if (reduce) return;

  $$("[data-drift]").forEach((line, i) => {
    const room = () => Math.max(0, line.parentElement.clientWidth - line.offsetWidth);
    const shift = () => Math.min(room(), innerWidth * 0.16);
    const start = () => (page.wide ? -shift() / 2 : 0);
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
  const dt = life.last ? clamp((now - life.last) / 1000, 0, 0.1) : 0.016;
  life.last = now;
  if (playing) life.clock += dt;
  const scroll = scrollY;
  paintHeader(scroll);
  stepFilm(scroll, dt);
}

function tick(now) {
  requestAnimationFrame(tick);
  if (glide) glide(now);
  draw(now);
}

function relayout() {
  measure();
  resizeFilm();
  resizeGalaxy();
}

async function startEngine() {
  try {
    startScroll(await import("/assets/vendor/v2-engine.min.js"));
  } catch (error) {
    root.classList.remove("js");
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
  if (playing && reel.first) fillReel();
}));

// Lightweight read-only telemetry for automated verification
window.__ancilla = {
  getState: () => ({
    breathPeriod: BREATH_PERIOD,
    portalActive: portal.active,
    portalDone: portal.done,
    portalT: Number(portal.t.toFixed(3)),
    dragActive: drag.active,
    dragX: Number(drag.x.toFixed(2)),
    dragY: Number(drag.y.toFixed(2)),
    dragRot: Number(drag.rot.toFixed(4)),
    dragGlow: Number(drag.glow.toFixed(3)),
    galaxyFormation: Number(galaxy.formation.toFixed(3)),
    galaxyParticles: galaxy.particles.length,
    pose: { ...drag.lastPose },
  }),
  setPortalTime: (t) => {
    portal.started = true;
    portal.t = clamp(t, 0, PORTAL_DURATION);
    portal.done = portal.t >= PORTAL_DURATION;
    portal.active = !portal.done;
  },
};

if (filmCanvas && header) {
  measure();
  initGrabHandlers();
  new ResizeObserver(relayout).observe(document.body);
  addEventListener("resize", relayout);
  const painted = startFilm();
  requestAnimationFrame(tick);
  const loaded = new Promise((done) => {
    if (document.readyState === "complete") done();
    else addEventListener("load", done, { once: true });
  });
  Promise.allSettled([painted, loaded, document.fonts.ready])
    .then(() => requestAnimationFrame(() => setTimeout(startEngine, 60)));
}
