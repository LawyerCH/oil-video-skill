import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { get } from "node:http";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { launch } from "../scripts/chrome.mjs";

async function until(test) {
  for (let i = 0; i < 100; i++) {
    if (await test()) return;
    await wait(80);
  }
  assert.fail("review did not become ready");
}

test("isolated offline review, stage isolation, traversal protection and live refresh", async t => {
  const dir = mkdtempSync(join(tmpdir(), "oil-review-"));
  t.after(() => rmSync(dir, { recursive:true, force:true }));
  const project = join(dir, "project"), html = join(dir, "review.html");
  mkdirSync(join(project, "assets"), { recursive:true });
  copyFileSync("assets/brand/logo.png", join(project, "assets", "logo.png"));
  const source = `# 镜头测试
2s · 16:9 · 60 fps
## 素材与关键帧
- A01 [标志](assets/logo.png) | 用户提供 | 片头
- A02 背景（待生成） | AI 生成 | 底色
- R01 [参考](assets/logo.png) | 官网抓取 | 对比
## 分镜与动效
### 01 | 0–1s | 起
A01 与 A02 </script><script>window.injected=true</script>
### 02 | 1–2s | 合
保留 A01，源文件 /Users/private-user/secret.png`;
  const board = join(project, "storyboard.md");
  writeFileSync(board, source);
  execFileSync(process.execPath, ["scripts/review.mjs", project, "--out", html]);
  const page = readFileSync(html, "utf8");
  assert.ok(!page.includes(dir) && !page.includes("private-user") && !page.includes("</script><script>window.injected"));
  mkdirSync(join(dir, "isolated"));
  const isolated = join(dir, "isolated", "review.html");
  copyFileSync(html, isolated);
  const errors = [], browser = await launch(errors);
  t.after(browser.close);
  const evaluate = browser.evaluate;
  const navigate = async url => {
    await browser.call("Page.navigate", { url });
    await until(() => evaluate('document.readyState==="complete" && !!document.querySelector("#grid button") && location.href===' + JSON.stringify(url)));
  };
  await navigate(pathToFileURL(isolated).href);
  assert.ok(await evaluate('data.assets[0].media.startsWith("data:image/") && !window.injected && [...document.images].every(i=>i.naturalWidth>0) && performance.getEntriesByType("resource").every(e=>e.name.startsWith("data:"))'));
  assert.match(await evaluate('document.body.innerText'), /A01[^]*A02[^]*R01/);
  assert.match(await evaluate('tabs[1].click();document.body.innerText'), /01[^]*起[^]*02[^]*合/);
  assert.match(await evaluate('tabs[2].click();document.body.innerText'), /待编码/);
  const offline = await evaluate("[data.beats,data.assets.map(({media,...asset})=>asset),data.spec,data.style,data.warnings]");
  assert.deepEqual(errors, []);

  writeFileSync(join(project, ".private"), "secret");
  symlinkSync(dir, join(project, "outside"));
  symlinkSync(html, join(project, "link.html"));
  writeFileSync(join(project, "index.html"), '<canvas></canvas><script src="film.js"></script>');
  writeFileSync(join(project, "film.js"), 'window.duration=2;window.draw=t=>window.lastTime=t');
  const server = spawn(process.execPath, ["scripts/serve.mjs", project, "--port", "0", "--watch"]);
  t.after(() => server.kill());
  const url = String((await once(server.stdout, "data"))[0]).trim();
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  for (const path of ["/.private", "/%2eprivate", "/outside/review.html", "/link.html", "/../review.html", "/assets/%2e%2e/film.js", "/assets%2f..%2ffilm.js"]) {
    const status = await new Promise((resolve, reject) => {
      get(url, { path }, res => { res.resume(); resolve(res.statusCode) }).on("error", reject);
    });
    assert.equal(status, 404, path);
  }
  assert.equal(await (await fetch(url + "/stage")).text(), readFileSync(join(project, "index.html"), "utf8"));
  await navigate(url + "/");
  await until(() => evaluate("ready"));
  assert.deepEqual(await evaluate("[data.beats,data.assets.map(({media,...asset})=>asset),data.spec,data.style,data.warnings]"), offline);
  assert.equal(await evaluate('$("#grid button").click();$("#detail button").click();page'), 1);
  assert.equal(await evaluate('$("#rows").lastChild.click();stage.contentWindow.lastTime'), 1);
  assert.equal(await evaluate('$("#next").click();frame'), 61);
  assert.ok(await evaluate('looping && !stage.contentDocument.querySelector("nav") && !window.draw'));
  assert.ok(await evaluate('$("#bg").click();$("#compare").click();screenBox.classList.contains("dark") && !comparison.hidden'));
  assert.equal(await evaluate('$("#prev").click();frame'), 60);
  // Step across the half-open boundary without relying on a wall-clock delay.
  assert.equal(await evaluate('seekFrame(119);play.click();cancelAnimationFrame(animation);tick(startTime+20);pause();frame'), 60);
  await evaluate("play.click()");
  await until(() => evaluate("playing && frame > 60 && frame < 120"));
  assert.ok(await evaluate('pause();current.id==="02" && stage.contentWindow.lastTime === frame/60'));
  writeFileSync(board, source.replace("镜头测试", "热更新"));
  await until(() => evaluate('document.title.includes("热更新") && ready && current.id==="02" && page===2'));
  assert.deepEqual(errors, []);
});
