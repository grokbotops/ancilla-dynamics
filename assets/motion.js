// Ancilla Dynamics V2 motion.
// 1. Reveals and translucent Ink header.
// 2. Full-bleed Abyssal-inspired 3D deep-space galaxy particle + volumetric nebula field (100% dark space, 0-100% scroll).
// 3. Dedicated Halo Guardian slipspace entrance portal canvas (fully cleared & unmounted after ~2.4s).
// 4. Single fixed, centered living Guardian film canvas (0-100% scroll) with ~4.6s human breath
//    and localized body-part deformable spring-mesh grab (Android touch-scroll safe).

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
const portalCanvas = $("#portal-canvas");
const filmCanvas = $("#hero-film-canvas");
const hero = $(".opening");
const heroStage = $(".opening__stage");
const heroCopy = $(".opening__copy");
const berth = $(".berth");

// Cap backing store <= 1920px so GPU-accelerated 2D canvases never split across Skia partial-damage tiles on 1440p/4K screens
function safeRatio() {
  const maxDim = Math.max(innerWidth || 1, innerHeight || 1);
  return Math.min(devicePixelRatio || 1, 1.5, 1920 / maxDim);
}

function hardClear(ctx, canvas) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
}

/* ---------- Reveals ---------- */

const revealer = new IntersectionObserver((entries) => entries.forEach((entry) => {
  if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
  entry.target.classList.add("is-in");
  revealer.unobserve(entry.target);
}), { rootMargin: "0px 0px -8% 0px" });
$$("[data-reveal], .ledger > li").forEach((el) => revealer.observe(el));

/* ---------- The Guardian's calm, clearly visible resting-human clock (~4.6s full breath cycle) ---------- */

let playing = !reduce;
const life = { clock: 0, last: 0 };

const BREATH_PERIOD = 4.6;
function humanBreath(t) {
  const phase = (((t % BREATH_PERIOD) + BREATH_PERIOD) % BREATH_PERIOD) / BREATH_PERIOD;
  if (phase < 0.42) return 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.42);
  return 0.5 + 0.5 * Math.cos((Math.PI * (phase - 0.42)) / 0.58);
}

const breath = () => 1.0 + 0.032 * humanBreath(life.clock);
const lift = () => 0.022 * (humanBreath(life.clock) - 0.5) + 0.008 * Math.sin(life.clock * (Math.PI / BREATH_PERIOD));

/* ---------- Halo Guardian Slipspace Jump Entrance (~2.4s on / initial load, dedicated #portal-canvas) ---------- */

const PORTAL_DURATION = 2.4;
const portal = {
  ctx: null,
  w: 0,
  h: 0,
  ratio: 1,
  active: isHome && !reduce,
  t: isHome && !reduce ? 0 : PORTAL_DURATION,
  done: !(isHome && !reduce),
  started: false,
  startMs: 0,
};

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function resizePortal() {
  if (!portalCanvas || portal.done) return;
  const ratio = safeRatio();
  const w = Math.max(1, Math.round(innerWidth * ratio));
  const h = Math.max(1, Math.round(innerHeight * ratio));
  if (portalCanvas.width === w && portalCanvas.height === h) return;
  portalCanvas.width = w;
  portalCanvas.height = h;
  portal.w = w;
  portal.h = h;
  portal.ratio = ratio;
}

function teardownPortal() {
  portal.active = false;
  portal.done = true;
  if (!portalCanvas) return;
  if (portal.ctx && portalCanvas.width && portalCanvas.height) {
    hardClear(portal.ctx, portalCanvas);
  }
  portalCanvas.width = 0;
  portalCanvas.height = 0;
  portalCanvas.style.opacity = "0";
  portalCanvas.style.display = "none";
  portal.w = 0;
  portal.h = 0;
}

function portalMetrics(t) {
  if (portal.done || t >= PORTAL_DURATION) {
    return { active: false, voidR: 0, ringAlpha: 0, tendrilAlpha: 0, flash: 0, shockR: 0, shockAlpha: 0, guardianScale: 1, guardianAlpha: 1, auraAlpha: 0 };
  }
  const openU = smooth(t / 0.65);
  const closeU = smooth((t - 1.38) / 0.84);
  const voidR = openU * (1 - closeU);

  const ringAlpha = smooth(t / 0.35) * (1 - smooth((t - 1.55) / 0.72));
  const tendrilAlpha = smooth((t - 0.25) / 0.35) * (1 - smooth((t - 1.35) / 0.55));

  const flash = Math.exp(-Math.pow((t - 1.12) / 0.16, 2));
  const shockU = clamp((t - 0.96) / 0.78);
  const shockR = 0.45 + 2.55 * (1 - Math.pow(1 - shockU, 2.4));
  const shockAlpha = shockU > 0 && shockU < 1 ? Math.sin(Math.PI * Math.pow(shockU, 0.7)) * 0.92 : 0;

  const emergeU = clamp((t - 0.72) / 1.26);
  const emergeEase = 1 - Math.pow(1 - emergeU, 3);
  const guardianScale = lerp(0.16, 1.0, emergeEase);
  const guardianAlpha = smooth((t - 0.72) / 0.42);
  const auraAlpha = smooth((t - 0.82) / 0.30) * (1 - smooth((t - 1.55) / 0.80));

  return { active: true, voidR, ringAlpha, tendrilAlpha, flash, shockR, shockAlpha, guardianScale, guardianAlpha, auraAlpha };
}

function drawPortal(pose, pm) {
  if (!portalCanvas || !portal.ctx) return;
  if (!pm.active) {
    if (!portal.done) teardownPortal();
    return;
  }
  if (!portal.w || !portal.h) resizePortal();
  const ctx = portal.ctx;
  const ratio = portal.ratio;
  const w = portal.w, h = portal.h;

  hardClear(ctx, portalCanvas);

  const cx = pose.x * ratio;
  const cy = pose.y * ratio;
  const maxR = Math.min(w, h) * (page.wide ? 0.23 : 0.28);
  const r = maxR * pm.voidR;

  ctx.save();

  // 1. Deep violet & cyan slipspace corona
  if (pm.ringAlpha > 0.01 && r > 4) {
    const corona = ctx.createRadialGradient(cx, cy, r * 0.70, cx, cy, r * 2.25);
    corona.addColorStop(0, "rgba(128, 76, 236, 0)");
    corona.addColorStop(0.24, `rgba(128, 76, 236, ${(0.60 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(0.48, `rgba(96, 182, 224, ${(0.38 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(0.76, `rgba(72, 42, 148, ${(0.14 * pm.ringAlpha).toFixed(3)})`);
    corona.addColorStop(1, "rgba(72, 42, 148, 0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Jagged fractured-glass lightning tendrils crackling outward
  if (pm.tendrilAlpha > 0.01 && r > 6) {
    const stepTick = Math.floor(portal.t * 14);
    const tendrilCount = 16;
    ctx.lineCap = "round";
    ctx.lineJoin = "miter";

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

      for (let s = 0; s < pts.length - 1; s++) {
        const taper = 1 - s / (pts.length - 1);
        const segAlpha = pm.tendrilAlpha * (0.28 + 0.72 * taper);

        ctx.beginPath();
        ctx.moveTo(pts[s][0], pts[s][1]);
        ctx.lineTo(pts[s + 1][0], pts[s + 1][1]);
        ctx.strokeStyle = i % 2 === 0
          ? `rgba(148, 94, 248, ${(0.62 * segAlpha).toFixed(3)})`
          : `rgba(116, 194, 224, ${(0.66 * segAlpha).toFixed(3)})`;
        ctx.lineWidth = (1.2 + taper * 4.4) * ratio;
        ctx.stroke();

        ctx.strokeStyle = `rgba(235, 248, 255, ${(0.94 * segAlpha).toFixed(3)})`;
        ctx.lineWidth = (0.5 + taper * 1.15) * ratio;
        ctx.stroke();
      }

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
        ctx.strokeStyle = `rgba(168, 130, 255, ${(0.48 * pm.tendrilAlpha).toFixed(3)})`;
        ctx.lineWidth = 2.0 * ratio;
        ctx.stroke();
        ctx.strokeStyle = `rgba(230, 246, 255, ${(0.76 * pm.tendrilAlpha).toFixed(3)})`;
        ctx.lineWidth = 0.7 * ratio;
        ctx.stroke();
      }
    }
  }

  // 3. Pitch-black void center with feathered gravitational-lensing event horizon
  if (r > 2) {
    const hole = ctx.createRadialGradient(cx, cy, r * 0.76, cx, cy, r * 1.18);
    hole.addColorStop(0, "rgba(0, 0, 0, 1)");
    hole.addColorStop(0.68, "rgba(0, 0, 0, 0.98)");
    hole.addColorStop(0.84, `rgba(132, 82, 240, ${(0.82 * pm.ringAlpha).toFixed(3)})`);
    hole.addColorStop(0.92, `rgba(148, 222, 248, ${(0.88 * pm.ringAlpha).toFixed(3)})`);
    hole.addColorStop(1, "rgba(148, 222, 248, 0)");
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    if (pm.ringAlpha > 0.01) {
      for (let a = 0; a < 5; a++) {
        const startA = portal.t * (1.8 + a * 0.35) + (a * Math.PI * 2) / 5;
        const spanA = 0.45 + (a % 2) * 0.35;
        ctx.strokeStyle = a % 2 === 0
          ? `rgba(222, 246, 255, ${(0.76 * pm.ringAlpha).toFixed(3)})`
          : `rgba(176, 132, 255, ${(0.66 * pm.ringAlpha).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.2, r * (0.018 + (a % 3) * 0.009));
        ctx.beginPath();
        ctx.arc(cx, cy, r * (0.98 + (a % 2) * 0.03), startA, startA + spanA);
        ctx.stroke();
      }
    }
  }

  // 4. Feathered expanding shockwave band
  if (pm.shockAlpha > 0.01) {
    const sr = maxR * pm.shockR;
    const band = Math.max(14 * ratio, sr * 0.16);
    if (sr > band) {
      const sg = ctx.createRadialGradient(cx, cy, sr - band, cx, cy, sr + band * 0.45);
      sg.addColorStop(0, "rgba(128, 86, 232, 0)");
      sg.addColorStop(0.55, `rgba(128, 86, 232, ${(0.32 * pm.shockAlpha).toFixed(3)})`);
      sg.addColorStop(0.78, `rgba(176, 232, 255, ${(0.58 * pm.shockAlpha).toFixed(3)})`);
      sg.addColorStop(1, "rgba(176, 232, 255, 0)");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, sr + band * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Peak white-blue emergence flash
  if (pm.flash > 0.01) {
    const flashR = maxR * (1.7 + pm.flash * 1.5);
    if (flashR > 2) {
      const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
      fg.addColorStop(0, `rgba(244, 251, 255, ${(0.90 * pm.flash).toFixed(3)})`);
      fg.addColorStop(0.24, `rgba(154, 222, 248, ${(0.58 * pm.flash).toFixed(3)})`);
      fg.addColorStop(0.54, `rgba(122, 82, 224, ${(0.22 * pm.flash).toFixed(3)})`);
      fg.addColorStop(1, "rgba(122, 82, 224, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/* ---------- Page geometry ---------- */

const EMBLEM_RATIO = 0.52;

const page = { w: 0, h: 0, head: 0, wide: false, size: 0, mid: 0, maxScroll: 1, words: [], berth: null, hero: null };

function measure() {
  const y = scrollY;
  page.w = innerWidth;
  page.h = innerHeight;
  page.head = header.offsetHeight;
  page.wide = matchMedia("(min-width: 900px)").matches;
  page.maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);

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

/* ---------- Guardian placement ---------- */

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

const VEIL_INK = 0.72;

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
  const base = lerp(1, VEIL_INK, cover);
  return lerp(base, 1, drag.glow * 0.75);
}

/* ---------- Localized Body-Part Deformable Spring Mesh (Scrolltide Otis-Style + Android Scroll Safety) ---------- */

const MESH_COLS = 6; // 7 vertices horizontally
const MESH_ROWS = 8; // 9 vertices vertically
const meshVerts = [];
for (let r = 0; r <= MESH_ROWS; r++) {
  for (let c = 0; c <= MESH_COLS; c++) {
    meshVerts.push({
      u: c / MESH_COLS,
      v: r / MESH_ROWS,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
    });
  }
}

const drag = {
  active: false,
  pending: false,
  pointerId: null,
  pointerType: "mouse",
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  pullX: 0, // local pull vector in CSS px
  pullY: 0,
  grabU: 0.5, // normalized UV on the Guardian body where grabbed
  grabV: 0.5,
  glow: 0,
  deforming: false,
  maxDisp: 0,
  oppositeDisp: 0,
  holdTimer: null,
  lastPose: { x: 0, y: 0, h: 300 },
  lastBox: { left: 0, top: 0, w: 200, h: 300 },
};

const INTERACTIVE_SEL = "a, button, input, textarea, select, label, [role='button'], .site-header";

function hitGuardian(clientX, clientY, tight = false) {
  const b = drag.lastBox;
  if (!b.w || !b.h) return false;
  const cx = b.left + b.w * 0.5;
  const cy = b.top + b.h * 0.5;
  const rx = Math.max(44, b.w * (tight ? 0.44 : 0.54));
  const ry = Math.max(54, b.h * (tight ? 0.46 : 0.52));
  const dx = (clientX - cx) / rx;
  const dy = (clientY - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function setGrabCursor(state) {
  if (!state) delete document.body.dataset.grab;
  else if (document.body.dataset.grab !== state) document.body.dataset.grab = state;
}

function updateDragPull(clientX, clientY) {
  const rawX = clientX - drag.startX;
  const rawY = clientY - drag.startY;
  const maxPull = Math.min(page.w, page.h) * 0.20;
  drag.pullX = maxPull * Math.tanh(rawX / (maxPull * 1.25));
  drag.pullY = maxPull * 0.85 * Math.tanh(rawY / (maxPull * 1.25));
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
  drag.pullX = 0;
  drag.pullY = 0;
  setGrabCursor("");
}

function stepMesh(dt) {
  if (dt <= 0) return;
  const k = drag.active ? 96 : 78;
  const damp = drag.active ? 16.0 : 13.8;
  const sigma = 0.25; // tight anatomical falloff so grabbing one wing/crest/tail moves THAT part while rest stays grounded
  const inv2s2 = 1 / (2 * sigma * sigma);
  const substeps = Math.max(1, Math.ceil(dt / 0.02));
  const sdt = dt / substeps;

  let maxD = 0;
  let maxVel = 0;
  let oppD = 0;

  for (let i = 0; i < meshVerts.length; i++) {
    const v = meshVerts[i];
    let tx = 0, ty = 0;
    if (drag.active) {
      const du = (v.u - drag.grabU) * 0.82;
      const dv = v.v - drag.grabV;
      const dist2 = du * du + dv * dv;
      // Localized Gaussian weight + subtle 5% connected armored chassis transfer
      const w = Math.exp(-dist2 * inv2s2) * 0.95 + 0.05;
      tx = drag.pullX * w;
      ty = drag.pullY * w;
    }

    for (let s = 0; s < substeps; s++) {
      const ax = (tx - v.dx) * k - v.vx * damp;
      const ay = (ty - v.dy) * k - v.vy * damp;
      v.vx += ax * sdt;
      v.vy += ay * sdt;
      v.dx += v.vx * sdt;
      v.dy += v.vy * sdt;
    }

    const d = Math.hypot(v.dx, v.dy);
    const vel = Math.hypot(v.vx, v.vy);
    if (d > maxD) maxD = d;
    if (vel > maxVel) maxVel = vel;

    // Track opposite-side displacement for telemetry proof of localized deformation
    const oppDist = Math.hypot(v.u - (1 - drag.grabU), v.v - (1 - drag.grabV));
    if (oppDist < 0.22 && d > oppD) oppD = d;
  }

  if (!drag.active && maxD < 2.0 && maxVel < 12.0) {
    for (let i = 0; i < meshVerts.length; i++) {
      meshVerts[i].dx = 0; meshVerts[i].dy = 0;
      meshVerts[i].vx = 0; meshVerts[i].vy = 0;
    }
    drag.deforming = false;
    drag.maxDisp = 0;
    drag.oppositeDisp = 0;
  } else {
    drag.deforming = drag.active || maxD >= 0.12;
    drag.maxDisp = maxD;
    drag.oppositeDisp = oppD;
  }

  const targetGlow = drag.active ? 1 : 0;
  drag.glow = lerp(drag.glow, targetGlow, 1 - Math.exp(-(drag.active ? 12 : 5.5) * dt));
}

function captureGrabUV(clientX, clientY) {
  const b = drag.lastBox;
  drag.grabU = clamp((clientX - b.left) / Math.max(1, b.w), 0.05, 0.95);
  drag.grabV = clamp((clientY - b.top) / Math.max(1, b.h), 0.05, 0.95);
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
    captureGrabUV(e.clientX, e.clientY);

    if (!isTouch) {
      drag.active = true;
      drag.pending = false;
      setGrabCursor("active");
    } else {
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
          captureGrabUV(drag.lastX, drag.lastY);
          updateDragPull(drag.lastX, drag.lastY);
        }
      }, 180);
    }
  }, { passive: true });

  addEventListener("pointermove", (e) => {
    if (drag.active && e.pointerId === drag.pointerId) {
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      updateDragPull(e.clientX, e.clientY);
      return;
    }
    if (drag.pending && e.pointerId === drag.pointerId) {
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
      const dx = Math.abs(e.clientX - drag.startX);
      const dy = Math.abs(e.clientY - drag.startY);
      if (dy > 10 && dy >= dx * 0.9) {
        releaseDrag();
        return;
      }
      if (dx > 16 && dx > dy * 1.65) {
        clearHoldTimer();
        drag.pending = false;
        drag.active = true;
        updateDragPull(e.clientX, e.clientY);
      }
      return;
    }
    if (e.pointerType === "mouse" && !drag.active) {
      const overInteractive = e.target && e.target.closest && e.target.closest(INTERACTIVE_SEL);
      setGrabCursor(!overInteractive && hitGuardian(e.clientX, e.clientY, false) ? "ready" : "");
    }
  }, { passive: true });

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

// Affine-textured triangle draw for localized 2D mesh deformation (with tiny 0.6px anti-seam expansion)
function drawTexturedTriangle(ctx, img, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2) {
  const denom = u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1);
  if (Math.abs(denom) < 1e-4) return;

  const cx = (x0 + x1 + x2) / 3;
  const cy = (y0 + y1 + y2) / 3;
  const pad = (x, y) => {
    const dx = x - cx, dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * 0.65, y + (dy / len) * 0.65];
  };
  const [px0, py0] = pad(x0, y0);
  const [px1, py1] = pad(x1, y1);
  const [px2, py2] = pad(x2, y2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(px0, py0);
  ctx.lineTo(px1, py1);
  ctx.lineTo(px2, py2);
  ctx.closePath();
  ctx.clip();

  const a = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
  const b = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
  const c = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
  const d = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
  const e = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
  const f = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function drawDeformedFrame(ctx, img, left, top, w, h, ratio) {
  const iw = img.width, ih = img.height;
  const stride = MESH_COLS + 1;

  for (let r = 0; r < MESH_ROWS; r++) {
    for (let c = 0; c < MESH_COLS; c++) {
      const v00 = meshVerts[r * stride + c];
      const v10 = meshVerts[r * stride + c + 1];
      const v01 = meshVerts[(r + 1) * stride + c];
      const v11 = meshVerts[(r + 1) * stride + c + 1];

      const x00 = left + v00.u * w + v00.dx * ratio;
      const y00 = top + v00.v * h + v00.dy * ratio;
      const x10 = left + v10.u * w + v10.dx * ratio;
      const y10 = top + v10.v * h + v10.dy * ratio;
      const x01 = left + v01.u * w + v01.dx * ratio;
      const y01 = top + v01.v * h + v01.dy * ratio;
      const x11 = left + v11.u * w + v11.dx * ratio;
      const y11 = top + v11.v * h + v11.dy * ratio;

      const u0 = v00.u * iw, v0 = v00.v * ih;
      const u1 = v10.u * iw, v1 = v01.v * ih;

      drawTexturedTriangle(ctx, img, x00, y00, x10, y10, x11, y11, u0, v0, u1, v0, u1, v1);
      drawTexturedTriangle(ctx, img, x00, y00, x11, y11, x01, y01, u0, v0, u1, v1, u0, v1);
    }
  }
}

/* ---------- Full-Bleed Abyssal-Inspired 3D Deep-Space Galaxy (#galaxy-canvas) ---------- */

const galaxy = {
  ctx: null,
  w: 0,
  h: 0,
  ratio: 1,
  particles: [],
  fieldStars: [],
  sprites: null,
  nebula: null,
  angle: 0,
  formation: 0,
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
    coreWhite: makeGlowSprite(28, [
      [0, "rgba(255, 255, 255, 1)"],
      [0.24, "rgba(242, 248, 255, 0.94)"],
      [0.54, "rgba(196, 224, 248, 0.34)"],
      [1, "rgba(196, 224, 248, 0)"],
    ]),
    bokehWhite: makeGlowSprite(52, [
      [0, "rgba(248, 252, 255, 0.72)"],
      [0.40, "rgba(220, 236, 252, 0.34)"],
      [0.76, "rgba(160, 194, 230, 0.08)"],
      [1, "rgba(160, 194, 230, 0)"],
    ]),
    coreLumen: makeGlowSprite(28, [
      [0, "rgba(244, 253, 255, 1)"],
      [0.26, "rgba(146, 218, 240, 0.94)"],
      [0.60, "rgba(126, 184, 201, 0.32)"],
      [1, "rgba(126, 184, 201, 0)"],
    ]),
    bokehLumen: makeGlowSprite(52, [
      [0, "rgba(176, 234, 250, 0.64)"],
      [0.44, "rgba(126, 184, 201, 0.30)"],
      [0.80, "rgba(76, 148, 178, 0.07)"],
      [1, "rgba(76, 148, 178, 0)"],
    ]),
    coreViolet: makeGlowSprite(28, [
      [0, "rgba(240, 232, 255, 0.98)"],
      [0.30, "rgba(162, 118, 242, 0.80)"],
      [0.64, "rgba(104, 68, 188, 0.24)"],
      [1, "rgba(104, 68, 188, 0)"],
    ]),
    bokehViolet: makeGlowSprite(56, [
      [0, "rgba(166, 122, 246, 0.44)"],
      [0.46, "rgba(108, 70, 188, 0.20)"],
      [0.82, "rgba(66, 40, 134, 0.05)"],
      [1, "rgba(66, 40, 134, 0)"],
    ]),
    coreWarm: makeGlowSprite(28, [
      [0, "rgba(255, 251, 244, 1)"],
      [0.28, "rgba(252, 226, 192, 0.88)"],
      [0.62, "rgba(218, 178, 136, 0.24)"],
      [1, "rgba(218, 178, 136, 0)"],
    ]),
    bokehWarm: makeGlowSprite(44, [
      [0, "rgba(255, 238, 212, 0.54)"],
      [0.46, "rgba(232, 194, 150, 0.22)"],
      [0.82, "rgba(180, 140, 102, 0.04)"],
      [1, "rgba(180, 140, 102, 0)"],
    ]),
    dustLumen: makeGlowSprite(96, [
      [0, "rgba(126, 198, 224, 0.14)"],
      [0.48, "rgba(72, 138, 174, 0.07)"],
      [1, "rgba(72, 138, 174, 0)"],
    ]),
    dustViolet: makeGlowSprite(96, [
      [0, "rgba(130, 86, 218, 0.14)"],
      [0.48, "rgba(82, 48, 158, 0.06)"],
      [1, "rgba(82, 48, 158, 0)"],
    ]),
  };
}

function buildNebulaBackdrop(w, h) {
  const dim = page.wide ? Math.min(960, Math.max(512, Math.round(Math.max(w, h) * 0.72))) : 420;
  const c = document.createElement("canvas");
  c.width = dim;
  c.height = dim;
  const g = c.getContext("2d");

  const clouds = [
    { x: 0.50, y: 0.50, r: 0.56, stops: [[0, "rgba(126, 194, 222, 0.20)"], [0.42, "rgba(74, 118, 168, 0.12)"], [0.78, "rgba(28, 36, 74, 0.05)"], [1, "rgba(28, 36, 74, 0)"]] },
    { x: 0.20, y: 0.28, r: 0.48, stops: [[0, "rgba(122, 78, 210, 0.22)"], [0.50, "rgba(72, 44, 146, 0.10)"], [1, "rgba(72, 44, 146, 0)"]] },
    { x: 0.80, y: 0.70, r: 0.50, stops: [[0, "rgba(96, 178, 212, 0.20)"], [0.48, "rgba(44, 98, 144, 0.09)"], [1, "rgba(44, 98, 144, 0)"]] },
    { x: 0.78, y: 0.22, r: 0.44, stops: [[0, "rgba(136, 92, 224, 0.18)"], [0.52, "rgba(68, 42, 138, 0.08)"], [1, "rgba(68, 42, 138, 0)"]] },
    { x: 0.18, y: 0.78, r: 0.46, stops: [[0, "rgba(84, 162, 198, 0.18)"], [0.50, "rgba(38, 82, 126, 0.08)"], [1, "rgba(38, 82, 126, 0)"]] },
    { x: 0.52, y: 0.48, r: 0.24, stops: [[0, "rgba(255, 240, 218, 0.14)"], [0.52, "rgba(156, 208, 232, 0.07)"], [1, "rgba(156, 208, 232, 0)"]] },
  ];

  for (const cl of clouds) {
    const cx = cl.x * dim, cy = cl.y * dim, cr = cl.r * dim;
    const grad = g.createRadialGradient(cx, cy, 0, cx, cy, cr);
    for (const [o, col] of cl.stops) grad.addColorStop(o, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, dim, dim);
  }
  return c;
}

function buildFieldStars() {
  const count = saveData ? 140 : (matchMedia("(min-width: 900px)").matches ? 560 : 280);
  const stars = [];
  for (let i = 0; i < count; i++) {
    const u1 = hash(i * 4.7 + 101);
    const u2 = hash(i * 9.3 + 202);
    const u3 = hash(i * 13.7 + 303);
    const u4 = hash(i * 19.1 + 404);
    const tone = u3 < 0.58 ? "White" : (u3 < 0.80 ? "Lumen" : (u3 < 0.92 ? "Violet" : "Warm"));
    stars.push({
      u: u1,
      v: u2,
      size: 0.65 + Math.pow(u4, 2.3) * 2.1,
      alpha: 0.36 + u4 * 0.58,
      twinkleSpeed: 0.45 + u3 * 1.35,
      twinklePhase: u1 * Math.PI * 2,
      tone,
    });
  }
  return stars;
}

function buildGalaxyParticles() {
  const count = page.wide ? 960 : 420;
  const particles = [];

  for (let i = 0; i < count; i++) {
    const u1 = hash(i * 3.1 + 1);
    const u2 = hash(i * 7.3 + 2);
    const u3 = hash(i * 11.7 + 3);
    const u4 = hash(i * 17.9 + 4);
    const u5 = hash(i * 23.3 + 5);
    const u6 = hash(i * 31.1 + 6);

    const isDust = i % 15 === 0;
    const tone = isDust
      ? (i % 30 === 0 ? "Lumen" : "Violet")
      : (u5 < 0.46 ? "White" : (u5 < 0.74 ? "Lumen" : (u5 < 0.91 ? "Violet" : "Warm")));

    // Formation 0: Dense full-bleed Abyssal-style sweeping 3-arm spiral vortex
    const arm0 = i % 3;
    const r0 = 0.08 + Math.pow(u1, 0.74) * 1.68;
    const theta0 = (arm0 * Math.PI * 2) / 3 + r0 * 3.55 + (u2 - 0.5) * (0.42 + r0 * 0.36);
    const f0 = [
      Math.cos(theta0) * r0,
      Math.sin(theta0) * r0,
      (u3 - 0.5) * (0.14 + (1 - clamp(r0 / 1.65)) * 0.22),
    ];

    // Formation 1: Grand barred spiral galaxy sweeping edge-to-edge
    let f1;
    if (u1 < 0.26) {
      const barPos = (u2 - 0.5) * 1.04;
      const barWidth = (u3 - 0.5) * 0.16;
      const barAng = 0.42;
      f1 = [
        barPos * Math.cos(barAng) - barWidth * Math.sin(barAng),
        barPos * Math.sin(barAng) + barWidth * Math.cos(barAng),
        (u4 - 0.5) * 0.14,
      ];
    } else {
      const arm1 = i % 2;
      const s = (u1 - 0.26) / 0.74;
      const r1 = 0.44 + Math.pow(s, 0.78) * 1.32;
      const theta1 = 0.42 + arm1 * Math.PI + Math.pow(s, 0.88) * 3.35 + (u2 - 0.5) * 0.40;
      f1 = [
        Math.cos(theta1) * r1,
        Math.sin(theta1) * r1,
        (u3 - 0.5) * 0.22,
      ];
    }

    // Formation 2: Irregular nebula spiral & sweeping tidal star streams
    const cluster = i % 7;
    const cAngles = [0.15, 1.05, 2.05, 3.1, 4.15, 5.05, 5.85];
    const cRadii = [0.28, 0.78, 0.58, 1.12, 0.90, 1.34, 1.52];
    const spread = 0.36 + u2 * 0.46;
    const ca = cAngles[cluster] + (u3 - 0.5) * 1.2;
    const cr = cRadii[cluster] + (u1 - 0.5) * spread;
    const f2 = [
      Math.cos(ca) * cr + (u4 - 0.5) * 0.36,
      Math.sin(ca) * cr + (u6 - 0.5) * 0.36,
      (u2 - 0.5) * 0.64,
    ];

    // Formation 3: Dense swirling Abyssal vortex / star-trail whirlpool with dark center void
    const r3 = 0.28 + Math.pow(u1, 0.70) * 1.48;
    const theta3 = u2 * Math.PI * 2 + r3 * 4.5;
    const f3 = [
      Math.cos(theta3) * r3,
      Math.sin(theta3) * r3,
      (u3 - 0.5) * 0.28 + (r3 - 0.75) * 0.16,
    ];

    particles.push({
      f: [f0, f1, f2, f3],
      tone,
      dust: isDust,
      size: isDust ? (16 + u4 * 24) : (0.95 + Math.pow(u4, 2.1) * 3.6),
      alpha: isDust ? (0.44 + u6 * 0.34) : (0.50 + u6 * 0.50),
      twinkleSpeed: 0.45 + u3 * 1.25,
      twinklePhase: u6 * Math.PI * 2,
    });
  }
  return particles;
}

function buildStarBackdrop(w, h, ratio) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!galaxy.fieldStars || !galaxy.sprites) return c;
  const sprites = galaxy.sprites;
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < galaxy.fieldStars.length; i++) {
    const s = galaxy.fieldStars[i];
    const px = s.u * w;
    const py = s.v * h;
    const ds = s.size * ratio * 3.0;
    g.globalAlpha = clamp(s.alpha * 0.88, 0.16, 0.96);
    g.drawImage(sprites["core" + s.tone], px - ds * 0.5, py - ds * 0.5, ds, ds);
  }
  return c;
}

function resizeGalaxy() {
  if (!galaxyCanvas) return;
  const ratio = page.wide ? safeRatio() : 1;
  const w = Math.max(1, Math.round(innerWidth * ratio));
  const h = Math.max(1, Math.round(innerHeight * ratio));
  if (galaxyCanvas.width === w && galaxyCanvas.height === h && galaxy.starCanvas) return;
  galaxyCanvas.width = w;
  galaxyCanvas.height = h;
  galaxy.w = w;
  galaxy.h = h;
  galaxy.ratio = ratio;
  galaxy.nebula = buildNebulaBackdrop(w, h);
  galaxy.starCanvas = buildStarBackdrop(w, h, ratio);
}

function drawGalaxy(scroll, dt) {
  if (!galaxy.ctx || !galaxy.w || !galaxy.h) return;

  const ctx = galaxy.ctx;
  const w = galaxy.w, h = galaxy.h, ratio = galaxy.ratio;
  const cx = w * 0.5 - drag.pullX * ratio * 0.08;
  const cy = h * 0.5 - drag.pullY * ratio * 0.08;

  const scrollFrac = clamp(scroll / page.maxScroll);
  const timeDrift = playing ? 0.12 * Math.sin(life.clock * 0.11) : 0;
  const morphPos = clamp(scrollFrac * 3 + timeDrift, 0, 3);
  galaxy.formation = morphPos;

  const fIdxA = Math.min(3, Math.floor(morphPos));
  const fIdxB = Math.min(3, fIdxA + 1);
  const fMix = smooth(morphPos - fIdxA);
  const abyssWeight = clamp((morphPos - 2.15) / 0.85);

  if (playing) galaxy.angle += dt * 0.085;
  if (!page.wide && galaxy.frameSkip++ % 2 === 1 && galaxy.starCanvas) return;

  // 1. Pitch-black deep-space void base
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#020408";
  ctx.fillRect(0, 0, w, h);

  // 2. Full-bleed volumetric nebula cloud backdrop
  if (galaxy.nebula) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(galaxy.angle * 0.22);
    const nebSpan = Math.hypot(w, h) * 1.08;
    ctx.globalAlpha = lerp(0.95, 0.72, abyssWeight);
    ctx.drawImage(galaxy.nebula, -nebSpan * 0.5, -nebSpan * 0.5, nebSpan, nebSpan);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  const sprites = galaxy.sprites;

  // 3. Edge-to-edge crisp deep-field background stars (pre-baked offscreen: 1 blit instead of 560!)
  ctx.globalCompositeOperation = "lighter";
  if (galaxy.starCanvas) {
    ctx.globalAlpha = 1;
    ctx.drawImage(galaxy.starCanvas, 0, 0);
  }

  // 4. Dense full-bleed 3D morphing galaxy & volumetric dust filaments
  const cosA = Math.cos(galaxy.angle);
  const sinA = Math.sin(galaxy.angle);
  const tilt = lerp(0.82, 0.46, abyssWeight) + Math.sin(life.clock * 0.07) * 0.06;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const roll = -0.22 + scrollFrac * 0.34;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);

  const focal = 2.35;
  const span = Math.max(w, h) * 0.68;

  for (let i = 0; i < galaxy.particles.length; i++) {
    const p = galaxy.particles[i];
    const pa = p.f[fIdxA];
    const pb = p.f[fIdxB];
    const lx = pa[0] + (pb[0] - pa[0]) * fMix;
    const ly = pa[1] + (pb[1] - pa[1]) * fMix;
    const lz = pa[2] + (pb[2] - pa[2]) * fMix;

    const rx = lx * cosA - ly * sinA;
    const ry = lx * sinA + ly * cosA;
    const rz = lz;

    const ty = ry * cosT - rz * sinT;
    const tz = ry * sinT + rz * cosT;
    const sx3 = rx * cosR - ty * sinR;
    const sy3 = rx * sinR + ty * cosR;

    const depth = focal + tz + 0.78;
    if (depth <= 0.25) continue;
    const persp = focal / depth;
    const px = cx + sx3 * span * persp;
    const py = cy + sy3 * span * persp;

    const pad = p.dust ? 180 : 64;
    if (px < -pad || px > w + pad || py < -pad || py > h + pad) continue;

    const nearness = clamp((1.25 - tz) / 2.1);

    if (p.dust) {
      const dustSize = p.size * persp * ratio * 3.8;
      ctx.globalAlpha = clamp(p.alpha * (0.42 + nearness * 0.45), 0.08, 0.68);
      ctx.drawImage(sprites["dust" + p.tone], px - dustSize * 0.5, py - dustSize * 0.5, dustSize, dustSize);
      continue;
    }

    const isBokeh = nearness > 0.68;
    const dofScale = isBokeh ? (1.55 + (nearness - 0.68) * 2.8) : (0.80 + nearness * 0.55);
    const drawSize = p.size * persp * dofScale * ratio * 3.4;

    const twinkle = playing ? (0.76 + 0.24 * Math.sin(life.clock * p.twinkleSpeed + p.twinklePhase)) : 0.92;
    const alpha = clamp(p.alpha * twinkle * (0.58 + nearness * 0.52), 0.16, 1.0);

    // Tangential star-trail streaks in Abyssal vortex formation
    if (abyssWeight > 0.25 && drawSize > 2.8) {
      const trailLen = abyssWeight * (8 + nearness * 18) * ratio;
      const dx = px - cx, dy = py - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const tx = (-dy / dist) * trailLen;
      const ty2 = (dx / dist) * trailLen;
      ctx.strokeStyle = p.tone === "Lumen"
        ? `rgba(146, 218, 240, ${(alpha * 0.52 * abyssWeight).toFixed(3)})`
        : (p.tone === "Violet"
          ? `rgba(166, 122, 246, ${(alpha * 0.46 * abyssWeight).toFixed(3)})`
          : `rgba(244, 249, 255, ${(alpha * 0.48 * abyssWeight).toFixed(3)})`);
      ctx.lineWidth = Math.max(0.85, p.size * 0.44 * ratio);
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
    const abyssR = Math.min(w, h) * 0.15 * abyssWeight;
    if (abyssR > 2) {
      const voidG = ctx.createRadialGradient(cx, cy, 0, cx, cy, abyssR * 1.65);
      voidG.addColorStop(0, `rgba(0, 0, 0, ${(0.94 * abyssWeight).toFixed(3)})`);
      voidG.addColorStop(0.55, `rgba(2, 4, 8, ${(0.66 * abyssWeight).toFixed(3)})`);
      voidG.addColorStop(1, "rgba(2, 4, 8, 0)");
      ctx.fillStyle = voidG;
      ctx.beginPath();
      ctx.arc(cx, cy, abyssR * 1.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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

function nearestFrames(at) {
  const { frames, count } = reel;
  const spot = clamp(at) * (count - 1);
  let a = Math.floor(spot), b = a + 1;
  while (a >= 0 && !frames[a]) a--;
  while (b < count && !frames[b]) b++;
  if (a < 0) a = b;
  if (!frames[a]) return null;
  let mix = frames[b] && b !== a ? (spot - a) / (b - a) : 0;
  if (mix <= 0.02) mix = 0;
  return { a: frames[a], b: mix ? frames[b] : null, mix };
}

// Smooth, clearly visible ~9.2s armor & glowing Lumen eye cycle
const REEL_OPEN = 0.72;
const pingPong = () => 0.5 - 0.5 * Math.cos(life.clock * 0.68);

const FRAME_FILL = 0.983, FRAME_MID = 0.497, FRAME_RATIO = 0.8;
const MATCH = 1.016;

/* ---------- The living Guardian film: one fixed centered canvas for the whole page ---------- */

const film = { opacity: 1, crossing: 0, context: null, ratio: 1 };

function resizeFilm() {
  const ratio = safeRatio();
  const w = Math.max(1, Math.round(innerWidth * ratio));
  const h = Math.max(1, Math.round(innerHeight * ratio));
  film.ratio = ratio;
  if (filmCanvas.width === w && filmCanvas.height === h) return;
  filmCanvas.width = w;
  filmCanvas.height = h;
}

function startFilm() {
  film.context = filmCanvas.getContext("2d");
  filmCanvas.style.opacity = "1";
  resizeFilm();
  if (galaxyCanvas) {
    galaxy.ctx = galaxyCanvas.getContext("2d");
    galaxy.sprites = buildSprites();
    galaxy.fieldStars = buildFieldStars();
    galaxy.particles = buildGalaxyParticles();
    resizeGalaxy();
  }
  if (portalCanvas) {
    portal.ctx = portalCanvas.getContext("2d");
    if (portal.active) {
      portalCanvas.style.display = "block";
      portalCanvas.style.opacity = "1";
      resizePortal();
    } else {
      teardownPortal();
    }
  }
  return openReel().then(() => {
    portal.started = true;
    if (playing) fillReel();
  });
}

function drawFilm(pose, pm) {
  const ctx = film.context;
  const ratio = film.ratio;

  // Bulletproof full-canvas reset every single frame (eliminates any Skia/ANGLE partial-clear horizontal line)
  hardClear(ctx, filmCanvas);

  if (pm.guardianAlpha <= 0.005 || pose.h <= 4) return;

  const fhCss = Math.max(0, (pose.h * breath() / MATCH / FRAME_FILL) * pm.guardianScale);
  if (fhCss <= 4) return;
  const fwCss = fhCss * FRAME_RATIO;
  const leftCss = pose.x - fwCss * 0.5;
  const topCss = (pose.y - lift() * pose.h * pm.guardianScale) - fhCss * FRAME_MID;

  drag.lastBox = { left: leftCss, top: topCss, w: fwCss, h: fhCss };

  const fh = fhCss * ratio;
  const fw = fwCss * ratio;
  const left = leftCss * ratio;
  const top = topCss * ratio;
  const cx = pose.x * ratio;
  const cy = (pose.y - lift() * pose.h * pm.guardianScale) * ratio;

  const overallAlpha = clamp(pm.guardianAlpha, 0, 1);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";

  // Calm, visibly living Lumen blue eye & core glow synced to the ~4.6s breath (subtle & refined, never a flat disc)
  const breathPulse = humanBreath(life.clock);
  const auraStrength = Math.max(0.16 + 0.22 * breathPulse, pm.auraAlpha * 0.70) * overallAlpha;
  if (auraStrength > 0.02) {
    const auraR = Math.max(0, fh * (0.36 + breathPulse * 0.04 + pm.auraAlpha * 0.14));
    if (auraR > 2) {
      const ag = ctx.createRadialGradient(cx, cy - fh * 0.06, auraR * 0.06, cx, cy - fh * 0.04, auraR);
      ag.addColorStop(0, `rgba(172, 236, 255, ${(0.46 * auraStrength).toFixed(3)})`);
      ag.addColorStop(0.45, `rgba(126, 184, 201, ${(0.24 * auraStrength).toFixed(3)})`);
      ag.addColorStop(1, "rgba(126, 184, 201, 0)");
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(cx, cy - fh * 0.04, auraR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw the Guardian (fast direct draw when at rest, localized 2D spring-mesh deformation when grabbing a body part!)
  const pair = nearestFrames(REEL_OPEN * pingPong());
  if (pair) {
    if (drag.deforming) {
      ctx.globalAlpha = overallAlpha;
      drawDeformedFrame(ctx, pair.a, left, top, fw, fh, ratio);
      if (pair.b && pair.mix > 0.04) {
        ctx.globalAlpha = overallAlpha * pair.mix;
        drawDeformedFrame(ctx, pair.b, left, top, fw, fh, ratio);
      }
    } else {
      ctx.globalAlpha = overallAlpha;
      ctx.drawImage(pair.a, left, top, fw, fh);
      if (pair.b && pair.mix > 0.04) {
        ctx.globalAlpha = overallAlpha * pair.mix;
        ctx.drawImage(pair.b, left, top, fw, fh);
      }
    }
  }

  // Subtle localized energy shimmer ONLY at the grabbed armor region (no giant flat circular disc!)
  if (drag.glow > 0.03) {
    const gx = left + drag.grabU * fw + drag.pullX * ratio * 0.85;
    const gy = top + drag.grabV * fh + drag.pullY * ratio * 0.85;
    const gr = Math.max(24 * ratio, fh * 0.16);
    const lg = ctx.createRadialGradient(gx, gy, gr * 0.05, gx, gy, gr);
    lg.addColorStop(0, `rgba(216, 248, 255, ${(0.55 * drag.glow).toFixed(3)})`);
    lg.addColorStop(0.42, `rgba(126, 184, 201, ${(0.28 * drag.glow).toFixed(3)})`);
    lg.addColorStop(1, "rgba(126, 184, 201, 0)");
    ctx.globalAlpha = 1;
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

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
  stepMesh(Math.min(0.12, dt));
  const pose = place(scroll);
  drag.lastPose = pose;

  if (portal.active && portal.started && playing) {
    if (!portal.startMs) portal.startMs = performance.now() - portal.t * 1000;
    portal.t = Math.min(PORTAL_DURATION, (performance.now() - portal.startMs) / 1000);
    if (portal.t >= PORTAL_DURATION) {
      teardownPortal();
    }
  }
  const pm = portalMetrics(portal.t);

  const target = pm.active ? 1 : presence(scroll, pose, gone);
  film.opacity = lerp(film.opacity, target, 1 - Math.exp(-5 * dt));
  filmCanvas.style.opacity = film.opacity.toFixed(3);

  drawGalaxy(scroll, dt);
  if (pm.active) drawPortal(pose, pm);
  drawFilm(pose, pm);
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

function draw(now) {
  const dt = life.last ? clamp((now - life.last) / 1000, 0, 0.1) : 0.016;
  life.last = now;
  if (playing) life.clock += dt;
  stepFilm(scrollY, dt);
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
  if (portal.active) resizePortal();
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

window.__ancilla = {
  getState: () => ({
    breathPeriod: BREATH_PERIOD,
    breathScale: Number(breath().toFixed(4)),
    breathLift: Number(lift().toFixed(4)),
    portalActive: portal.active,
    portalDone: portal.done,
    portalT: Number(portal.t.toFixed(3)),
    portalHidden: portalCanvas ? (portalCanvas.style.display === "none" && portalCanvas.width === 0) : true,
    dragActive: drag.active,
    dragDeforming: drag.deforming,
    grabU: Number(drag.grabU.toFixed(3)),
    grabV: Number(drag.grabV.toFixed(3)),
    meshMaxDisp: Number(drag.maxDisp.toFixed(2)),
    meshOppositeDisp: Number(drag.oppositeDisp.toFixed(2)),
    dragGlow: Number(drag.glow.toFixed(3)),
    galaxyFormation: Number(galaxy.formation.toFixed(3)),
    galaxyParticles: galaxy.particles.length,
    fieldStars: galaxy.fieldStars.length,
    pose: { ...drag.lastPose },
    box: { ...drag.lastBox },
  }),
  setPortalTime: (t) => {
    portal.started = true;
    portal.t = clamp(t, 0, PORTAL_DURATION);
    if (portal.t >= PORTAL_DURATION) {
      teardownPortal();
    } else {
      portal.done = false;
      portal.active = true;
      portal.startMs = performance.now() - portal.t * 1000;
      if (portalCanvas) {
        portalCanvas.style.display = "block";
        portalCanvas.style.opacity = "1";
        resizePortal();
      }
    }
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
