import { lstatSync, readFileSync } from "node:fs";
import { resolve, basename } from "node:path";

// Inspect each component before descending, including paths used for inline media.
export function localFile(root, name) {
  try {
    let file = resolve(root), info;
    for (const part of name.split("/")) {
      if (!part || part.startsWith(".") || /[\\:\0]/.test(part)) return null;
      file = resolve(file, part);
      info = lstatSync(file);
      if (info.isSymbolicLink()) return null;
    }
    return info.isFile() ? file : null;
  } catch {
    return null;
  }
}

export function parseStoryboard(text, root = ".") {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const title = lines.find(s => /^\s*#(?!#)/.test(s))?.trim().slice(1).trim() || basename(resolve(root));
  const sectionStart = lines.findIndex(s => /^\s*##/.test(s));
  const intro = sectionStart < 0 ? lines : lines.slice(0, sectionStart);
  const spec = intro.find(s => !s.trim().startsWith("#") && /\d\s*(?:fps|[:：]\s*\d|[s秒](?:\s|[·|]|$))/i.test(s))?.trim() || "";
  const fps = Number(spec.match(/(\d+(?:\.\d+)?)\s*fps/i)?.[1]) || 60;
  const ratio = spec.match(/\d+\s*[:：]\s*\d+/)?.[0].replace(/\s/g, "").replace("：", ":") || "16:9";
  const duration = Number(spec.match(/([\d.]+)\s*(?:s|秒)/i)?.[1]);
  const assets = [], beats = [], warnings = [], style = [];
  const warn = (line, message) => warnings.push({ line, message });
  let section, beat;
  for (const [i, raw] of lines.entries()) {
    const line = i + 1, s = raw.trim();
    if (/^##(?!#)/.test(s) && !/^##\s*(?:镜头?|分镜)?\s*\d/.test(s)) {
      section = s.slice(2).trim();
      beat = null;
      continue;
    }
    if (/^###(?!#)|^##\s*(?:镜头?|分镜)?\s*\d/.test(s)) {
      beat = null;
      const match = s.match(/^#{2,3}\s*(?:镜头?|分镜)?\s*(\d+)[\s.|｜:：、—-]+([\d.]+)\s*[s秒]?\s*[-–—~～至]\s*([\d.]+)\s*[s秒]?\s*[|｜:：-]?\s*(.*)$/i);
      if (!match || !(+match[3] > +match[2])) {
        warn(line, "未读出有效镜号和时间段");
        continue;
      }
      const [, id, a, b, label] = match;
      const start = +a, end = +b;
      const startFrame = Math.round(start * fps), endFrame = Math.round(end * fps);
      const length = label.match(/[（(]\s*([\d.]+)\s*[s秒]\s*[）)]$/i);
      if (length && Math.abs(end - start - Number(length[1])) > 1e-7) warn(line, "括号时长与时间段不一致");
      if (beats.some(item => +item.id === +id)) warn(line, "重复镜号 " + id);
      const previous = beats.at(-1)?.endFrame ?? 0;
      if (startFrame !== previous) warn(line, startFrame > previous ? "时间有缺口" : "时间重叠");
      if (startFrame === endFrame) warn(line, "镜头不足一帧");
      beat = { id, line, title: length ? label.slice(0, length.index).trim() : label,
        start, end, startFrame, endFrame, lines: [] };
      beats.push(beat);
    } else if (beat) beat.lines.push(raw);
    else if (section?.includes("风格")) style.push(raw);
    else if (/素材|关键帧|参考/.test(section)) {
      const entry = s.match(/^[-*+|\s]*([AR]\d+)\s*[*:：、|｜·\s]*(.*)$/i);
      if (!entry) continue;
      const id = entry[1].toUpperCase();
      const [label, source = "", ...usage] = entry[2].split(/\s*(?:[|｜·]|[，,；;]\s*(?=来源|用途)|\s+(?=来源[:：]|用途[:：]))\s*/);
      const link = label.match(/\[(.*?)\]\((.*?)\)/);
      const name = link?.[1] || label.replace(/[（(]?待生成[）)]?/, "").trim() || id;
      const src = link?.[2].replace(/^\.\//, "") || "";
      const resolvedPath = localFile(root, src);
      const status = resolvedPath ? "就绪" : /待生成/.test(label) ? "待生成" : "缺失";
      if (status === "缺失") warn(line, id + " 尚未找到本地文件");
      assets.push({ id, name, src, source: source.replace(/^来源[:：]\s*/, ""),
        usage: usage.join(" · ").replace(/^用途[:：]\s*/, ""), status,
        kind: id.startsWith("R") ? "reference" : "asset", resolvedPath, exists: !!resolvedPath });
    }
  }
  for (const shot of beats) {
    const refs = new Set();
    shot.lines.forEach((row, i) => {
      for (const id of row.toUpperCase().match(/[AR]\d+/g) || []) {
        if (!refs.has(id) && !assets.some(item => item.id === id)) warn(shot.line + i + 1, id + " 未声明");
        refs.add(id);
      }
    });
    shot.refs = [...refs];
    shot.body = shot.lines.join("\n").trim();
    delete shot.lines;
  }
  const last = beats.at(-1);
  if (duration && last && Math.round(duration * fps) !== last.endFrame)
    warn(last.line, last.end < duration ? "片尾有时间缺口" : "末镜超过总时长");
  return { title, spec, fps, ratio, duration: duration || last?.end || 0,
    style: style.join("\n").trim(), assets, beats, warnings };
}

export function readStoryboard(root) {
  const file = localFile(root, "storyboard.md");
  return parseStoryboard(file ? readFileSync(file, "utf8") : "", root);
}
