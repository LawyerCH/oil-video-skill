// Zero-dependency Headless Chrome CDP launcher with forced --mute-audio
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

export async function launchMutedChrome(errors = [],{mediaChecks=false}={}) {
  const networkErrors=[];
  const cdpTimeout = Number(process.env.OIL_VIDEO_CDP_TIMEOUT_MS || 30000);
  const dir = await mkdtemp(join(tmpdir(), "oil-v2-cdp-"));
  const exe =
    process.env.CHROME_PATH ||
    (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome");

  const child = spawn(
    exe,
    [
      "--headless=new",
      "--use-mock-keychain","--password-store=basic","--disable-sync",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-extensions",
      "--hide-scrollbars",
      "--remote-debugging-port=0",
      "--user-data-dir=" + dir,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  let socket;
  let stopped = false;
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  function on(method, handler) {
    if (!listeners.has(method)) listeners.set(method, new Set());
    const hooks = listeners.get(method);
    hooks.add(handler);
    return () => hooks.delete(handler);
  }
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
    try {
      if (socket?.readyState === 1) {
        socket.send(JSON.stringify({ method: "Browser.close", id: ++id }));
      } else if (!stopped) {
        child.kill();
      }
    } catch {}
    await Promise.race([exited, wait(3000, null, { ref: false })]);
    if (!stopped) {
      try { child.kill("SIGKILL"); } catch {}
      await exited;
    }
    await rm(dir, { force: true, recursive: true, maxRetries: 6 }).catch(() => {});
  }

  const abort = () => close().finally(() => process.exit(130));
  process.once("SIGINT", abort);
  process.once("SIGTERM", abort);

  function call(method, params = {}) {
    return new Promise((resolve, reject) => {
      const key = ++id;
      const timer = setTimeout(() => {
        pending.delete(key);
        reject(new Error("CDP timeout: " + method));
      }, cdpTimeout);
      pending.set(key, (msg) => {
        clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  }

  try {
    let url;
    // A busy machine can need well over 10 s to start Chrome. A missing one exits at once.
    const deadline = Date.now() + cdpTimeout;
    while (!url && !stopped && Date.now() < deadline) {
      await wait(50);
      try {
        const port = (await readFile(join(dir, "DevToolsActivePort"), "utf8")).split("\n")[0].trim();
        const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
        url = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
      } catch {}
    }
    if (!url) throw new Error("Chrome unavailable. Set CHROME_PATH.");

    socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });

    socket.onmessage = ({ data }) => {
      const msg = JSON.parse(data);
      const p = msg.params;
      if (listeners.has(msg.method)) for (const handler of listeners.get(msg.method)) handler(p);
      if (msg.id) {
        pending.get(msg.id)?.(msg);
        pending.delete(msg.id);
      }
      if (msg.method === "Runtime.exceptionThrown") {
        errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      }
      if (msg.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(p.type)) {
        errors.push(p.args.map((a) => a.value ?? a.description).join(" "));
      }
      if (msg.method === "Log.entryAdded" && p.entry.level === "error") {
        if(mediaChecks&&p.entry.source==="network"&&p.entry.url)networkErrors.push(p.entry);
        else errors.push(p.entry.text);
      }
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
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      }
      return r.result?.value;
    }

    async function flushNetwork(){
      if(!networkErrors.length)return;
      const handled=await evaluate("[...(window.__oilMediaFailures||[])]");
      for(const entry of networkErrors.splice(0)){
        if(!handled.includes(entry.url))errors.push(entry.text);
      }
    }
    return { call, evaluate, close, flushNetwork, on };
  } catch (err) {
    await close();
    throw err;
  }
}
