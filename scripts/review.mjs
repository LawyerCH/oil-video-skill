import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { execFileSync } from "node:child_process";
import { localFile, readStoryboard } from "./storyboard.mjs";

const logo = readFileSync(new URL("../assets/brand/logo.png", import.meta.url), "base64");
const template = readFileSync(new URL("../templates/review.html", import.meta.url), "utf8");

function thumbnail(file) {
  // Decode only an image stream. Re-encoding also drops EXIF and private metadata.
  const png = /\.png$/i.test(file);
  const codec = png ? ["-c:v", "png"] : ["-c:v", "mjpeg", "-q:v", "3"];
  const bytes = execFileSync("ffmpeg", [
    "-v", "error", "-f", "image2pipe", "-i", "pipe:0", "-frames:v", "1",
    "-vf", "scale='min(1200,iw)':'min(1200,ih)':force_original_aspect_ratio=decrease",
    "-map_metadata", "-1", ...codec, "-f", "image2pipe", "-"
  ], { input: readFileSync(file), maxBuffer: 8 << 20, stdio: ["pipe", "pipe", "ignore"] });
  if (!bytes.length) throw Error("empty image");
  return (png ? "data:image/png;base64," : "data:image/jpeg;base64,") + bytes.toString("base64");
}

export function review(root, online = false, version = null) {
  const data = readStoryboard(root);
  data.online = online;
  data.version = version;
  data.film = !!localFile(root, "film.js");
  data.assets = data.assets.map(({ src, resolvedPath, ...item }) => {
    const ext = extname(src).toLowerCase();
    const video = /\.(mp4|webm|mov)$/.test(ext);
    let media = "";
    if (resolvedPath && (video || /\.(png|jpe?g|webp|gif|avif|svg)$/.test(ext))) {
      if (online) media = "/" + src.split("/").map(encodeURIComponent).join("/");
      else if (!video) {
        try {
          media = thumbnail(resolvedPath);
        } catch {
          item.status = "无法预览";
        }
      } else item.status = "视频 · 在线查看";
    }
    return { ...item, video, media };
  });
  const font = online ? '@font-face{font-family:"Instrument Serif";src:url("/brand/InstrumentSerif-Regular.ttf");font-display:swap}' : "";
  const json = JSON.stringify(data, (key, value) => {
    if (key === "media" || typeof value !== "string") return value;
    return value.replaceAll(resolve(root) + "/", "")
      .replace(/(?:file:\/\/)?\/(?:Users|home|private|Volumes|tmp|var)\/[^\s)）。，]+/g, "本地文件");
  }).replaceAll("<", "\\u003c");
  return template.replace("/*FONT*/", font).replace("LOGO_DATA", logo).replace("REVIEW_DATA", () => json);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { positionals: [root], values: { out } } = parseArgs({
    allowPositionals: true, options: { out: { type: "string" } }
  });
  if (!root || !out) throw Error("review.mjs project --out review.html");
  for (const { line, message } of readStoryboard(root).warnings) console.warn(line, message);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, review(root));
}
