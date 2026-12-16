import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const aurora = resolve(repo, "skills/oil-video-aurora");
export const shared = ["motion", "continuity", "kinetic-type", "sfx-events"];
export const cyan = [...shared, "trace", "studio", "timeline", "camera", "cursors",
  "stage", "fit", "orbit", "device", "deck", "stepped", "ornaments"];
export const optics = ["curves", "timeline", "camera", "cursors", "space", "stage", "choreography"];

// Keep same-named stages isolated. Only expose scripts from the two lists.
const sources = new Map([
  ...cyan.map(key => ["engine/" + key + ".js", repo]),
  ...optics.map(key => ["aurora/" + key + ".js", aurora]),
]);
export function engineSource(name) {
  const root = sources.get(name);
  if (root) return { root, path: name.replace(/^aurora\//, "engine/") };
}
