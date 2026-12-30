const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");

(async () => {
  const server = spawn("python3", ["-m", "http.server", "4173", "--bind", "127.0.0.1"], {
    stdio: "ignore"
  });
  let browser;
  const errors = [];
  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try { const r = await fetch("http://127.0.0.1:4173/"); if (r.ok) { ready = true; break; } }
      catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.equal(ready, true, "Local test server did not start");

    browser = await chromium.launch({
      headless: true,
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"]
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("http://127.0.0.1:4173/", { waitUntil: "domcontentloaded" });

    await page.waitForFunction(() => {
      const canvas = document.querySelector("#world-canvas");
      return !!canvas && !document.querySelector("#loading");
    }, null, { timeout: 30000 });

    const webgl = await page.locator("#world-canvas").evaluate(canvas => {
      const context = canvas.getContext("webgl2") || canvas.getContext("webgl");
      return { available: !!context, width: canvas.width, height: canvas.height };
    });
    assert.equal(webgl.available, true, "WebGL context was not created");
    assert.ok(webgl.width > 0 && webgl.height > 0, "3D canvas has no drawing size");

    assert.equal(await page.locator("#pop").innerText(), "6", "Initial population should be six");
    assert.equal(await page.locator("#gold").innerText(), "120", "Initial treasury should be 120");
    await page.getByRole("button", { name: /Crear vida/ }).click();
    assert.equal(await page.locator("#pop").innerText(), "7", "Creating life should increase population");
    assert.equal(await page.locator("#gold").innerText(), "108", "Creating life should spend 12 coins");
    assert.equal(await page.locator("#food").innerText(), "72", "Creating life should spend 8 food");

    await page.getByRole("button", { name: /Diplomacia/ }).click();
    assert.equal(await page.locator("#modal").getAttribute("class"), "modal", "Opening Diplomacy tab must not automatically open a peace dialog");
    assert.deepEqual(errors, [], "Browser reported uncaught JavaScript errors");

    console.log("PASS: Three.js canvas and WebGL context initialized");
    console.log("PASS: Initial state and create-life consequences");
    console.log("PASS: Diplomacy tab opens without forcing a modal");
    console.log("PASS: No uncaught page errors");
  } catch (error) {
    if (browser) {
      try {
        const pages = browser.contexts().flatMap(context => context.pages());
        if (pages[0]) await pages[0].screenshot({ path: "reino-smoke-failure.png", fullPage: true });
      } catch {}
    }
    console.error(error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})();
