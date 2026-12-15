import { parseArgs } from "node:util";
import { readFile, open, rename, unlink } from "node:fs/promises";
import { randomUUID, createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { index, objectPath, loadWav, verifyWav } from "./sfx-kit.mjs";
const { values: o } = parseArgs({
  options: Object.fromEntries(
    ["plan", "pack", "cache", "import"].map((k) => [k, { type: "string" }]),
  ),
});
if (!!o.plan === !!o.pack || (o.pack && o.pack !== "essentials25"))
  throw Error(
    "--plan file.json | --pack essentials25 [--cache dir] [--import cache]",
  );
if (
  index.commit !== "92780e7ab0cdfb557497a988089c47f46e8c7412" ||
  index.homepage !== "https://github.com/wyzowl/sfx-kit"
)
  throw Error("invalid source");
const plan = o.plan && JSON.parse(await readFile(o.plan));
const ids =
  plan &&
  new Set(
    (plan.sfxEvents ?? plan.events ?? plan)
      .filter((e) => e.source !== "synth")
      .map((e) => e.id),
  );
const queue = index.sounds.filter((s) => !ids || ids.has(s.id)),
  cache = o.cache ?? process.env.OIL_VIDEO_SFX_CACHE;
if (ids && ids.size !== queue.length) throw Error("unknown sound ID in plan");
async function prepare(s) {
  const file = objectPath(cache, s, true),
    temp = file + "." + randomUUID(),
    lock = file + ".lock";
  function present() {
    try {
      loadWav(cache, s);
      return true;
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      return false;
    }
  }
  let handle;
  for (let i = 0; !handle; i++) {
    if (present()) return "verified";
    try {
      handle = await open(lock, "wx");
    } catch (e) {
      if (e.code !== "EEXIST" || i >= 600) throw e;
      await wait(100);
    }
  }
  try {
    if (present()) return "verified";
    const out = await open(temp, "wx");
    try {
      let stream;
      if (o.import) stream = [await readFile(objectPath(o.import, s))];
      else {
        const res = await fetch(
          "https://raw.githubusercontent.com/wyzowl/sfx-kit/" +
            index.commit +
            "/" +
            s.file,
          { redirect: "error", signal: AbortSignal.timeout(30000) },
        );
        if (!res.ok) throw Error(s.id + " HTTP " + res.status);
        stream = res.body;
      }
      const hash = createHash("sha256");
      let size = 0;
      for await (const chunk of stream) {
        if ((size += chunk.length) > s.bytes) throw Error("oversize " + s.id);
        hash.update(chunk);
        await out.writeFile(chunk);
      }
      if (hash.digest("hex") !== s.sha256)
        throw Error("SHA-256 mismatch " + s.id);
    } finally {
      await out.close();
    }
    verifyWav(await readFile(temp), s);
    await rename(temp, file);
    return "prepared";
  } finally {
    await handle.close();
    await unlink(lock);
    await unlink(temp).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
  }
}
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      const s = queue.shift();
      console.log(await prepare(s), s.id, s.bytes, s.sha256);
    }
  }),
);
