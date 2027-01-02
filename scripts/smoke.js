// Opens the real page in a real browser, on a phone and a desktop screen, and uses it like a visitor would.
//   npx playwright install chromium   (once)
//   npm run smoke                     (add --shots to save pictures in shots/)

import assert from "node:assert/strict";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2" };
const SHOTS = process.argv.includes("--shots");
if (SHOTS) mkdirSync("shots", { recursive: true });

const server = createServer((request, response) => {
  const path = normalize(new URL(request.url ?? "/", "http://localhost").pathname);
  const file = join(process.cwd(), path === "/" ? "index.html" : path);
  if (!existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end();
  const type = TYPES[/** @type {keyof typeof TYPES} */ (extname(file))] ?? "application/octet-stream";
  createReadStream(file).pipe(response.writeHead(200, { "content-type": type }));
}).listen(0);
await new Promise((ready) => server.once("listening", ready));
const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());

// CHROME can name an installed browser. The other flags let the globe draw without a graphics card.
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

for (const [name, width, height] of /** @type {const} */ ([["phone", 390, 760], ["small", 320, 600], ["desktop", 1280, 800]])) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(60_000);
  /** @type {string[]} */
  const problems = [];
  page.on("pageerror", (error) => problems.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text()); // includes anything the security policy blocked
  });
  page.on("request", (request) => {
    if (!request.url().startsWith(`http://localhost:${port}/`) && !request.url().startsWith("blob:")) problems.push(`Outside request: ${request.url()}`);
  });

  const text = (/** @type {string} */ selector) => page.locator(selector).innerText();
  const isPlaying = async () => (await page.getAttribute("#play", "aria-label")) === "Pause";
  const wait = (/** @type {() => Promise<boolean>} */ condition) =>
    assert.doesNotReject(async () => {
      const end = Date.now() + 60_000;
      while (!(await condition())) {
        if (Date.now() > end) throw new Error(`Waited too long for ${condition}`);
        await page.waitForTimeout(100);
      }
    });
  const shoot = async (/** @type {string} */ step) => { if (SHOTS) await page.screenshot({ path: `shots/${name}-${step}.png` }); };
  const fits = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "wider than the screen");
  /** Tap a bar of the timeline. */
  const tapYear = async (/** @type {number} */ year) => {
    const box = await page.locator("#track").boundingBox();
    assert.ok(box);
    await page.mouse.click(box.x + (box.width * (year - 2002 + 0.5)) / 24, box.y + 50);
  };
  /** Tap around the middle of the globe until a card opens. */
  const tapLight = async () => {
    for (let y = height * 0.3; y < height * 0.6; y += 8) {
      await page.mouse.click(width / 2, y);
      if (await page.isVisible("#card")) return;
    }
    assert.fail("no light found");
  };

  await page.goto(`http://localhost:${port}/`);

  // The story
  await page.waitForSelector("#story-text h2");
  await shoot("story");
  for (let step = 0; step < 4; step++) await page.click("#story-next");
  await page.fill("#story-text input", "20");
  await page.click("#story-next");
  assert.match(await text("#story-text"), /You said 20%\. Sadly, it is far less\./);
  await page.click("#story-next");
  await page.click("#story-next");
  assert.equal(await text("#story-next"), "See the fires");
  await page.click('#story-text [data-open="sources"]');
  assert.ok((await page.locator("#sources a").count()) > 30, "the sources have their links");
  await shoot("sources");
  await page.keyboard.press("Escape");
  assert.ok(await page.isVisible("#story"), "closing the sources returns to the story");
  await page.click("#story-next");
  await wait(async () => (await text("#status")) === "");
  await shoot("fires");
  await fits();

  // A full year, then playing
  await tapYear(2023);
  assert.match(await text("#area"), /^\d+\.\d million hectares$/);
  assert.match(await text("#when"), /^burned in 2023, about the size of/);
  await page.click("#play");
  assert.ok(await isPlaying());
  await page.click("#zoom-in");
  assert.equal(await isPlaying(), false, "zooming pauses the film");

  // A light and its card
  await tapYear(2024);
  await page.waitForTimeout(1500);
  await tapLight();
  await page.click("#card-more");
  assert.match(await text("#card-full"), /How sure are we\?/);
  await page.locator("#card-full .info").first().click();
  assert.match(await text("#sheet"), /What it means/);
  await page.click("#sheet [data-close]");
  await shoot("card");
  await page.click("#card-close");

  // A famous season
  await page.click(".for-fires .bottom [data-open]");
  await page.click("#seasons button:nth-child(2)");
  assert.equal(await text("#title"), "Fires in Canada");
  await page.click("#region-story");
  assert.match(await text("#sheet"), /Canada 2023/);
  await page.click("#sheet [data-close]");
  await tapYear(2023);
  assert.match(await text("#when"), /times its average year/);
  await shoot("region");
  await fits();
  await page.click("#region-close");
  assert.equal(await text("#title"), "Where are forests burning?");

  // The other map
  await page.click('button[data-map="replant"]');
  await wait(async () => (await text("#replant-area")) === "85 million hectares");
  await page.click(".for-replant [data-open]");
  await page.click("#fire-more");
  await page.click("#more-replant [data-close]");
  assert.notEqual(await text("#replant-area"), "85 million hectares");
  await page.click("#fire-reset");
  await page.waitForTimeout(1500);
  await tapLight();
  assert.match(await text("#card-note"), /not a real project/);
  await shoot("replant");
  await fits();

  // Questions, and the story again
  await page.click("header .round");
  await page.click("#questions summary >> nth=3");
  await shoot("questions");
  await page.click("#questions [data-close]");
  await page.click("#card-close"); // on a phone, an open card hides the buttons
  await page.click(".watch-story:visible");
  assert.ok(await page.isVisible("#story"));
  await page.keyboard.press("Escape");

  // A second visit skips the story
  await page.reload();
  await wait(async () => (await text("#status")) === "");
  assert.equal(await page.isVisible("#story"), false);

  assert.deepEqual(problems, []);
  console.log(`${name}: everything works`);
  await page.close();
}
await browser.close();
server.close();
