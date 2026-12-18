const menuButton = document.querySelector(".menu-button");
const navigation = document.querySelector("#navigation");
const serviceSelect = document.querySelector("#service-select");
const whatsappContact = document.querySelector("#whatsapp-contact");
const phone = "5491178190457";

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

function updateContactLink() {
  const service = serviceSelect.value;
  const message = service
    ? `Hola Damián, quiero consultar por: ${service}.`
    : "Hola Damián, quiero consultarte por una página web.";
  whatsappContact.href = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

serviceSelect.addEventListener("change", updateContactLink);

document.querySelectorAll("[data-service]").forEach((link) => {
  link.addEventListener("click", () => {
    serviceSelect.value = link.dataset.service;
    updateContactLink();
  });
});

document.querySelector("#year").textContent = new Date().getFullYear();

const italicaPreview = document.querySelector("#italica-preview");
const snapshotUrl = "https://raw.githubusercontent.com/damiian-cmd/Portfolio-damian/main/italica3d-actual.jpg";

function refreshItalicaPreview() {
  if (!italicaPreview || document.visibilityState === "hidden") return;

  const snapshot = new Image();
  snapshot.addEventListener("load", () => {
    italicaPreview.src = snapshot.src;
  }, { once: true });
  const cacheVersion = Math.floor(Date.now() / (5 * 60 * 1000));
  snapshot.src = `${snapshotUrl}?v=${cacheVersion}`;
}

refreshItalicaPreview();
setInterval(refreshItalicaPreview, 5 * 60 * 1000);
document.addEventListener("visibilitychange", refreshItalicaPreview);
