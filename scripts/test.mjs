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
  p.setDefaultTimeout(12000);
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
  await shot("gallery");

  for (const m of catalog) {
    await p.locator('a.card[href="#/' + m.id + '"]').click();
    const ready = "canvas[data-ready=yes]";
    await p.waitForSelector(ready);
    await shot(m.id + "-web");
    for (let l = 0; l < m.tris.length; l++) {
      await p.getByRole("button", { name: "L" + l, exact: true }).click();
      await p.waitForSelector(ready + '[data-lod="' + l + '"]');
    }
    await p.getByText("L0", { exact: true }).click();
    for (const clip of m.clips) {
      await p.getByLabel("Animation", { exact: true }).selectOption(clip);
      await p.waitForSelector(ready + '[data-clip="' + clip + '"]');
    }
    console.log(m.id, m.tris.length + " LODs", m.clips.length + " clips");
    if (m.clips.length) {
      await p.getByLabel("Animation", { exact: true }).selectOption(m.clips[0]);
      await p
        .getByLabel("Animation", { exact: true })
        .selectOption(m.clips.includes("Walk") ? "Walk" : m.clips[0]);
      await p.waitForTimeout(400);
      await shot("motion");
    }
    for (const opt of [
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
    ]) {
      await p.getByLabel("Surface").selectOption(opt);
    }
    await p.getByText("Open flat map").click();
    await p.waitForSelector("dialog[open] img");
    await p.keyboard.press("Escape");
    await p.getByLabel("Camera", { exact: true }).selectOption("Orthographic");
    await p.getByRole("button", { name: "Front", exact: true }).click();
    await p.getByText("Compare LODs").click();
    await p.waitForSelector("section:nth-child(2) canvas[data-ready]");
    await p.waitForSelector("section:first-child canvas[data-ready]");
    await shot("compare-" + m.id);
    await p.locator("nav a").first().click();
  }
  await p.getByText("Statistics", { exact: true }).click();
  await p.waitForSelector(".stats");
  await p.locator("nav a").first().click();
  await p.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  await p.locator(".card").last().click();
  await p.waitForSelector("canvas[data-ready]");
  await shot("phone");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  assert.deepEqual(errors, []);
  console.log("Passed", address);
} finally {
  await browser?.close();
  await server?.close();
}
