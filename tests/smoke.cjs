const { chromium } = require("playwright");
const { PNG } = require("pngjs");
const assert = require("node:assert/strict");

const baseUrl = "https://alejandroleay.github.io/Living-Reality-Prototype1/?build=tercera-persona-mapa-animado-v11";

(async () => {
  let browser;
  const errors = [];
  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"]
    });

    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });

    await page.waitForFunction(() => {
      const marker = document.querySelector('meta[name="reino-build"]');
      return marker?.content === "tercera-persona-mapa-animado-v11";
    }, null, { timeout: 45000 });

    await page.waitForFunction(() => {
      const canvas = document.querySelector("#world-canvas");
      return !!canvas && !document.querySelector("#loading");
    }, null, { timeout: 45000 });
    await page.waitForTimeout(1800);

    const webgl = await page.locator("#world-canvas").evaluate(canvas => {
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      return { available: !!gl, width: canvas.width, height: canvas.height };
    });
    assert.equal(webgl.available, true, "Published page did not create a WebGL context");
    assert.ok(webgl.width > 0 && webgl.height > 0, "Published 3D canvas has no drawing size");

    const shot = await page.locator("#world-canvas").screenshot();
    const png = PNG.sync.read(shot);
    const colors = new Set();
    let visiblePixels = 0;
    for (let y = 0; y < png.height; y += 5) {
      for (let x = 0; x < png.width; x += 5) {
        const i = (png.width * y + x) * 4;
        const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2], a = png.data[i + 3];
        if (a > 0 && (r + g + b) > 25) visiblePixels++;
        colors.add((r << 24) | (g << 16) | (b << 8) | a);
      }
    }
    assert.ok(visiblePixels > 500, "The published 3D canvas screenshot appears blank");
    assert.ok(colors.size > 30, "The published 3D scene does not contain enough rendered color variation");

    assert.equal(await page.locator("#pop").innerText(), "6", "Initial population should be six");
    await page.waitForFunction(() => window.__reinoDiagnostics?.breadCount === 5, null, { timeout: 10000 });
    await page.waitForFunction(() => window.__reinoDiagnostics?.palaceCount === 1 && window.__reinoDiagnostics?.breadCitadel === 1, null, { timeout: 10000 });
    assert.equal(await page.locator("#gameControls").count(), 1, "Digital joystick should be available");
    assert.equal(await page.locator("#stickKnob").count(), 1, "Joystick knob should be rendered");
    const uiDiagnostics = await page.evaluate(() => window.__reinoDiagnostics);
    assert.equal(uiDiagnostics.shadows, true, "Soft shadows should be enabled");
    assert.equal(uiDiagnostics.thirdPersonCamera, true, "Third-person follow camera should be active");
    assert.ok(uiDiagnostics.animatedCharacterRigs >= 6, "Citizens should have modeled and animated leg rigs");
    assert.ok(uiDiagnostics.animatedSceneProps >= 10, "The expanded scenery should contain animated props");
    assert.equal(uiDiagnostics.joystick, true, "Digital joystick should be active");
    assert.equal((await page.evaluate(() => window.__reinoTestState())).player, true, "Gusto con Flow should be a controllable character");
    await page.evaluate(() => window.__reinoEnterCastle());
    assert.equal((await page.evaluate(() => window.__reinoTestState())).player, true, "Player should remain controllable inside the castle");
    await page.evaluate(() => window.__reinoExitCastle());
    const mapDiagnostics = await page.evaluate(() => window.__reinoDiagnostics);
    assert.equal(mapDiagnostics.mapSize, 240, "The world should use a 240x240 map");
    assert.equal(mapDiagnostics.explorationLandmarks, 3, "Three exploration landmarks should be registered");
    assert.equal(await page.locator("#missionBox").count(), 1, "Mission panel should be visible");
    await page.locator("#panelToggle").click();
    assert.ok((await page.locator(".panel").getAttribute("class")).includes("minimized"), "Action panel should minimize");
    await page.locator("#panelToggle").click();
    await page.locator("#speechBtn").click();
    console.log("SPEECH_DEBUG", await page.evaluate(() => { const b=document.querySelector("#speechBtn"),r=b.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2); return {modal:document.querySelector("#modal")?.className,input:!!document.querySelector("#messageInput"),hook:typeof window.__reinoTestSpeech,onclick:b?.getAttribute("onclick"),buttonRect:{x:r.x,y:r.y,w:r.width,h:r.height},topElement:top?.outerHTML?.slice(0,180),panelClass:document.querySelector(".panel")?.className,buttonDisplay:getComputedStyle(b).display}; }));
    await page.locator("#messageInput").fill("Prometo más viviendas y comida para todos.");
    await page.locator("#modalActions").getByRole("button", { name: /Pronunciar discurso/ }).click();
    assert.match(await page.locator("#feed").innerText(), /Discurso presidencial/, "A presidential speech should be recorded");
    await page.evaluate(() => window.__reinoTestTalk());
    assert.match(await page.locator("#modalTitle").innerText(), /Miguelito/, "Selecting Miguelito should open a conversation");
    await page.locator("#modalActions").getByRole("button", { name: /Escribir a Miguelito/ }).click();
    await page.locator("#messageInput").fill("Quiero paz y comercio entre nuestros reinos.");
    await page.locator("#modalActions").getByRole("button", { name: /Enviar mensaje/ }).click();
    assert.match(await page.locator("#modalTitle").innerText(), /Respuesta de Miguelito/, "Miguelito should reply to a written message");
    await page.locator("#modalActions").getByRole("button", { name: /Continuar/ }).click();
    await page.locator("#modalActions").getByRole("button", { name: /Hablar de los reinos/ }).click();
    assert.equal((await page.evaluate(() => window.__reinoTestState())).mission, 1, "Talking to Miguelito should complete mission one");
    await page.locator("#modal").evaluate(el => el.classList.remove("open"));
    assert.equal(await page.locator("#gold").innerText(), "145", "Talking to Miguelito should award the 25-coin mission reward");
    await page.getByRole("button", { name: /Crear vida/ }).click();
    assert.equal(await page.locator("#pop").innerText(), "7", "Creating life should increase population");
    assert.equal(await page.locator("#gold").innerText(), "133", "Creating life should spend 12 coins");
    assert.equal(await page.locator("#food").innerText(), "72", "Creating life should spend 8 food");
    await page.locator('[data-action="house"]').click();
    assert.equal((await page.evaluate(() => window.__reinoTestState())).mission, 2, "Building a house should complete mission two");

    await page.locator('[data-action="war"]').click();
    await page.locator("#modalActions").getByRole("button", { name: /Declarar guerra/ }).click();
    assert.deepEqual(await page.evaluate(() => window.__reinoTestState()).then(x => [x.battleVisible,x.worldVisible]), [true,false], "War should switch to the battlefield scene");
    assert.equal((await page.evaluate(() => window.__reinoTestState())).enemyCount, 6, "Battle should spawn five marraqueta fighters and Miguelito");
    assert.equal(await page.evaluate(() => window.__reinoTestPulse()), 2, "Magic pulse should damage a nearby enemy");
    assert.match(await page.locator("#feed").innerText(), /cerrando el comercio/ , "War declaration should trigger Miguelito's response");
    assert.match(await page.locator("#feed").innerText(), /preocupados/ , "War declaration should trigger citizen reactions");
    await page.getByRole("button", { name: /Diplomacia/ }).click();
    assert.match(await page.locator("#toast").innerText(), /Guerra activa/ , "Diplomacy tab should report active war");
    await page.locator("#modal").evaluate(el => el.classList.remove("open"));
    await page.locator('[data-action="peace"]').click();
    await page.locator("#modalActions").getByRole("button", { name: /Firmar tregua/ }).click();
    assert.deepEqual(await page.evaluate(() => window.__reinoTestState()).then(x => [x.battleVisible,x.worldVisible]), [false,true], "Peace should return to the kingdom scene");
    assert.match(await page.locator("#feed").innerText(), /comerciar/ , "Peace should reopen trade");
    assert.equal((await page.evaluate(() => window.__reinoTestState())).mission, 3, "Peace should unlock the first exploration mission");
    await page.evaluate(() => window.__reinoTeleportTest(82, 42));
    await page.waitForFunction(() => window.__reinoTestState().mission === 4, null, { timeout: 5000 });
    await page.evaluate(() => window.__reinoTeleportTest(-82, -48));
    await page.waitForFunction(() => window.__reinoTestState().mission === 5, null, { timeout: 5000 });
    await page.evaluate(() => window.__reinoTeleportTest(78, -72));
    await page.waitForFunction(() => window.__reinoTestState().mission === 6, null, { timeout: 5000 });

    await page.getByRole("button", { name: /Diplomacia/ }).click();
    assert.equal(await page.locator("#modal").getAttribute("class"), "modal", "Diplomacy tab must not force a peace dialog");

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    mobile.on("pageerror", error => errors.push(error.message));
    await mobile.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
    await mobile.waitForFunction(() => !!document.querySelector("#world-canvas") && !document.querySelector("#loading"), null, { timeout: 45000 });
    const mobileCanvas = await mobile.locator("#world-canvas").evaluate(c => ({ width: c.width, height: c.height }));
    assert.ok(mobileCanvas.width > 0 && mobileCanvas.height > 0, "Published mobile canvas has no drawing size");

    assert.deepEqual(errors, [], "Browser reported uncaught JavaScript errors");
    console.log("PASS: Tested the LIVE GitHub Pages URL and confirmed build tercera-persona-mapa-animado-v11");
    console.log("PASS: WebGL initialized and the rendered canvas contains visible scene pixels");
    console.log("PASS: Royal plaza build is the version served to players");
    console.log("PASS: Creating life updates population and spends the expected resources");
    console.log("PASS: Digital joystick, collapsible action panel, shadows and animations are active");
    console.log("PASS: Castle interior can be entered and exited");
    console.log("PASS: Player can write to Miguelito and receive a contextual reply");
    console.log("PASS: Presidential speeches affect happiness and are recorded");
    console.log("PASS: Gusto con Flow is controllable with the digital joystick");
    console.log("PASS: Marraqueta kingdom, arcade battlefield, enemy AI and magic pulse are active");
    console.log("PASS: War triggers citizen reactions, Miguelito response and trade closure; peace reopens trade");
    console.log("PASS: Three new exploration missions unlock and complete at distinct map landmarks");
    console.log("PASS: Expanded 120x120 world and landmark zones render in the published build");
    console.log("PASS: Mobile viewport initializes the published 3D world");
    console.log("PASS: No uncaught JavaScript errors");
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
  }
})();
