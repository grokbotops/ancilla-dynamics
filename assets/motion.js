(() => {
  const root = document.querySelector("[data-engine]");
  if (!root || !root.getAnimations) return;

  const track = root.querySelector("[data-engine-track]");
  const stage = root.querySelector("[data-engine-stage]");
  const marks = [...root.querySelectorAll("[data-engine-mark]")];
  const copies = [...root.querySelectorAll("[data-engine-copy]")];
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const native = CSS.supports("animation-range", "contain 0% contain 100%");

  let live = false, queued = false, step = -1;
  let start = 0, range = 1, width = innerWidth, clips = [];

  function measure() {
    const box = track.getBoundingClientRect();
    start = box.top + scrollY;
    range = Math.max(1, box.height - innerHeight);
  }

  function render() {
    queued = false;
    if (!live) return;
    const progress = Math.min(1, Math.max(0, (scrollY - start) / range));
    const next = Math.min(3, Math.floor(progress * 4));
    for (const clip of clips) clip.currentTime = progress * 1000;
    if (next === step) return;
    step = next;
    marks.forEach((mark, i) => mark.classList.toggle("is-current", i === step));
  }

  function request() {
    if (queued || !live) return;
    queued = true;
    requestAnimationFrame(render);
  }

  function stop() {
    live = false;
    step = -1;
    clips = [];
    root.classList.remove("is-live", "is-native");
  }

  function begin() {
    stop();
    if (still.matches || innerHeight < 440) return;
    try {
      root.classList.add("is-live");
      root.classList.toggle("is-native", native);
      const top = parseFloat(getComputedStyle(copies[0]).top) || 0;
      if (copies.some((copy) => copy.offsetHeight > innerHeight - top)) return stop();
      clips = native ? [] : stage.getAnimations({ subtree: true }).filter((a) => a.animationName);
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
  still.addEventListener("change", begin);
  new ResizeObserver(() => { if (live) { measure(); request(); } }).observe(document.body);

  begin();
  if (live && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
