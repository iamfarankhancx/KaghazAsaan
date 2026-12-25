// Renders docs/diagrams/*.svg to PNG (for the report and slides) using headless Edge/Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'docs', 'diagrams');
const executablePath = [process.env.BROWSER_PATH, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].filter(Boolean).find((p) => fs.existsSync(p));

const browser = await puppeteer.launch({ executablePath, headless: true });
const page = await browser.newPage();
for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.svg'))) {
  const svg = fs.readFileSync(path.join(DIR, f), 'utf8');
  const [, w, h] = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  await page.setViewport({ width: Number(w), height: Number(h), deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(path.join(DIR, f)).href);
  await page.screenshot({ path: path.join(DIR, f.replace('.svg', '.png')) });
  console.log('rendered', f);
}
await browser.close();
