(() => {
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const saver = Boolean(navigator.connection && navigator.connection.saveData);
  const video = document.querySelector(".reel__video");
  const stage = document.querySelector(".stage");
  const pin = stage && stage.querySelector(".pin");
  const chamber = document.querySelector(".chamber");
  const chamberPin = chamber && chamber.querySelector(".chamber__pin");
  const trades = document.querySelector(".trades-beats");
  const tradesPin = trades && trades.querySelector(".trades-beats__pin");
  const toggles = document.querySelectorAll(".motion-toggle");
  const clamp = (v) => Math.min(1, Math.max(0, v));
  let paused = false, covered = false, queued = false, wanted = null;

  function attachReel() {
    if (!video || video.dataset.attached || reduce.matches || saver) return;
    video.dataset.attached = "true";
    for (const [src, type] of [[video.dataset.webm, 'video/webm; codecs="vp9"'], [video.dataset.mp4, "video/mp4"]]) {
      const source = document.createElement("source");
      source.src = src;
      source.type = type;
      video.append(source);
    }
    video.muted = true;
    video.addEventListener("playing", () => { root.dataset.reel = "live"; }, { once: true });
    video.load();
    syncReel();
  }

  function syncReel() {
    if (!video) return;
    video.hidden = reduce.matches;
    const play = Boolean(video.dataset.attached) && !reduce.matches && !paused && !covered && !document.hidden;
    if (play === wanted) return;
    wanted = play;
    if (play) video.play().catch(() => { wanted = null; });
    else video.pause();
  }

  const progress = (outer, inner) => {
    const travel = outer.offsetHeight - inner.offsetHeight;
    return travel > 1 ? clamp(-outer.getBoundingClientRect().top / travel) : null;
  };

  function frame() {
    queued = false;
    if (stage && pin) {
      const t = progress(stage, pin);
      const p = t === null ? 0 : clamp((t - 0.15) / 0.6);
      stage.style.setProperty("--p", p.toFixed(4));
      stage.toggleAttribute("data-wiping", p > 0 && p < 1);
      covered = p > 0.99 || stage.getBoundingClientRect().bottom < 0;
      syncReel();
    }
    if (chamber && chamberPin) {
      const q = progress(chamber, chamberPin);
      if (q === null) delete chamber.dataset.step;
      else chamber.dataset.step = String(Math.min(4, Math.floor(q * 4) + 1));
    }
    if (trades && tradesPin) {
      const q = progress(trades, tradesPin);
      if (q === null) delete trades.dataset.step;
      else trades.dataset.step = String(Math.min(5, Math.floor(q * 5) + 1));
    }
    if (stage && pin) {
      const ink = stage.querySelector(".scene--ink");
      const pinBox = pin.getBoundingClientRect();
      const p = Number(stage.style.getPropertyValue("--p")) || 0;
      const coverTop = pinBox.top + (1 - p) * pinBox.height;
      [ink && ink.querySelector(".hero__copy"), ink && ink.querySelector(".motion-toggle")].forEach((el) => {
        if (!el) return;
        const hidden = p > 0 && el.getBoundingClientRect().bottom <= coverTop + 1;
        el.toggleAttribute("inert", hidden);
        if (hidden) el.setAttribute("aria-hidden", "true");
        else el.removeAttribute("aria-hidden");
      });
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };

  toggles.forEach((button) => button.addEventListener("click", () => {
    paused = !paused;
    root.dataset.paused = String(paused);
    toggles.forEach((b) => {
      b.setAttribute("aria-pressed", String(paused));
      b.textContent = paused ? "Play motion" : "Pause motion";
    });
    syncReel();
  }));

  const riser = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add("is-in");
    riser.unobserve(entry.target);
  }), { rootMargin: "0px 0px -12% 0px" });
  document.querySelectorAll(".rise, .offer").forEach((el) => riser.observe(el));

  const callRow = document.querySelector('[data-offering="hvac-front-desk"]');
  if (callRow) {
    const lines = [...callRow.querySelectorAll(".call-line")];
    const show = () => {
      if (reduce.matches) {
        lines.forEach((line) => line.classList.add("is-in"));
        return;
      }
      lines.forEach((line, i) => setTimeout(() => line.classList.add("is-in"), 240 + i * 700));
    };
    const once = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      once.disconnect();
      show();
    }, { rootMargin: "0px 0px -12% 0px" });
    once.observe(callRow);
  }

  function canRun3D() {
    if (reduce.matches || saver) return false;
    if (innerWidth < 768 || Math.min(innerWidth, innerHeight) < 600) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) return false;
    const test = new URLSearchParams(location.search).get("emblem3d") === "test";
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !test });
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  }

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  document.addEventListener("visibilitychange", syncReel);
  reduce.addEventListener("change", () => { attachReel(); syncReel(); queue(); });
  frame();

  const afterLoad = () => requestAnimationFrame(() => setTimeout(() => {
    attachReel();
    if (!chamber || !canRun3D()) return;
    const near = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      near.disconnect();
      import("/assets/vendor/emblem3d.min.js")
        .then((module) => module.mount(chamber))
        .catch(() => { chamber.dataset.chamber = "still"; });
    }, { rootMargin: "75% 0px" });
    near.observe(chamber);
  }, 0));
  if (document.readyState === "complete") afterLoad();
  else addEventListener("load", afterLoad, { once: true });

  const engine = document.querySelector("[data-engine]");
  if (!engine || !engine.getAnimations) return;
  const track = engine.querySelector("[data-engine-track]");
  const engineStage = engine.querySelector("[data-engine-stage]");
  const marks = [...engine.querySelectorAll("[data-engine-mark]")];
  const copies = [...engine.querySelectorAll("[data-engine-copy]")];
  const native = CSS.supports("animation-range", "contain 0% contain 100%");
  let live = false, engineQueued = false, step = -1;
  let start = 0, range = 1, width = innerWidth, clips = [];

  function measure() {
    const box = track.getBoundingClientRect();
    start = box.top + scrollY;
    range = Math.max(1, box.height - innerHeight);
  }
  function render() {
    engineQueued = false;
    if (!live) return;
    const p = Math.min(1, Math.max(0, (scrollY - start) / range));
    const next = Math.min(3, Math.floor(p * 4));
    for (const clip of clips) clip.currentTime = p * 1000;
    if (next === step) return;
    step = next;
    marks.forEach((mark, i) => mark.classList.toggle("is-current", i === step));
  }
  function request() {
    if (engineQueued || !live) return;
    engineQueued = true;
    requestAnimationFrame(render);
  }
  function stop() {
    live = false;
    step = -1;
    clips = [];
    engine.classList.remove("is-live", "is-native");
  }
  function begin() {
    stop();
    if (reduce.matches || innerHeight < 440) return;
    try {
      engine.classList.add("is-live");
      engine.classList.toggle("is-native", native);
      const top = parseFloat(getComputedStyle(copies[0]).top) || 0;
      if (copies.some((copy) => copy.offsetHeight > innerHeight - top)) return stop();
      clips = native ? [] : engineStage.getAnimations({ subtree: true }).filter((a) => a.animationName);
      measure();
      live = true;
      render();
    } catch (error) {
      stop();
    }
  }
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", () => {
    if (innerWidth !== width) { width = innerWidth; begin(); }
    else if (live) { measure(); request(); }
  });
  reduce.addEventListener("change", begin);
  new ResizeObserver(() => { if (live) { measure(); request(); } }).observe(document.body);
  begin();
  if (live && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
