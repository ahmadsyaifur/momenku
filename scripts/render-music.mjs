// Renders the built-in music to public/musik/*.mp3.
// Needs: npm i --no-save playwright-core, a Chrome binary (CHROME_PATH), and ffmpeg.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { chromium } from "playwright-core";

const source = readFileSync(new URL("./compose-music.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS } }).outputText;
const out = new URL("../public/musik/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/local/bin/google-chrome" });
const page = await browser.newPage();
await page.addScriptTag({ content: `window.exports = {}; (function(exports){${js}})(window.exports);` });
const only = process.argv.slice(2);
for (const id of (await page.evaluate(() => window.exports.SONG_IDS)).filter((id) => !only.length || only.includes(id))) {
  const pcm = await page.evaluate(async (id) => {
    const buf = await window.exports.compose(id);
    const l = buf.getChannelData(0), r = buf.getChannelData(1);
    const data = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      data[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767;
      data[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
    }
    const bytes = new Uint8Array(data.buffer);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, id);
  const raw = join(tmpdir(), `${id}.raw`);
  writeFileSync(raw, Buffer.from(pcm, "base64"));
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "s16le", "-ar", "44100", "-ac", "2", "-i", raw, "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "44100", "-b:a", "160k", join(out, `${id}.mp3`)]);
  rmSync(raw);
  console.log(`rendered ${id}`);
}
await browser.close();
