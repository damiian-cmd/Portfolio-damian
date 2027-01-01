(() => {
  const cycleDuration = 5600;
  const playbackRate = 7 / 3;
  const drawDuration = 2650;
  const logoNamespace = "http://www.w3.org/2000/svg";

  function ease(progress) {
    return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, progress)));
  }

  function buildOutline(filled, outline) {
    const contours = [];
    const delays = [
      [0, 0, 90, 180, 270, 270, 270, 360],
      [120, 164, 208, 252, 296, 340],
      [120, 146, 173, 199, 226, 252],
    ];

    Array.from(filled.children).forEach((group, line) => {
      const copy = group.cloneNode(true);
      copy.removeAttribute("aria-label");
      copy.setAttribute("fill", "none");
      copy.setAttribute("stroke", "#18314E");
      copy.setAttribute("stroke-width", line === 0 ? "0.65" : "0.5");
      copy.setAttribute("stroke-linecap", "round");
      copy.setAttribute("stroke-linejoin", "round");
      outline.append(copy);

      copy.querySelectorAll("path, ellipse, circle").forEach((shape, index) => {
        shape.removeAttribute("fill");
        // Give counters and detached details their own dash so they fully draw.
        const subpaths = shape.getAttribute("d")?.match(/M[^M]+/g);
        const strokes = subpaths?.length > 1
          ? subpaths.map((d) => {
              const stroke = shape.cloneNode(false);
              stroke.setAttribute("d", d);
              shape.before(stroke);
              return stroke;
            })
          : [shape];
        if (strokes[0] !== shape) shape.remove();

        for (const stroke of strokes) {
          const length = stroke.getTotalLength();
          stroke.setAttribute("stroke-dasharray", length);
          contours.push({ stroke, length, delay: delays[line][index] });
        }
      });
    });
    return contours;
  }

  const root = document.documentElement;
  const intro = document.querySelector(".logo-intro");
  const destination = document.querySelector(".logo-header-art");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let isPlaying = false;

  function shouldReduceMotion() {
    return motion.matches && !root.classList.contains("logo-intro-requested");
  }

  function playIntro() {
    if (shouldReduceMotion() || isPlaying) return;

    isPlaying = true;
    root.classList.add("logo-intro-active");
    const logo = destination.cloneNode(true);
    logo.setAttribute("class", "logo-intro__art");
    logo.firstElementChild.removeAttribute("id");
    intro.prepend(logo);

    const filled = logo.firstElementChild;
    const outline = document.createElementNS(logoNamespace, "g");
    logo.append(outline);
    const contours = buildOutline(filled, outline);
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let elapsed = 0;
    let previousFrame = null;
    let frame = null;

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      previousFrame = null;
    }

    function finish() {
      stop();
      listeners.abort();
      root.classList.remove("logo-intro-active", "logo-intro-requested");
      logo.remove();
      intro.style.removeProperty("--intro-curtain");
      isPlaying = false;
    }

    function render() {
      const fill = ease((elapsed - 3100) / 700);
      filled.setAttribute("opacity", fill);
      outline.setAttribute("opacity", 1 - fill);

      if (elapsed < 3100) {
        for (const { stroke, delay, length } of contours) {
          const drawn = ease((elapsed - delay) / drawDuration);
          stroke.setAttribute("stroke-dashoffset", length * (1 - drawn));
        }
      } else if (outline.dataset.completed !== "true") {
        for (const { stroke } of contours) stroke.setAttribute("stroke-dashoffset", "0");
        outline.dataset.completed = "true";
      }

      if (elapsed < 5000) return;

      const progress = ease((elapsed - 5000) / (cycleDuration - 5000));
      const target = destination.getBoundingClientRect();
      const stage = intro.getBoundingClientRect();
      const dx = target.left + target.width / 2 - (stage.left + stage.width / 2);
      const dy = target.top + target.height / 2 - (stage.top + stage.height / 2);
      const originalWidth = parseFloat(getComputedStyle(logo).width);
      const scale = 1 + (target.width / originalWidth - 1) * progress;

      logo.style.transform = `translate(${dx * progress}px, ${dy * progress}px) scale(${scale})`;
      intro.style.setProperty("--intro-curtain", 1 - progress);
    }

    function tick(now) {
      if (previousFrame !== null) elapsed += (now - previousFrame) * playbackRate;
      previousFrame = now;
      if (elapsed >= cycleDuration) {
        finish();
        return;
      }
      render();
      frame = requestAnimationFrame(tick);
    }

    function syncPlayback() {
      if (shouldReduceMotion()) finish();
      else if (document.hidden) stop();
      else if (frame === null) frame = requestAnimationFrame(tick);
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") finish();
    }, options);
    document.addEventListener("focusin", (event) => {
      if (!intro.contains(event.target)) finish();
    }, options);
    document.addEventListener("visibilitychange", syncPlayback, options);
    motion.addEventListener("change", syncPlayback, options);
    window.addEventListener("pagehide", finish, options);
    render();
    syncPlayback();
    intro.dataset.ready = "true";
  }

  if (root.classList.contains("logo-intro-active")) playIntro();

  document.addEventListener("click", (event) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest('a[href="#inicio"]')) playIntro();
  });

  window.addEventListener("hashchange", () => {
    if (!location.hash) playIntro();
  });
})();
