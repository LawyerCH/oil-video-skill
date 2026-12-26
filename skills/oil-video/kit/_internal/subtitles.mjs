#!/usr/bin/env node
// Oil Video — export standalone SRT subtitles from a project.
// Source of truth: subtitles.srt in the project root (if present), otherwise the
// live text and visibility of [data-oil-subtitle] sampled through renderAt(t).
// Usage: node kit/oil.mjs subtitles <PROJ> [--out out/final.srt] [--entry index.html] [--fps 60] [--ratio 16:9] [--width W --height H]
import { parseArgs } from "node:util";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { existsSync, statSync } from "node:fs";
import { launchMutedChrome } from "./chrome-muted.mjs";
import { configure, ready, cadence } from "./render-context.mjs";
import { serveAsset } from "./static.mjs";
import assets from "./local-assets.cjs";

const RATIOS = {
  "16:9": [1920, 1080],
  "9:16": [1080, 1920],
  "3:4": [1080, 1440],
  "4:3": [1440, 1080],
  "4:5": [1080, 1350],
  "1:1": [1080, 1080],
};
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
};

const { values: opts, positionals: [dir] } = parseArgs({
  allowPositionals: true,
  options: {
    help: { type: "boolean", short: "h" },
    out: { type: "string" },
    entry: { type: "string", default: "index.html" },
    fps: { type: "string", default: "60" },
    ratio: { type: "string", default: "16:9" },
    width: { type: "string" },
    height: { type: "string" },
  },
});

if (opts.help) {
  console.log(
    "Usage: node kit/oil.mjs subtitles <PROJ> [options]\n\n" +
    "Exports a standalone SRT from subtitles.srt in the project root, or from the\n" +
    "page's visible [data-oil-subtitle] element sampled through renderAt(t).\n\n" +
    "Options:\n" +
    "  --out <path>       SRT output path (default: <PROJ>/out/final.srt)\n" +
    "  --entry <file>     Entry HTML (default: index.html)\n" +
    "  --fps <n>          Project frame rate (default: 60)\n" +
    "  --ratio <r>        16:9 | 9:16 | 3:4 | 4:3 | 4:5 | 1:1 (default: 16:9)\n" +
    "  --width/--height   Custom even pixel dimensions\n" +
    "  -h, --help         Show this help",
  );
  process.exit(0);
}
if (!dir) {
  console.error("Usage: node kit/oil.mjs subtitles <PROJ> [--out out/final.srt]");
  process.exit(1);
}
if (!RATIOS[opts.ratio]) throw Error(`不支持的 --ratio ${opts.ratio}`);
const projDir = assets.local(resolve(dir), ".", "dir");
const outPath = resolve(opts.out || join(projDir, "out", "final.srt"));

function tidy(text) {
  return String(text ?? "")
    .replace(/\s*([，。！？；：、）》】”’])\s*/g, "$1")
    .replace(/\s*([（【《“‘])\s*/g, "$1")
    .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, "$1")
    .trim();
}
function parseTime(s) {
  const m = String(s).trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})$/);
  if (!m) throw Error(`无效的时间码：${s}`);
  const ms = Number(m[4].padEnd(3, "0"));
  return (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + ms;
}
function fmtTime(ms) {
  ms = Math.max(0, Math.round(ms));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(r).padStart(3, "0")}`;
}
function toSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${fmtTime(c.start)} --> ${fmtTime(c.end)}\n${c.text}\n`).join("\n");
}
function parseSrt(raw) {
  const text = String(raw).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const cues = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const at = lines.findIndex(l => l.includes("-->"));
    if (at < 0) continue;
    const [a, b] = lines[at].split("-->").map(x => x.trim().split(/\s+/)[0]);
    const start = parseTime(a), end = parseTime(b);
    const body = lines.slice(at + 1).join("\n").trim();
    if (!body) continue;
    if (!(end > start)) throw Error(`字幕时间轴无效：${a} --> ${b}`);
    cues.push({ start, end, text: body });
  }
  if (!cues.length) throw Error("subtitles.srt 里没有有效字幕条");
  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 1; i < cues.length; i++) {
    if (cues[i].start < cues[i - 1].end) cues[i - 1].end = Math.max(cues[i - 1].start + 1, cues[i].start);
  }
  return cues;
}

async function writeOut(cues, source, extra = {}) {
  const srt = toSrt(cues);
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, srt, "utf8");
  console.log(JSON.stringify({
    ok: true, found: true, source, count: cues.length, out: outPath,
    duration: extra.duration ?? null, firstAt: Number((cues[0].start / 1000).toFixed(3)),
    lastAt: Number((cues[cues.length - 1].end / 1000).toFixed(3)), ...extra,
  }));
}

try {
  // 1. An explicit subtitles.srt in the project root wins. It lets a project with
  // custom/animated captions hand over its authored cue list instead of guessing.
  const authored = join(projDir, "subtitles.srt");
  if (existsSync(authored) && statSync(authored).isFile()) {
    assets.local(projDir, "subtitles.srt");
    const cues = parseSrt(await readFile(authored, "utf8"));
    await writeOut(cues, "srt-file");
  } else {
    // 2. Sample the page's own subtitle element through renderAt(t). This keeps
    // the SRT identical to what the viewer actually sees, with no second copy.
    const [defW, defH] = RATIOS[opts.ratio];
    const W = Number(opts.width || defW), H = Number(opts.height || defH);
    const { fps: FPS, fpsNum, fpsDen } = cadence(opts.fps);
    const sampleFps = Math.min(FPS, 30);
    const server = createServer(async (req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
        if (pathname === "/favicon.ico") { res.writeHead(204); res.end(); return; }
        serveAsset(req, res, { root: projDir, entry: opts.entry, pathname, MIME });
      } catch {
        res.writeHead(404); res.end("not found");
      }
    });
    await new Promise(r => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    const issues = [];
    const browser = await launchMutedChrome(issues, { mediaChecks: false });
    try {
      await configure(browser, W, H, 1, FPS);
      await browser.call("Page.navigate", { url: `http://127.0.0.1:${port}/${opts.entry}` });
      for (let i = 0; i < 300; i++) {
        if (await browser.evaluate("document.readyState === 'complete'").catch(() => false)) break;
        await new Promise(r => setTimeout(r, 30));
      }
      await browser.evaluate(ready);
      const duration = Number(await browser.evaluate("Number(window.DURATION ?? 16)"));
      if (!Number.isFinite(duration) || duration <= 0) throw Error("Invalid project duration");
      const hasRenderAt = await browser.evaluate("typeof window.renderAt === 'function'");
      if (!hasRenderAt) throw Error("页面必须定义 window.renderAt(t)，才能采样字幕");

      const sampled = await browser.evaluate(`(() => {
        const STEP=${sampleFps}, FPS=${FPS}, duration=${duration}, total=Math.max(1,Math.round(duration*STEP)), totalFrames=Math.max(1,Math.round(duration*FPS));
        const els=[...document.querySelectorAll('[data-oil-subtitle],[data-subtitle],[data-layer="subtitle"]')];
        if(!els.length) return {found:false, samples:[], total};
        const norm=s=>String(s||'').replace(/\\u00a0/g,' ').replace(/\\s+/g,' ').trim();
        function read(el){
          let o=1;
          for(let n=el;n&&n.nodeType===1;n=n.parentElement){
            const cs=getComputedStyle(n);
            if(cs.display==='none'||cs.visibility==='hidden'||cs.visibility==='collapse') return {o:0,text:''};
            const v=Number.parseFloat(cs.opacity); if(Number.isFinite(v)) o*=v;
            if(o<=0.005) return {o:0,text:''};
          }
          const r=el.getBoundingClientRect();
          if(r.width<=0||r.height<=0) return {o:0,text:''};
          const text=norm(el.innerText ?? el.textContent);
          return {o,text};
        }
        const samples=[]; let firstError=null;
        for(let i=0;i<=total;i++){
          const t=Math.min(duration,i/STEP), gi=Math.min(totalFrames-1,Math.round(t*FPS));
          try{ window.renderAt(t,{globalFrame:gi,frameIndex:gi,totalFrames,fps:FPS,fpsNum:${fpsNum},fpsDen:${fpsDen},width:${W},height:${H},duration}); }
          catch(e){ firstError='renderAt t='+t+' '+String(e&&e.message||e); break; }
          let best=null;
          for(const el of els){
            const {o,text}=read(el);
            if(text && o>0.02 && (!best || o>best.o+1e-6)) best={o,text};
          }
          samples.push([i, best?best.text:'', best?best.o:0]);
        }
        return {found:true, samples, total, duration, firstError};
      })()`);

      if (!sampled.found) {
        console.log(JSON.stringify({ ok: true, found: false, source: "page", count: 0, duration, reason: "没有找到 [data-oil-subtitle] 字幕元素" }));
      } else {
        if (sampled.firstError) throw Error(sampled.firstError);
        const step = 1 / sampleFps;
        const runs = [];
        let cur = null;
        for (const [i, text] of sampled.samples) {
          const t = i / sampleFps;
          if (text) {
            if (cur && cur.text === text) cur.end = Math.min(duration, t + step);
            else {
              cur = { start: t, end: Math.min(duration, t + step), text };
              runs.push(cur);
            }
          } else cur = null;
        }
        // Join brief same-text blinks and drop sub-frame noise.
        const merged = [];
        for (const run of runs) {
          if (run.end - run.start < 0.04) continue;
          const prev = merged[merged.length - 1];
          if (prev && prev.text === run.text && run.start - prev.end <= 0.08) prev.end = Math.max(prev.end, run.end);
          else merged.push({ ...run });
        }
        for (let i = 1; i < merged.length; i++) {
          if (merged[i].start < merged[i - 1].end) merged[i - 1].end = merged[i].start;
        }
        const cues = merged
          .filter(r => r.end - r.start >= 0.04)
          .map(r => ({
            start: Math.max(0, Math.round(r.start * 1000)),
            end: Math.max(0, Math.round(r.end * 1000)),
            text: tidy(r.text),
          }))
          .filter(c => c.end > c.start);
        if (!cues.length) {
          console.log(JSON.stringify({ ok: true, found: false, source: "page", count: 0, duration, reason: "字幕元素始终为空或不可见" }));
        } else if (cues.length > 500) {
          throw Error(`字幕切换了 ${cues.length} 次，像是逐字/逐帧动画，无法可靠导出；请在工程根目录提供 subtitles.srt`);
        } else {
          await writeOut(cues, "page", { duration });
        }
      }
    } finally {
      await browser.close();
      server.close();
    }
  }
} catch (err) {
  console.log(JSON.stringify({ ok: false, stage: "subtitles", error: String(err.stderr || err.stdout || err.message || err).slice(0, 1200) }));
  process.exit(1);
}
