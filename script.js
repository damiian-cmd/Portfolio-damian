const menuButton = document.querySelector(".menu-button");
const navigation = document.querySelector("#navigation");

function closeMenu() {
  menuButton.setAttribute("aria-expanded", "false");
  navigation.classList.remove("is-open");
}

menuButton.addEventListener("click", () => {
  const isOpen = menuButton.getAttribute("aria-expanded") === "true";
  menuButton.setAttribute("aria-expanded", String(!isOpen));
  navigation.classList.toggle("is-open", !isOpen);
});

navigation.addEventListener("click", (event) => {
  if (event.target.closest("a")) closeMenu();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMenu();
});

const quoteForm = document.querySelector("#quote-form");
if (quoteForm) {
  const serviceSelect = document.querySelector("#service-select");
  const quoteMessage = document.querySelector("#quote-message");
  const clientName = document.querySelector("#client-name");
  const clientProject = document.querySelector("#client-project");
  const requestedService = new URLSearchParams(window.location.search).get("servicio");
  if (requestedService && [...serviceSelect.options].some((option) => option.value === requestedService)) {
    serviceSelect.value = requestedService;
  }

  document.querySelectorAll("[data-service]").forEach((link) => {
    link.addEventListener("click", () => {
      serviceSelect.value = link.dataset.service;
    });
  });

  [clientName, clientProject].forEach((field) => {
    field.addEventListener("input", () => field.setCustomValidity(""));
  });

  quoteForm.addEventListener("submit", (event) => {
    const requiredFields = [clientName, clientProject];
    const emptyField = requiredFields.find((field) => !field.value.trim());
    if (emptyField) {
      event.preventDefault();
      emptyField.setCustomValidity("Completá este campo para continuar.");
      emptyField.reportValidity();
      return;
    }

    const fields = [
      ["Nombre", clientName.value],
      ["Negocio", document.querySelector("#client-business").value],
      ["Servicio", serviceSelect.value],
      ["Servicios adicionales", [...quoteForm.querySelectorAll(".quote-extras input:checked")]
        .map((input) => input.value).join(", ")],
      ["Web actual", document.querySelector("#client-website").value],
      ["Plazo estimado", document.querySelector("#client-timeline").value],
    ];
    const details = fields
      .filter(([, value]) => value.trim())
      .map(([label, value]) => `${label}: ${value.trim()}`);

    quoteMessage.value = [
      "Hola Damián, quiero solicitar un presupuesto.",
      "",
      ...details,
      "",
      "Detalles del proyecto:",
      clientProject.value.trim(),
    ].join("\n");
  });
}

document.querySelector("#year").textContent = new Date().getFullYear();

const projectPreviews = document.querySelectorAll("img[data-snapshot]");
const snapshotBase = "https://raw.githubusercontent.com/damiian-cmd/Portfolio-damian/main/";
const snapshotRefreshInterval = 5 * 60 * 1000;

function refreshProjectPreviews() {
  if (document.visibilityState === "hidden") return;

  const cacheVersion = Math.floor(Date.now() / snapshotRefreshInterval);
  projectPreviews.forEach((preview) => {
    const url = `${snapshotBase}${preview.dataset.snapshot}?v=${cacheVersion}`;
    if (preview.src === url) return;

    const snapshot = new Image();
    snapshot.addEventListener("load", () => {
      preview.src = url;
    }, { once: true });
    snapshot.src = url;
  });
}

if (projectPreviews.length) {
  refreshProjectPreviews();
  setInterval(refreshProjectPreviews, snapshotRefreshInterval);
  document.addEventListener("visibilitychange", refreshProjectPreviews);
}

const siteHeader = document.querySelector(".site-header");

function updateScrollProgress() {
  const scrollDistance = document.documentElement.scrollHeight - window.innerHeight;
  const progress = scrollDistance > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollDistance)) : 0;
  siteHeader.style.setProperty("--scroll-progress", String(progress));
  siteHeader.classList.toggle("is-scrolled", window.scrollY > 12);
}

window.addEventListener("scroll", updateScrollProgress, { passive: true });
window.addEventListener("resize", updateScrollProgress);
document.querySelectorAll(".faq-list details").forEach((question) => {
  question.addEventListener("toggle", updateScrollProgress);
});
updateScrollProgress();

const hero = document.querySelector(".hero");
const motionPointer = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

hero.addEventListener("pointermove", (event) => {
  if (!motionPointer.matches || event.pointerType !== "mouse") return;
  const bounds = hero.getBoundingClientRect();
  const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
  const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;
  hero.style.setProperty("--art-x", `${horizontal * -18}px`);
  hero.style.setProperty("--art-y", `${vertical * -14}px`);
});

hero.addEventListener("pointerleave", () => {
  hero.style.removeProperty("--art-x");
  hero.style.removeProperty("--art-y");
});

document.querySelectorAll("[data-tilt]").forEach((tiltSurface) => {
  tiltSurface.addEventListener("pointermove", (event) => {
    if (!motionPointer.matches || event.pointerType !== "mouse") return;
    const bounds = tiltSurface.getBoundingClientRect();
    const horizontal = (event.clientX - bounds.left) / bounds.width;
    const vertical = (event.clientY - bounds.top) / bounds.height;
    tiltSurface.style.setProperty("--tilt-x", `${(0.5 - vertical) * 13}deg`);
    tiltSurface.style.setProperty("--tilt-y", `${(horizontal - 0.5) * 17}deg`);
    tiltSurface.style.setProperty("--tilt-lift", "14px");
    tiltSurface.style.setProperty("--tilt-light", "1");
    tiltSurface.style.setProperty("--light-x", `${horizontal * 100}%`);
    tiltSurface.style.setProperty("--light-y", `${vertical * 100}%`);
  });

  tiltSurface.addEventListener("pointerleave", () => {
    ["--tilt-x", "--tilt-y", "--tilt-lift", "--tilt-light", "--light-x", "--light-y"].forEach((property) => {
      tiltSurface.style.removeProperty(property);
    });
  });
});

if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
  const animatedPanels = CSS.supports("animation-timeline: view()") ? "" : ", [data-scroll-panel]";
  const targets = document.querySelectorAll(".section-heading, .contact-intro" + animatedPanels);

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove("reveal-waiting");
      entry.target.classList.add("reveal-visible");
      observer.unobserve(entry.target);
    });
  }, { rootMargin: "0px 0px -30px 0px", threshold: 0.08 });

  targets.forEach((target) => {
    if (target.getBoundingClientRect().bottom <= 0) return;
    target.classList.add("reveal-waiting");
    observer.observe(target);
  });
}
