import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

export async function launch(errors) {
  const rawTimeout = process.env.OIL_VIDEO_CDP_TIMEOUT_MS;
  const cdpTimeout = rawTimeout == null || rawTimeout === "" ? 30000 : Number(rawTimeout);
  if (!Number.isFinite(cdpTimeout) || cdpTimeout <= 0)
    throw Error("invalid OIL_VIDEO_CDP_TIMEOUT_MS: " + rawTimeout);
  const dir = await mkdtemp(join(tmpdir(), "oil-video-cdp-"));
  const exe =
    process.env.CHROME_PATH ||
    (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome");
  const child = spawn(
    exe,
    [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--remote-debugging-port=0",
      "--user-data-dir=" + dir,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  let socket,
    stopped = false,
    id = 0;
  const pending = new Map();
  const exited = new Promise((resolve) => {
    const end = () => {
      stopped = true;
      resolve();
    };
    child.once("error", end);
    child.once("exit", end);
  });
  async function close() {
    process.off("SIGINT", abort);
    process.off("SIGTERM", abort);
    if (socket?.readyState === 1)
      socket.send(JSON.stringify({ method: "Browser.close", id: ++id }));
    else if (!stopped) child.kill();
    await Promise.race([exited, wait(3000, null, { ref: false })]);
    if (!stopped) {
      child.kill("SIGKILL");
      await exited;
    }
    await rm(dir, { force: true, recursive: true, maxRetries: 6 });
  }
  const abort = () => close().finally(() => process.exit(130));
  process.once("SIGINT", abort);
  process.once("SIGTERM", abort);
  function call(method, params = {}) {
    return new Promise((resolve, reject) => {
      const key = ++id,
        timer = setTimeout(() => {
          pending.delete(key);
          reject(Error("CDP timeout " + method));
        }, cdpTimeout);
      pending.set(key, (msg) => {
        clearTimeout(timer);
        msg.error ? reject(Error(msg.error.message)) : resolve(msg.result);
      });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  }
  try {
    let url;
    for (let i = 0; i < 200 && !url && !stopped; i++) {
      await wait(60);
      try {
        const port = (
          await readFile(join(dir, "DevToolsActivePort"), "utf8")
        ).split("\n")[0];
        const list = await (
          await fetch("http://127.0.0.1:" + port + "/json/list")
        ).json();
        url = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
      } catch {}
    }
    if (!url) throw Error("Chrome unavailable. Set CHROME_PATH.");
    socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });
    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data),
        p = msg.params;
      if (msg.id) {
        pending.get(msg.id)?.(msg);
        pending.delete(msg.id);
      }
      if (msg.method === "Runtime.exceptionThrown")
        errors.push(
          p.exceptionDetails.exception?.description || p.exceptionDetails.text,
        );
      if (
        msg.method === "Runtime.consoleAPICalled" &&
        ["error", "assert"].includes(p.type)
      )
        errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
      if (msg.method === "Log.entryAdded" && p.entry.level === "error")
        errors.push(p.entry.text);
    };
    await call("Runtime.enable");
    await call("Log.enable");
    await call("Page.enable");
    async function evaluate(expression) {
      const r = await call("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (r.exceptionDetails)
        throw Error(
          r.exceptionDetails.exception?.description || r.exceptionDetails.text,
        );
      return r.result.value;
    }
    return { call, evaluate, close };
  } catch (e) {
    await close();
    throw e;
  }
}
