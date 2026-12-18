const { chromium } = require("playwright");
const { writeFile } = require("node:fs/promises");
const path = require("node:path");

const website = "https://italica3d.com.ar/";
const output = path.join(__dirname, "..", "italica3d-actual.jpg");

async function captureWebsite() {
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      locale: "es-AR",
    });
    const response = await page.goto(website, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });
    if (!response?.ok()) {
      throw new Error("La web de Itálica no respondió correctamente.");
    }

    await page.waitForLoadState("load", { timeout: 20000 }).catch(() => {});
    const title = (await page.title()).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    if (!title.includes("italica 3d") || new URL(page.url()).hostname !== "italica3d.com.ar") {
      throw new Error("La página cargada no corresponde a la web de Itálica.");
    }

    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll("video")].map(async (video) => {
        video.pause();
        if (!Number.isFinite(video.duration) || video.duration <= 0) return;
        const instant = Math.min(1, video.duration / 2);
        if (Math.abs(video.currentTime - instant) < 0.05) return;
        await new Promise((resolve) => {
          const timeout = setTimeout(resolve, 1500);
          video.addEventListener("seeked", () => {
            clearTimeout(timeout);
            resolve();
          }, { once: true });
          video.currentTime = instant;
        });
      }));
    });

    const screenshot = await page.screenshot({
      type: "jpeg",
      quality: 85,
      animations: "disabled",
    });
    if (screenshot.length < 5000) {
      throw new Error("La captura está incompleta.");
    }
    await writeFile(output, screenshot);
    console.log("Captura actualizada:", output);
  } finally {
    await browser.close();
  }
}

captureWebsite().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
