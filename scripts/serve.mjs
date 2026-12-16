import { createServer } from "node:http";
import { watch, createReadStream, statSync } from "node:fs";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { localFile } from "./storyboard.mjs";
import { review } from "./review.mjs";

const { positionals: [project], values } = parseArgs({
  allowPositionals: true, options: { port: { type: "string", default: "0" }, watch: { type: "boolean" } }
});
if (!project) throw Error("serve.mjs project [--port 0] [--watch]");
const root = resolve(project);
const repo = fileURLToPath(new URL("../", import.meta.url));
const types = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".gif": "image/gif",
  ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime"
};
let version = Date.now(), timer;
if (values.watch) watch(root, { recursive: true }, () => {
  clearTimeout(timer);
  timer = setTimeout(() => version++, 150);
});

const server = createServer((req, res) => {
  try {
    if (req.method !== "GET" || req.headers.host !== "127.0.0.1:" + server.address().port) throw Error();
    const path = decodeURIComponent(req.url.split("?")[0]);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (path === "/") return res.end(review(root, true, values.watch ? version : null));
    if (path === "/version" && values.watch) return res.end(String(version));
    if (path === "/favicon.ico") return res.writeHead(204).end();
    if (!path.startsWith("/")) throw Error();
    const name = path === "/stage" ? "index.html" : path.slice(1);
    let file = localFile(root, name);
    if (path === "/brand/InstrumentSerif-Regular.ttf") file = localFile(repo, "assets/" + name);
    if (!file && /^engine\/[a-z-]+\.js$/.test(name)) file = localFile(repo, name);
    if (path === "/stage" && !file) {
      if (!localFile(root, "film.js")) return res.end('<meta charset="utf-8">待编码');
      const scripts = ["motion", "continuity", "kinetic-type", "sfx-events", "trace", "studio", "timeline", "camera", "cursors", "stage", "fit", "orbit", "device", "deck", "stepped", "ornaments"];
      const engine = scripts.map(key => '<script src="/engine/' + key + '.js"></script>').join("");
      return res.end('<meta charset="utf-8"><canvas></canvas>' + engine + '<script src="/film.js"></script>');
    }
    if (!file) throw Error();
    const size = statSync(file).size;
    res.setHeader("Content-Type", types[extname(file).toLowerCase()] || "application/octet-stream");
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(range?.[1] || 0), end = Math.min(Number(range?.[2] || size - 1), size - 1);
    if (range) {
      if (start > end) return res.writeHead(416).end();
      res.statusCode = 206;
      res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
    }
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Length", end - start + 1);
    if (!size) return res.end();
    createReadStream(file, { start, end }).on("error", () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(values.port), "127.0.0.1", () => console.log("http://127.0.0.1:" + server.address().port));
