import { chromium } from "playwright-core";

const url = process.env.PREVIEW_URL || "http://127.0.0.1:5173/";

const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);

let executablePath = null;
for (const candidate of candidates) {
  try {
    const fs = await import("node:fs");
    if (fs.existsSync(candidate)) {
      executablePath = candidate;
      break;
    }
  } catch {
    // Ignore and try the next candidate.
  }
}

if (!executablePath) {
  throw new Error("No local Chromium/Edge executable found. Set CHROME_PATH to run preview checks.");
}

const browser = await chromium.launch({ executablePath });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, deviceScaleFactor: 1 });

page.on("console", (message) => {
  if (message.type() === "error") console.error(message.text());
});

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__previewReady === true, null, { timeout: 30000 });

const stats = await page.evaluate(() => window.__previewStats);
const pixelSample = await page.evaluate(() => {
  const canvas = document.querySelector("#viewer");
  const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const points = [
    [Math.floor(width * 0.5), Math.floor(height * 0.5)],
    [Math.floor(width * 0.45), Math.floor(height * 0.35)],
    [Math.floor(width * 0.55), Math.floor(height * 0.65)],
  ];
  const out = [];
  for (const [x, y] of points) {
    const pixel = new Uint8Array(4);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    out.push([...pixel]);
  }
  return out;
});

await page.screenshot({ path: "preview-check.png", fullPage: true });
await browser.close();

const nonBlank = pixelSample.some(([r, g, b, a]) => a > 0 && r + g + b > 20);
if (!nonBlank) {
  throw new Error(`Canvas pixel sample looked blank: ${JSON.stringify(pixelSample)}`);
}

console.log(JSON.stringify({ ok: true, stats, pixelSample, screenshot: "preview-check.png" }, null, 2));
