import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { preview } from "vite";
import { chromium } from "playwright";
const catalog = JSON.parse(readFileSync("src/catalog.json"));
const server = process.env.SITE
  ? null
  : await preview({
      base: "/model-lab/",
      preview: { port: 0, host: "127.0.0.1" },
    });
let browser;
try {
  const address = process.env.SITE ?? server.resolvedUrls.local[0];
  browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN,
    args: ["--enable-unsafe-swiftshader"],
  });
  const p = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push(msg.text().slice(0, 190));
      console.log(errors.at(-1));
    }
  });
  p.setDefaultTimeout(process.env.SITE ? 60000 : 12000);
  const shot = async (name) => {
    if (process.env.SHOTS)
      await p.screenshot({
        path: process.env.SHOTS + "/" + name + ".jpg",
        quality: 78,
        fullPage: true,
      });
  };
  await p.goto(address);
  await p.waitForSelector(".card");
  assert.equal(await p.locator(".card").count(), catalog.length);
  const waitForArt = async () => {
    const images = p.locator(".card .art img");
    assert.equal(await images.count(), await p.locator(".card").count());
    await images.evaluateAll((items) => Promise.all(items.map((img) => img.decode())));
  };
  await waitForArt();
  await shot("gallery");
  const studies = catalog.filter(m => m.format === "clay-study");
  await p.getByRole("button", {name:"Anatomy", exact:true}).click();
  await p.waitForFunction(n => document.querySelectorAll(".card").length === n, studies.length);
  await waitForArt();
  await shot("anatomy");
  await p.getByRole("button", {name:/All models/}).click();
  await p.waitForFunction(n => document.querySelectorAll(".card").length === n, catalog.length);

  for (const m of catalog) {
    await p.locator('a.card[href="#/' + m.id + '"]').click();
    const ready = "canvas[data-ready=yes]";
    await p.waitForSelector(ready);
    const specs = await p.locator(".specs").textContent();
    if (m.clips.length) {
      assert(!specs.includes("Static mesh"), m.id);
      assert(specs.endsWith(m.clips.length + (m.clips.length === 1 ? " clip" : " clips")), m.id);
    }
    const fit = await p.locator(ready).evaluate(async (canvas) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const copy = document.createElement("canvas");
      const w = copy.width = canvas.width, h = copy.height = canvas.height;
      const ctx = copy.getContext("2d");
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let i = 3; i < data.length; i += 4) {
        // Ignore contact shadows and antialias fringes.
        if (data[i] < 96) continue;
        const x = (i >> 2) % w, y = Math.floor((i >> 2) / w);
        x0 = Math.min(x0, x); x1 = Math.max(x1, x);
        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return x0 < x1 && y0 < y1 && x0 > 0 && y0 > 0 && x1 < w - 1 && y1 < h - 1;
    });
    assert(fit, m.id + " has an empty or clipped initial view");
    await shot(m.id + "-web");
    if (m.id === "voqa-17") {
      const fit = p.getByRole("button", { name: "Fit model" });
      const expectZoom = (percent) =>
        p.waitForFunction(
          (n) => document.querySelector(".zoom-percent")?.textContent === n + "%",
          percent,
        );
      await expectZoom(100);
      await p.getByRole("button", { name: "Zoom in" }).click();
      await expectZoom(125);
      await p.getByRole("button", { name: "Zoom out" }).click();
      await expectZoom(100);
      const canvas = p.locator(ready);
      const box = await canvas.boundingBox();
      const x = box.x + box.width * 0.57;
      const y = box.y + box.height * 0.6;
      await p.mouse.move(x, y);
      const before = await p.evaluate(() => scrollY);
      await p.mouse.wheel(0, -300);
      await p.waitForFunction(
        () => parseInt(document.querySelector(".zoom-percent").textContent) > 110,
      );
      assert.equal(await p.evaluate(() => scrollY), before);
      await shot("wheel-zoom");
      await fit.click();
      await expectZoom(100);
      await canvas.dispatchEvent("wheel", {
        ctrlKey: true, deltaY: -26, clientX: x, clientY: y, cancelable: true,
      });
      await p.waitForFunction(
        () => parseInt(document.querySelector(".zoom-percent").textContent) > 110,
      );
      await fit.click();
      await expectZoom(100);
    }
    const study = m.format === "clay-study";
    if (study) {
      assert.equal(await p.locator(".levels, a[href$='.zip']").count(), 0);
      assert.equal(await p.locator("a[download][href$='.glb']").count(), 1);
      assert.equal(await p.getByLabel("Surface", {exact:true}).locator("option").count(),5);
    }
    for (let l = 0; !study && l < m.tris.length; l++) {
      await p.getByRole("button", { name: "L" + l, exact: true }).click();
      await p.waitForSelector(ready + '[data-lod="' + l + '"]');
    }
    if (!study) await p.getByText("L0", { exact: true }).click();
    const selectClip = async clip => study
      ? p.getByRole("group",{name:"Form",exact:true}).getByRole("button",{name:clip,exact:true}).click()
      : p.getByLabel("Animation",{exact:true}).selectOption(clip);
    const renders = new Set();
    for (const clip of m.clips) {
      await selectClip(clip);
      await p.waitForSelector(ready + '[data-clip="' + clip + '"]');
      if (study) {
        renders.add(await p.locator(ready).evaluate((canvas) => {
          const copy = document.createElement("canvas");
          copy.width = 256;
          copy.height = 160;
          copy.getContext("2d").drawImage(canvas, 0, 0, 256, 160);
          return copy.toDataURL();
        }));
      }
    }
    if (study) assert.equal(renders.size, m.clips.length, "Repeated form on " + m.id);
    console.log(m.id, m.tris.length + " LODs", m.clips.length + " clips");
    if (m.clips.length) {
      await selectClip(m.clips[0]);
      await selectClip(m.clips.includes("Walk") ? "Walk" : m.clips[0]);
      if (study) {
        await p.getByTitle("Play",{exact:true}).click();
        await p.waitForFunction(() => +document.querySelector(".player input").value > .04);
        await p.getByTitle("Pause",{exact:true}).click();
      }
      await p.waitForTimeout(400);
      await shot("motion");
      if (m.id === "voqa-krv-4827") {
        const timeline = p.getByLabel("Timeline", { exact: true });
        const pause = p.getByRole("button", { name: "Pause", exact: true });
        if (await pause.isVisible()) await pause.click();
        for (const t of [0.01, 0.31, 0.66, 0.96]) {
          const box = await timeline.boundingBox();
          await timeline.click({ position: { x: 8 + (box.width - 16) * t, y: box.height / 2 } });
          await timeline.evaluate(() => new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ));
          await p.waitForFunction(
            (t) => Math.abs(+document.querySelector('[aria-label="Timeline"]').value - t) < .02,
            t,
          );
          const fits = await p.locator(ready).evaluate((canvas) => {
            const copy = document.createElement("canvas");
            const w = copy.width = canvas.width, h = copy.height = canvas.height;
            const ctx = copy.getContext("2d");
            ctx.drawImage(canvas, 0, 0);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            let area = 0;
            for (let i = 3; i < pixels.length; i += 4) {
              if (!pixels[i]) continue;
              const x = (i >> 2) % w, y = Math.floor((i >> 2) / w);
              if (!x || !y || x === w - 1 || y === h - 1) return false;
              area++;
            }
            return area > 0.003 * w * h;
          });
          assert(fits, "Placement left the viewport at " + t);
          await shot("placement-" + t);
        }
        const play = p.getByRole("button", { name: "Play", exact: true });
        await play.click();
        await play.waitFor({ state: "visible" });
        await p.waitForTimeout(250);
        assert(+(await timeline.inputValue()) > 0.999, "Hold final pose");
        await play.click();
        await p.waitForFunction(() => +document.querySelector('.player input').value < .2);
        await p.getByRole("button", { name: "Pause", exact: true }).click();
      }
      if (m.id === "voqa-17") {
        const timeline = p.getByLabel("Timeline", { exact: true });
        for (const frame of [56, 226, 258]) {
          await timeline.fill(String(+(frame / 340).toFixed(4)));
          const inFrame = await p.locator(ready).evaluate(async (canvas) => {
            await new Promise((done) =>
              requestAnimationFrame(() => requestAnimationFrame(done)),
            );
            const copy = document.createElement("canvas");
            const w = (copy.width = canvas.width);
            const h = (copy.height = canvas.height);
            const ctx = copy.getContext("2d");
            ctx.drawImage(canvas, 0, 0);
            const pixels = ctx.getImageData(0, 0, w, h).data;
            let area = 0;
            for (let i = 3; i < pixels.length; i += 4) {
              if (pixels[i] === 0) continue;
              const x = (i >> 2) % w;
              const y = Math.floor((i >> 2) / w);
              if (!x || !y || x === w - 1 || y === h - 1) return false;
              area++;
            }
            return area > w * h * 0.05;
          });
          assert(inFrame, `Kettle out of frame at sample ${frame}`);
        }
      }
    }
    for (const opt of (study ? ["Clay","Wireframe","MatCap","Normals","Material"] : [
      "Clay",
      "Wireframe",
      "MatCap",
      "Normals",
      "Base color",
      "Normal map",
      "ORM",
      "Occlusion",
      "Roughness",
      "Metallic",
    ])) {
      await p.getByLabel("Surface").selectOption(opt);
    }
    if (!study) {
      await p.getByText("Open flat map").click();
      await p.waitForSelector("dialog[open] img");
      await p.keyboard.press("Escape");
    }
    await p.getByLabel("Camera", { exact: true }).selectOption("Orthographic");
    await p.getByRole("button", { name: "Front", exact: true }).click();
    if (m.id === "voqa-17") {
      await p.getByRole("button", { name: "Zoom in" }).click();
      await p.waitForSelector(".zoom-percent:text-is('125%')");
      await p.getByRole("button", { name: "Fit model" }).click();
    }
    await p.getByText(study ? "Compare forms" : "Compare LODs").click();
    await p.waitForSelector("section:nth-child(2) canvas[data-ready]");
    await p.waitForSelector("section:first-child canvas[data-ready]");
    await shot("compare-" + m.id);
    if (study) {
      const forms = p.getByRole("group",{name:"Form",exact:true});
      const current = forms.locator('[aria-pressed=true]');
      assert.equal(await current.first().textContent(),m.clips[0]);
      assert.equal(await current.last().textContent(),m.clips[1]);
      await forms.last().getByRole("button",{name:m.clips.at(-1),exact:true}).click();
      await p.waitForSelector("section:nth-child(2) canvas[data-clip='"+m.clips.at(-1)+"']");
      assert.equal(await current.first().textContent(),m.clips[0]);
      await p.getByLabel("Timeline", { exact: true }).first().fill("0.5");
      await p.waitForFunction(() =>
        [...document.querySelectorAll(".player input")].every(x => Math.abs(+x.value - .5) < .001)
      );
      await shot(m.id + "-pull");
      await p.getByTitle("Play",{exact:true}).first().click();
      await p.waitForFunction(() => [...document.querySelectorAll(".player input")].every(x=>Math.abs(+x.value-.5)>.03));
    }
    if (m.id === "voqa-17") {
      await p.getByRole("button", { name: "Zoom in" }).first().click();
      await p.waitForFunction(() =>
        [...document.querySelectorAll(".zoom-percent")].every(
          (x) => x.textContent === "125%",
        ),
      );
    }
    await p.locator("nav a").first().click();
  }
  await p.getByText("Statistics", { exact: true }).click();
  await p.waitForSelector(".stats");
  await p.locator("nav a").first().click();
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  for (const m of studies) {
    await p.locator('a.card[href="#/' + m.id + '"]').click();
    await p.waitForSelector("canvas[data-ready=yes]");
    const form = p.getByRole("group", { name: "Form", exact: true });
    const last = m.clips.at(-1);
    await form.getByRole("button", { name: last, exact: true }).click();
    await p.waitForSelector('canvas[data-clip="' + last + '"]');
    assert.equal(await form.locator("[aria-pressed=true]").textContent(), last);
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Mobile form controls overflow on " + m.id,
    );
    await shot(m.id + "-phone");
    await p.locator("nav a").first().click();
  }
  await p.locator(".card").last().click();
  await p.waitForSelector("canvas[data-ready]");
  await shot("phone");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.getByRole("button", { name: "Zoom in" }).click();
  await p.waitForSelector(".zoom-percent:text-is('125%')");
  await p.getByRole("button", { name: "Fit model" }).click();
  await p.waitForSelector(".zoom-percent:text-is('100%')");
  assert.deepEqual(errors, []);
  console.log("Passed", address);
} finally {
  await browser?.close();
  await server?.close();
}
