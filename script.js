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
  if (event.key !== "Escape" || !navigation.classList.contains("is-open")) return;
  closeMenu();
  menuButton.focus();
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("#navigation, .menu-button") && navigation.classList.contains("is-open")) closeMenu();
});

const quoteForm = document.querySelector("#quote-form");
if (quoteForm) {
  const contactPanel = quoteForm.closest(".contact");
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

  quoteForm.addEventListener("focusin", (event) => {
    if (event.target.matches("input, select, textarea")) contactPanel.setAttribute("data-editing", "");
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

const sectionStack = document.querySelector(".section-stack");
const stackPanels = [...sectionStack.querySelectorAll(":scope > [data-scroll-panel]")];
const stackEdges = sectionStack.querySelector(".stack-edges");
const mobileStackEdges = siteHeader.querySelector(".mobile-stack-edges");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const topNavigation = window.matchMedia("(max-width: 1100px)");
const panelTops = [];
let edgeTop = 4;
let stackFrame = 0;

function updateStackEdges() {
  stackFrame = 0;
  if (reducedMotion.matches) return;

  const panels = stackPanels.map((panel) => panel.getBoundingClientRect());
  const contactBounds = panels[panels.length - 1];
  if (contactBounds.top >= window.innerHeight || contactBounds.bottom <= edgeTop) {
    stackPanels[stackPanels.length - 1].removeAttribute("data-editing");
  }
  let activeIndex = -1;
  let dockedIndex = -1;
  panels.forEach((panel, index) => {
    const limit = panelTops[index] + 2;
    if (panel.bottom <= edgeTop + 22) return;
    if (panel.top <= Math.max(limit, edgeTop + 22)) activeIndex = index;
    if (panel.top <= limit) dockedIndex = index;
  });
  const dockedTop = panels[dockedIndex]?.top ?? edgeTop;
  const visibleBottoms = panels.map((panel, index) => {
    const element = stackPanels[index];
    if (index >= dockedIndex) {
      element.removeAttribute("data-stack-peek");
      return panel.bottom;
    }
    // The older frame ends just under the active card so their borders meet.
    const peek = panel.top < edgeTop ? 0 : Math.max(0, Math.min(dockedTop - panel.top + 2, panel.height));
    element.setAttribute("data-stack-peek", "");
    element.style.setProperty("--stack-peek", `${peek}px`);
    return panel.top + peek;
  });
  const expectedEdges = Math.min(Math.max(activeIndex, 0), 3);
  let visibleEdges = 0;
  let nextTop = panels[activeIndex]?.top ?? edgeTop;
  for (let index = activeIndex - 1; index >= 0 && visibleEdges < expectedEdges; index--) {
    const panel = panels[index];
    if (panel.top >= edgeTop && panel.top <= nextTop - 12 && visibleBottoms[index] >= nextTop - 1) {
      visibleEdges++;
      nextTop = panel.top;
    }
  }

  const hiddenEdges = expectedEdges - visibleEdges;
  [stackEdges, mobileStackEdges].forEach((edges) => {
    if (hiddenEdges) edges.dataset.depth = String(hiddenEdges);
    else edges.removeAttribute("data-depth");
  });
}

function queueStackEdges() {
  if (!reducedMotion.matches && !stackFrame) stackFrame = requestAnimationFrame(updateStackEdges);
}

function sizeSectionStack() {
  if (reducedMotion.matches) {
    if (!sectionStack.hasAttribute("data-stacking")) return;
    sectionStack.removeAttribute("data-stacking");
    stackEdges.removeAttribute("data-depth");
    mobileStackEdges.removeAttribute("data-depth");
    stackPanels.forEach((panel) => panel.removeAttribute("data-stack-peek"));
    return;
  }

  const headerHeight = topNavigation.matches ? siteHeader.offsetHeight : 0;
  const start = headerHeight ? headerHeight + 10 : 20;
  const step = headerHeight ? 14 : 36;
  const pause = headerHeight ? 60 : 115;
  edgeTop = headerHeight + 4;
  sectionStack.style.setProperty("--stack-edge-top", `${edgeTop}px`);

  stackPanels.forEach((panel, index) => {
    const desiredTop = start + index * step;
    const visibleTop = window.innerHeight - panel.offsetHeight - 16;
    const top = Math.min(desiredTop, visibleTop);
    panelTops[index] = top;
    panel.style.setProperty("--stack-top", `${top}px`);
    panel.style.setProperty("--stack-layer", String(index + 1));

    const nextAnchor = stackPanels[index + 1]?.previousElementSibling;
    if (nextAnchor) {
      nextAnchor.style.setProperty("--stack-gap", `${pause + step}px`);
    } else {
      const tail = Math.max(90, window.innerHeight - panel.offsetHeight - top + 65);
      sectionStack.style.setProperty("--stack-tail", `${tail}px`);
    }
  });

  sectionStack.setAttribute("data-stacking", "");
  queueStackEdges();
}

sizeSectionStack();
window.addEventListener("scroll", queueStackEdges, { passive: true });
window.addEventListener("resize", sizeSectionStack);
reducedMotion.addEventListener?.("change", sizeSectionStack);
sectionStack.addEventListener("animationend", queueStackEdges);
sectionStack.addEventListener("focusin", queueStackEdges);
sectionStack.addEventListener("focusout", queueStackEdges);
if ("ResizeObserver" in window) {
  const stackObserver = new ResizeObserver(sizeSectionStack);
  stackPanels.forEach((panel) => stackObserver.observe(panel));
}

const motionPointer = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");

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

if (!reducedMotion.matches && "IntersectionObserver" in window) {
  const targets = document.querySelectorAll(".section-heading, .contact-intro, [data-scroll-panel]:not(.overview)");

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
