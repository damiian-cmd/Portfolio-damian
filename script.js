const siteHeader = document.querySelector(".site-header");

function updateScrollProgress() {
  const scrollDistance = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollDistance > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollDistance)) : 0;
  siteHeader.style.setProperty("--scroll-progress", String(progress));
  siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
}

window.addEventListener("scroll", updateScrollProgress, { passive: true });
window.addEventListener("resize", updateScrollProgress);
updateScrollProgress();

function animateTabTitle() {
  const completeTitle = document.title;
  const titles = document.querySelector("title")?.dataset.rotation?.split("|") ?? [];
  const titleInterval = 3000;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (titles.length < 2) return;

  let timer = null;
  let index = 0;

  function stop() {
    clearInterval(timer);
    timer = null;
    index = 0;
    document.title = completeTitle;
  }

  function advance() {
    index = (index + 1) % titles.length;
    document.title = titles[index];
  }

  function syncPlayback() {
    if (document.hidden || motion.matches) stop();
    else if (timer === null) {
      document.title = titles[index];
      timer = setInterval(advance, titleInterval);
    }
  }

  document.addEventListener("visibilitychange", syncPlayback);
  motion.addEventListener("change", syncPlayback);
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", syncPlayback);
  syncPlayback();
}

animateTabTitle();
