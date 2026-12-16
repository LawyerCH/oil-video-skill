import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const aurora = resolve(repo, "skills/oil-video-aurora");
export const three = resolve(repo, "skills/oil-video-3d");
export const spatial = ["three.min", "studio3d"];
export const shared = ["motion", "continuity", "kinetic-type", "sfx-events"];
export const prism = resolve(repo, "skills/oil-video-prism");
export const canvas = [...shared, "trace", "studio", "timeline", "camera", "cursors",
  "stage"];
export const cyan = [...canvas, "fit", "orbit", "device", "deck", "stepped", "ornaments"];
export const optics = ["curves", "timeline", "camera", "cursors", "space", "stage", "choreography"];

// Keep same-named stages isolated. Only expose scripts from the allowlists.
const sources = new Map([
  ...cyan.map(key => ["engine/" + key + ".js", repo]),
  ...spatial.map(key => ["3d/" + key + ".js", three]),
  ["prism/prism.js", prism],
  ...optics.map(key => ["aurora/" + key + ".js", aurora]),
]);
export function engineSource(name) {
  const root = sources.get(name);
  if (root) return { root, path: name.replace(/^(?:aurora|prism|3d)\//, "engine/") };
}
