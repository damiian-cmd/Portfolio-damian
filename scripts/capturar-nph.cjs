const { chromium } = require("playwright");
const { writeFile } = require("node:fs/promises");
const path = require("node:path");

const website = "https://www.nphfotografia.com.ar/";
const output = path.join(__dirname, "..", "nph-fotografia.jpg");

async function captureNph() {
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      locale: "es-AR",
      reducedMotion: "reduce",
    });
    const response = await page.goto(website, { waitUntil: "domcontentloaded", timeout: 45000 });
    const hostname = new URL(page.url()).hostname;
    const title = (await page.title()).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    if (!response?.ok() || !["www.nphfotografia.com.ar", "nphfotografia.com.ar"].includes(hostname) || !title.includes("nph fotografia")) {
      throw new Error("La página cargada no corresponde a NPH Fotografía.");
    }

    await page.waitForLoadState("load", { timeout: 20000 }).catch(() => {});
    await page.locator("h1").first().waitFor({ state: "visible" });
    const necessaryCookies = page.getByRole("button", { name: "Solo lo necesario", exact: true });
    if (await necessaryCookies.isVisible()) {
      await necessaryCookies.click();
      await necessaryCookies.waitFor({ state: "hidden" });
    }
    await page.evaluate(() => document.fonts.ready);

    const screenshot = await page.screenshot({ type: "jpeg", quality: 83, animations: "disabled" });
    if (screenshot.length < 5000) throw new Error("La captura de NPH está incompleta.");
    await writeFile(output, screenshot);
    console.log("Captura actualizada:", output);
  } finally {
    await browser.close();
  }
}

captureNph().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
