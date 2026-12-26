// 法典批注 · 案头工具：桌面、纸页、页边批注、印章、改稿面板、时间轴；
// 动作有红笔标记、手绘箭头、红勾。底部的 1/4 只留给背景和字幕，所有内容都在 75% 高度以上。
OilStyle.define({
  id: "legal-brief",
  signature: "mark",
  shared(K) {
    const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
    const easeInOut = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
    const easeSoft = x => 1 - Math.pow(1 - clamp(x), 4);
    // 落印：压下去略过一点，再稳稳停住。
    const press = x => {
      x = clamp(x);
      if (x < .55) return easeOut(x / .55) * 1.14;
      return 1.14 - .14 * easeOut((x - .55) / .45);
    };
    const mix = (a, b, k) => a + (b - a) * k;
    const bez = (a, b, c, d, k) => { const q = 1 - k; return q * q * q * a + 3 * q * q * k * b + 3 * q * k * k * c + k * k * k * d; };
    const node = (parent, tag, css) => {
      const el = document.createElement(tag);
      if (css) Object.assign(el.style, css);
      if (parent) parent.appendChild(el);
      return el;
    };
    const NS = "http://www.w3.org/2000/svg";
    const svgTag = (tag, attrs = {}, parent) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      if (parent) parent.appendChild(el);
      return el;
    };
    const boxRel = (el, root) => {
      const a = el.getBoundingClientRect(), b = root.getBoundingClientRect();
      return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height };
    };
    // 文字可以折行：按行返回盒子，红笔才能一行一行划到底。
    const rectsOf = (target, root) => {
      if (Array.isArray(target)) return [{ x: target[0], y: target[1], w: 0, h: 0 }];
      const el = typeof target === "string" ? root.querySelector(target) : target;
      if (el && el.nodeType === 1) {
        const base = root.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const raw = Array.from(range.getClientRects())
          .filter(r => r.width > 1 && r.height > 1)
          .map(r => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height, b: r.bottom - base.top }));
        if (raw.length) {
          raw.sort((a, b) => a.y - b.y || a.x - b.x);
          const lines = [];
          for (const r of raw) {
            const c = (r.y + r.b) / 2;
            const hit = lines.find(l => Math.abs((l.y + l.b) / 2 - c) < Math.max(l.h, r.h) * .55);
            if (hit) {
              const left = Math.min(hit.x, r.x), right = Math.max(hit.x + hit.w, r.x + r.w);
              const top = Math.min(hit.y, r.y), bot = Math.max(hit.b, r.b);
              hit.x = left; hit.w = right - left; hit.y = top; hit.b = bot; hit.h = bot - top;
            } else lines.push({ ...r });
          }
          return lines;
        }
        const r = el.getBoundingClientRect();
        return [{ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height }];
      }
      if (target && typeof target === "object") {
        return [{ x: target.x || 0, y: target.y || 0, w: target.w || 0, h: target.h || 0 }];
      }
      return null;
    };
    const union = rects => {
      if (!rects || !rects.length) return null;
      const x = Math.min(...rects.map(r => r.x)), y = Math.min(...rects.map(r => r.y));
      const x2 = Math.max(...rects.map(r => r.x + r.w)), y2 = Math.max(...rects.map(r => r.y + r.h));
      return { x, y, w: x2 - x, h: y2 - y };
    };
    // 一支笔：笔尖在原点，笔身伸向右上。红笔划线改稿，荧光笔铺重点。
    const nib = (D, tone = "red") => {
      const { u } = D;
      const color = tone === "yellow" ? "#E4AE3A" : "#B23A2E";
      const dark = tone === "yellow" ? "#A4761A" : "#7C2118";
      const wrap = node(D.el, "div", { position: "absolute", left: "0", top: "0", width: "0", height: "0", zIndex: "55", pointerEvents: "none", opacity: "0", willChange: "transform, opacity" });
      wrap.insertAdjacentHTML("beforeend", `
<svg width="${132 * u}" height="${38 * u}" viewBox="0 0 132 38" style="position:absolute;left:0;top:${-19 * u}px;overflow:visible;filter:drop-shadow(0 ${6 * u}px ${7 * u}px rgba(45,28,16,.24))">
  <path d="M0 19 L30 9 L30 29 Z" fill="${dark}"/>
  <path d="M30 9 L48 8 L48 30 L30 29 Z" fill="#F4ECDC"/>
  <path d="M48 8 L132 6 L132 32 L48 30 Z" fill="${color}"/>
  <path d="M48 8 L132 6 L132 12 L48 14 Z" fill="#ffffff" opacity=".22"/>
  <path d="M0 19 L9 15 L9 23 Z" fill="#2E1A14" opacity=".75"/>
</svg>`);
      return wrap;
    };
    const placeNib = (wrap, x, y, deg, op) => {
      wrap.style.opacity = String(op);
      wrap.style.transform = `translate3d(${x}px,${y}px,0) rotate(${deg}deg)`;
    };
    // 笔先到：提前一点入场，画完再抬笔离开。
    const trackNib = (tt, start, end, posAt, u, leadIn = .26, leadOut = .2) => {
      const enter = start - leadIn, exit = end + leadOut;
      if (tt < enter || tt > exit) return null;
      if (tt < start) {
        const k = easeOut((tt - enter) / leadIn), p = posAt(0);
        return { x: p.x + 76 * u * (1 - k), y: p.y - 58 * u * (1 - k), deg: p.deg, op: k };
      }
      if (tt <= end) {
        const p = posAt(clamp((tt - start) / Math.max(1e-4, end - start)));
        return { x: p.x, y: p.y, deg: p.deg, op: 1 };
      }
      const k = easeOut((tt - end) / leadOut), p = posAt(1);
      return { x: p.x + 82 * u * k, y: p.y - 54 * u * k, deg: p.deg, op: 1 - k };
    };
    return { clamp, easeOut, easeInOut, easeSoft, press, mix, bez, node, NS, svgTag, boxRel, rectsOf, union, nib, placeNib, trackNib };
  },

  parts: {
    // 案头桌面：只有纸、光、一点木纹；页眉与元信息都在顶部，底部 1/4 留空给字幕。
    desk({ node }, host = document.body, opts = {}) {
      if (host && host.nodeType !== 1) { opts = host; host = document.body; }
      const { label = "法典批注", chapter = "", page = "", footnote = "示意画面 · 以现行文本为准", rightNote = "个案请咨询执业律师" } = opts;
      const W = innerWidth, H = innerHeight, u = H / 1080;
      const css = document.createElement("style");
      css.textContent = `
.lb-root{position:absolute;inset:0;overflow:hidden;--u:${u}px;font-family:'PingFang SC','Hiragino Sans GB','Noto Sans SC','Microsoft YaHei',sans-serif;color:#1C2B3A;-webkit-font-smoothing:antialiased}
.lb-root *{box-sizing:border-box}
.lb-desk{position:absolute;inset:0;background:radial-gradient(120% 95% at 16% 8%,rgba(255,251,239,.97),rgba(255,251,239,0) 60%),radial-gradient(85% 80% at 90% 95%,rgba(153,128,94,.38),rgba(153,128,94,0) 62%),linear-gradient(135deg,#E7DCC9 0%,#DACEB9 52%,#CBBFA9 100%)}
.lb-grain{position:absolute;inset:0;opacity:.34;background-image:repeating-linear-gradient(0deg,rgba(110,86,52,.055) 0 1px,rgba(110,86,52,0) 1px 5px),repeating-linear-gradient(90deg,rgba(110,86,52,.04) 0 1px,rgba(110,86,52,0) 1px 7px);mix-blend-mode:multiply}
.lb-glow{position:absolute;left:2%;top:-16%;width:72%;height:124%;background:radial-gradient(ellipse at center,rgba(255,248,232,.48),rgba(255,248,232,0) 68%);mix-blend-mode:soft-light}
.lb-vig{position:absolute;inset:0;background:radial-gradient(120% 100% at 50% 45%,rgba(0,0,0,0) 62%,rgba(58,40,20,.16) 100%)}
.lb-paper-body p{margin:0 0 .62em}
.lb-paper-body p:last-child{margin-bottom:0}
.lb-paper-body b{font-weight:900;color:#101A24}
.lb-note-body p{margin:0 0 .16em}
.lb-note-body p:last-child{margin-bottom:0}
.lb-tl-dot,.lb-tl-date,.lb-tl-label{transition:none}
`;
      document.head.appendChild(css);
      const el = node(host, "div", { position: "absolute", inset: "0", overflow: "hidden", fontFamily: "'PingFang SC','Hiragino Sans GB','Noto Sans SC','Microsoft YaHei',sans-serif", color: "#1C2B3A" });
      el.className = "lb-root";
      el.innerHTML = `<div class="lb-desk"></div><div class="lb-grain"></div><div class="lb-glow"></div><div class="lb-vig"></div>`;
      el.insertAdjacentHTML("beforeend", `
<div class="lb-head" style="position:absolute;left:6.2%;top:4.2%;display:flex;align-items:center;gap:${16 * u}px;z-index:50">
  <i style="display:block;width:${5 * u}px;height:${42 * u}px;background:#B23A2E;border-radius:2px"></i>
  <span style="font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:700;font-size:${25 * u}px;letter-spacing:.22em;color:#1C2B3A">${label}</span>
  ${chapter ? `<span class="lb-chapter" style="margin-left:${12 * u}px;font-size:${21 * u}px;font-weight:500;letter-spacing:.08em;color:#66665F">${chapter}</span>` : ""}
</div>
<div class="lb-meta" style="position:absolute;left:6.2%;right:6.2%;top:8.6%;display:flex;justify-content:space-between;align-items:center;gap:${24 * u}px;z-index:50;font-size:${18 * u}px;font-weight:500;letter-spacing:.06em;color:#746B5D">
  <span>${footnote}</span>${rightNote ? `<span style="white-space:nowrap">${rightNote}</span>` : ""}
</div>
${page ? `<div class="lb-page" style="position:absolute;right:6.2%;top:4.6%;z-index:50;font-size:${20 * u}px;font-weight:500;letter-spacing:.1em;color:#66665F;font-variant-numeric:tabular-nums">${page}</div>` : ""}`);
      const tasks = [];
      const D = { el, host, W, H, u, tick(fn) { tasks.push(fn); return D; }, render(t) { for (const fn of tasks) fn(t); } };
      return D;
    },

    // 一张纸页：法条、政策原文、合同或起诉状。位置与宽高写一屏的比例（0 到 1）。
    paper({ clamp, easeOut, easeSoft, mix, node }, D, opts = {}) {
      const { x = .08, y = .125, w = .56, h = .61, kind = "法条", title = "", subtitle = "", source = "", body = "",
        t = 0, tilt = 0, from = "bottom", dur = .66, pageNote = "", tone = "paper" } = opts;
      const { W, H, u } = D;
      const bg = tone === "dark" ? "#1E2A35" : "#FCF8EF";
      const ink = tone === "dark" ? "#F2EADB" : "#1C2B3A";
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, height: `${h * H}px`, zIndex: "10", transformOrigin: "50% 65%", opacity: "0", willChange: "transform, opacity" });
      const sheet = node(wrap, "div", { position: "absolute", inset: "0", background: bg, border: "1px solid #D6CAB4", borderRadius: `${3 * u}px`, boxShadow: "0 28px 64px rgba(74,52,24,.22), 0 3px 10px rgba(74,52,24,.10)", overflow: "hidden" });
      node(sheet, "i", { position: "absolute", left: `${38 * u}px`, top: "0", bottom: "0", width: "1px", background: "rgba(178,58,46,.18)" });
      node(sheet, "i", { position: "absolute", inset: "0", background: "repeating-linear-gradient(0deg,rgba(120,96,64,.022) 0 1px,rgba(0,0,0,0) 1px 4px)", pointerEvents: "none" });
      const content = node(sheet, "div", { position: "absolute", inset: "0", padding: `${38 * u}px ${56 * u}px ${44 * u}px ${68 * u}px`, display: "flex", flexDirection: "column", zIndex: "1" });
      const head = node(content, "div");
      if (kind) head.insertAdjacentHTML("beforeend", `<span style="display:inline-block;font-family:'PingFang SC',sans-serif;font-size:${19 * u}px;font-weight:600;letter-spacing:.16em;color:#B23A2E;border:1px solid rgba(178,58,46,.45);border-radius:${2 * u}px;padding:${4 * u}px ${13 * u}px;line-height:1.1">${kind}</span>`);
      if (title) head.insertAdjacentHTML("beforeend", `<div style="margin-top:${20 * u}px;font-family:'Songti SC','STSong','Noto Serif SC',serif;font-weight:700;font-size:${Math.round(42 * u)}px;line-height:1.28;letter-spacing:.01em;color:${tone === "dark" ? "#F6EFE1" : "#16232F"}">${title}</div>`);
      if (subtitle) head.insertAdjacentHTML("beforeend", `<div style="margin-top:${10 * u}px;font-size:${20 * u}px;color:${tone === "dark" ? "#A9B4BF" : "#6C6A61"};letter-spacing:.02em">${subtitle}</div>`);
      const bodyEl = node(content, "div", { marginTop: `${30 * u}px`, flex: "1", fontFamily: "'Songti SC','STSong','Noto Serif SC',serif", fontSize: `${Math.round(33 * u)}px`, lineHeight: "1.86", letterSpacing: ".01em", color: ink, fontWeight: "500" });
      bodyEl.className = "lb-paper-body";
      bodyEl.innerHTML = body;
      const foot = node(content, "div", { marginTop: "auto", paddingTop: `${16 * u}px`, borderTop: "1px solid #DED2BC", display: "flex", justifyContent: "space-between", gap: `${16 * u}px`, fontFamily: "'PingFang SC',sans-serif", fontSize: `${18 * u}px`, color: tone === "dark" ? "#A9B4BF" : "#7C7466", letterSpacing: ".02em" });
      foot.innerHTML = `<span>${source}</span><span style="white-space:nowrap">${pageNote}</span>`;
      const dx0 = from === "left" ? -70 * u : from === "right" ? 70 * u : 0;
      const dy0 = from === "bottom" ? 58 * u : from === "top" ? -58 * u : 0;
      D.tick(tt => {
        const k = clamp((tt - t) / dur);
        const e = easeSoft(k);
        wrap.style.opacity = String(clamp(k * 1.7));
        wrap.style.transform = `translate3d(${(1 - e) * dx0}px,${(1 - e) * dy0}px,0) rotate(${mix(tilt + (from === "bottom" ? .7 : 0), tilt, e)}deg) scale(${mix(.955, 1, e)})`;
      });
      return { el: wrap, wrap, sheet, body: bodyEl, t, land: t + dur, W: w * W, H: h * H };
    },

    // 页边批注：红边纸签或黄色便签，用楷体说人话、写依据。给 lead 就多一条从原句牵过来的细红线。
    note({ clamp, easeOut, easeInOut, mix, node, svgTag, boxRel, rectsOf, union }, D, opts = {}) {
      const { text = "", x = .72, y = .24, w = .21, t = 0, label = "批注", tone = "pen", tilt = 1.6, size = 33, dur = .52, lead = null } = opts;
      const { W, H, u } = D;
      const marker = tone === "marker";
      const bg = marker ? "#FBE7A2" : "#FFFBF0";
      const edge = marker ? "#9A7420" : "#B23A2E";
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, zIndex: "20", transformOrigin: "0 0", opacity: "0", willChange: "transform, opacity" });
      const card = node(wrap, "div", { position: "relative", background: bg, border: `1px solid ${marker ? "rgba(154,116,32,.32)" : "rgba(160,144,112,.46)"}`, borderLeft: `${5 * u}px solid ${edge}`, borderRadius: `${3 * u}px`, padding: `${22 * u}px ${24 * u}px ${24 * u}px ${26 * u}px`, boxShadow: "0 16px 36px rgba(74,52,24,.18)" });
      if (marker) card.insertAdjacentHTML("beforeend", `<i style="position:absolute;right:0;bottom:0;width:${24 * u}px;height:${24 * u}px;background:linear-gradient(135deg,rgba(154,116,32,0) 50%,rgba(154,116,32,.24) 50%);border-bottom-right-radius:${3 * u}px"></i>`);
      if (label) card.insertAdjacentHTML("beforeend", `<div style="font-size:${18 * u}px;font-weight:700;letter-spacing:.18em;color:${edge};margin-bottom:${10 * u}px">${label}</div>`);
      const body = node(card, "div", { fontFamily: "'Kaiti SC','STKaiti','KaiTi','Songti SC',serif", fontWeight: "600", fontSize: `${Math.round(size * u)}px`, lineHeight: 1.62, color: "#1F2A34", letterSpacing: ".01em", position: "relative" });
      body.className = "lb-note-body";
      body.innerHTML = text;
      let leadPath = null, leadInfo = null;
      if (lead) {
        const notes = rectsOf(lead, D.el);
        const target = notes && union(notes);
        if (target) {
          const nb = boxRel(wrap, D.el);
          const sx = target.x + target.w + 8 * u;
          const sy = target.y + target.h * .55;
          const ex = nb.x - 5 * u;
          const ey = nb.y + Math.min(nb.h * .45, 66 * u);
          const cx = mix(sx, ex, .58), cy = Math.min(sy, ey) - 24 * u;
          const svg = svgTag("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:visible;pointer-events:none;z-index:19` }, D.el);
          leadPath = svgTag("path", { d: `M ${sx} ${sy} Q ${cx} ${cy} ${ex} ${ey}`, fill: "none", stroke: "#B23A2E", "stroke-width": 2.3 * u, "stroke-linecap": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1", opacity: ".78" }, svg);
          svgTag("circle", { cx: sx, cy: sy, r: 3.5 * u, fill: "#B23A2E", opacity: ".85" }, svg);
          const lt = t + dur * .35, ld = dur * .65 + .34;
          leadInfo = { t: lt, land: lt + ld };
          D.tick(tt => {
            const p = easeInOut(clamp((tt - lt) / ld));
            leadPath.style.strokeDashoffset = String(1 - p);
            leadPath.style.opacity = p > 0 ? ".78" : "0";
          });
        }
      }
      D.tick(tt => {
        const k = easeOut(clamp((tt - t) / dur));
        wrap.style.opacity = String(k);
        wrap.style.transform = `translate3d(0,${(1 - k) * 30 * u}px,0) rotate(${tilt * (.65 + .35 * k)}deg) scale(${mix(.94, 1, k)})`;
      });
      return { el: wrap, body, t, land: t + dur, lead: leadInfo };
    },

    // 红印：核对、现行有效、建议修改、风险提示。方印压定，只盖一次。
    stamp({ clamp, easeOut, press, mix, node }, D, opts = {}) {
      const { text = "已核对", sub = "", x = .80, y = .64, t = 0, rot = -7, size = .16, color = "#B23A2E", dur = .36 } = opts;
      const { W, H, u } = D;
      const w = size * H;
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, zIndex: "30", transformOrigin: "50% 50%", opacity: "0", willChange: "transform, opacity" });
      const fs = Math.round(w * (text.length > 3 ? .235 : .285));
      const seal = node(wrap, "div", { display: "inline-block", whiteSpace: "nowrap", fontFamily: "'Songti SC','STSong','Noto Serif SC',serif", fontWeight: "900", fontSize: `${fs}px`, lineHeight: "1.05", letterSpacing: ".12em", textIndent: ".12em", textAlign: "center", color, border: `${5 * u}px solid ${color}`, borderRadius: `${7 * u}px`, padding: `${10 * u}px ${18 * u}px ${12 * u}px`, boxShadow: `inset 0 0 0 ${2 * u}px ${color}, 0 ${2 * u}px 0 rgba(255,255,255,.22)`, mixBlendMode: "multiply" });
      seal.innerHTML = `<div data-allow-overlap="true">${text}</div>${sub ? `<div data-allow-overlap="true" style="font-family:'PingFang SC',sans-serif;font-size:${Math.round(19 * u)}px;font-weight:600;letter-spacing:.34em;text-indent:.34em;margin-top:${5 * u}px;line-height:1.15">${sub}</div>` : ""}`;
      const land = t + dur * .62;
      D.tick(tt => {
        const p = clamp((tt - t) / dur);
        const s = .72 + .28 * press(p);
        wrap.style.opacity = String(clamp(p * 6));
        wrap.style.transform = `translate(-50%,-50%) rotate(${mix(rot * 1.35, rot, easeOut(p))}deg) scale(${s})`;
      });
      return { el: wrap, seal, t, land, W: w, H: w };
    },

    // 改稿面板：原文划掉 → 建议改法 → 荧光铺出重点 → 依据/理由落定。笔尖跟着划。
    redline({ clamp, easeOut, easeInOut, mix, node, svgTag, boxRel, nib, placeNib, trackNib }, D, opts = {}) {
      const { x = .65, y = .33, w = .30, before = "", after = "", why = "", t = 0, title = "改稿", oldLabel = "原文", newLabel = "建议改为", size = 30, dur = 1.6 } = opts;
      const { W, H, u } = D;
      const q = dur / 1.6;
      const s0 = t + .42 * q, s1 = t + .94 * q;
      const h0 = t + 1.02 * q, h1 = t + 1.48 * q;
      const done = t + dur;
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H}px`, width: `${w * W}px`, zIndex: "16", opacity: "0", transformOrigin: "0 0", willChange: "transform, opacity" });
      wrap.innerHTML = `
<div style="position:relative;background:#FBF7EE;border:1px solid #D6CAB5;border-left:${4 * u}px solid #B23A2E;border-radius:${3 * u}px;padding:${28 * u}px ${30 * u}px ${30 * u}px ${32 * u}px;box-shadow:0 22px 48px rgba(74,52,24,.20);font-family:'Songti SC','STSong','Noto Serif SC',serif;color:#1C2B3A">
  <div style="display:flex;align-items:center;gap:${10 * u}px;font-family:'PingFang SC',sans-serif;margin-bottom:${22 * u}px">
    <span style="font-size:${18 * u}px;font-weight:700;letter-spacing:.16em;color:#B23A2E">${title}</span>
    <span style="flex:1;height:1px;background:#DFD3BE"></span>
  </div>
  <div style="font-family:'PingFang SC',sans-serif;font-size:${17 * u}px;font-weight:600;letter-spacing:.12em;color:#8A8172;margin-bottom:${6 * u}px">${oldLabel}</div>
  <div style="font-size:${Math.round(size * u)}px;line-height:1.8;font-weight:600;color:#2B3742"><span class="lb-rl-old-txt" style="position:relative;display:inline-block">${before}<i class="lb-rl-strike" style="position:absolute;left:${-3 * u}px;right:${-3 * u}px;top:50%;height:${5 * u}px;margin-top:${-2.5 * u}px;background:#B23A2E;border-radius:${3 * u}px;transform-origin:0 50%;transform:scaleX(0);opacity:0;z-index:2"></i></span></div>
  <div style="margin:${16 * u}px 0 ${8 * u}px;display:flex;align-items:center;gap:${8 * u}px;font-family:'PingFang SC',sans-serif;font-size:${17 * u}px;font-weight:700;letter-spacing:.1em;color:#B23A2E">
    <span style="display:inline-block;width:${18 * u}px;height:${1.5 * u}px;background:#B23A2E"></span><span>${newLabel}</span>
  </div>
  <div style="font-size:${Math.round(size * u)}px;line-height:1.8;font-weight:700;color:#17232E"><span class="lb-rl-hl" style="background-image:linear-gradient(180deg,rgba(244,209,106,0) 8%,rgba(244,209,106,.55) 8%,rgba(244,209,106,.55) 92%,rgba(244,209,106,0) 92%);background-repeat:no-repeat;background-size:0% 100%;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:0 ${3 * u}px">${after}</span></div>
  ${why ? `<div style="margin-top:${18 * u}px;padding-top:${13 * u}px;border-top:1px dashed #D8CCB7;font-family:'PingFang SC','Kaiti SC',sans-serif;font-size:${21 * u}px;line-height:1.55;color:#665F52">${why}</div>` : ""}
</div>`;
      const oldTxt = wrap.querySelector(".lb-rl-old-txt");
      const strike = wrap.querySelector(".lb-rl-strike");
      const hl = wrap.querySelector(".lb-rl-hl");
      const oldBox = boxRel(oldTxt, D.el);
      const newBox = boxRel(hl, D.el);
      const redNib = nib(D, "red"), yellowNib = nib(D, "yellow");
      const redPos = k => { const p = easeInOut(clamp(k)); return { x: oldBox.x + oldBox.w * p, y: oldBox.y + oldBox.h * .55, deg: -18 }; };
      const yellowPos = k => { const p = easeInOut(clamp(k)); return { x: newBox.x + newBox.w * p, y: newBox.y + Math.min(newBox.h, 58 * u) * .52, deg: -4 }; };
      D.tick(tt => {
        const k = easeOut(clamp((tt - t) / .36));
        wrap.style.opacity = String(k);
        wrap.style.transform = `translate3d(0,${(1 - k) * 24 * u}px,0)`;
        const sp = easeInOut(clamp((tt - s0) / (s1 - s0)));
        strike.style.opacity = sp > 0 ? "1" : "0";
        strike.style.transform = `scaleX(${sp})`;
        const hp = easeInOut(clamp((tt - h0) / (h1 - h0)));
        hl.style.backgroundSize = `${hp * 100}% 100%`;
        const rs = trackNib(tt, s0, s1, redPos, u);
        if (rs) placeNib(redNib, rs.x, rs.y, rs.deg, rs.op); else placeNib(redNib, 0, 0, 0, 0);
        const ys = trackNib(tt, h0, h1, yellowPos, u);
        if (ys) placeNib(yellowNib, ys.x, ys.y, ys.deg, ys.op); else placeNib(yellowNib, 0, 0, 0, 0);
      });
      return { el: wrap, oldTxt, strike, hl, t, land: done, done };
    },

    // 时间轴：施行日、政策沿革、新旧衔接。一行日期一行事，红线随时间推进逐节点亮起。
    timeline({ clamp, easeOut, mix, node }, D, opts = {}) {
      const { x = .12, y = .66, w = .76, items = [], t = 0, dur = 1.2, color = "#B23A2E", lineColor = "#B8AA92" } = opts;
      const { W, H, u } = D;
      const lineY = 48 * u;
      const wrap = node(D.el, "div", { position: "absolute", left: `${x * W}px`, top: `${y * H - lineY}px`, width: `${w * W}px`, height: `${100 * u}px`, zIndex: "18", opacity: "0", willChange: "opacity" });
      node(wrap, "div", { position: "absolute", left: "0", right: "0", top: `${lineY - 1 * u}px`, height: `${2 * u}px`, background: lineColor, borderRadius: `${2 * u}px`, opacity: ".72" });
      const fill = node(wrap, "div", { position: "absolute", left: "0", right: "0", top: `${lineY - 1.5 * u}px`, height: `${3 * u}px`, background: color, borderRadius: `${2 * u}px`, transformOrigin: "0 50%", transform: "scaleX(0)" });
      const nodes = items.map((it, i) => {
        const p = clamp(it.at !== undefined ? Number(it.at) : (items.length > 1 ? i / (items.length - 1) : 0));
        const el = node(wrap, "div", { position: "absolute", left: `${p * w * W}px`, top: "0", width: "0", height: `${100 * u}px`, zIndex: "2" });
        el.innerHTML = `
<div class="lb-tl-dot" style="position:absolute;left:${-7 * u}px;top:${lineY - 7 * u}px;width:${14 * u}px;height:${14 * u}px;border-radius:50%;background:#FCF8EF;border:${3 * u}px solid ${color};opacity:0;transform:scale(.4)"></div>
<div class="lb-tl-date" style="position:absolute;left:0;top:${2 * u}px;transform:translateX(-50%);white-space:nowrap;font-family:'Songti SC','STSong','Noto Serif SC',serif;font-size:${24 * u}px;font-weight:700;line-height:${30 * u}px;color:#1C2B3A;opacity:0">${it.date || ""}</div>
<div class="lb-tl-label" style="position:absolute;left:0;top:${62 * u}px;transform:translateX(-50%);white-space:nowrap;font-family:'PingFang SC',sans-serif;font-size:${20 * u}px;font-weight:500;line-height:${26 * u}px;color:#5B6158;opacity:0">${it.label || ""}</div>`;
        return { el, p };
      });
      D.tick(tt => {
        wrap.style.opacity = String(clamp((tt - t + .12) / .16));
        const k = easeOut(clamp((tt - t) / dur));
        fill.style.transform = `scaleX(${k})`;
        for (const n of nodes) {
          const local = clamp((k - n.p + .055) / .055), s = easeOut(local);
          const dot = n.el.querySelector(".lb-tl-dot"), date = n.el.querySelector(".lb-tl-date"), label = n.el.querySelector(".lb-tl-label");
          dot.style.opacity = String(local);
          dot.style.transform = `scale(${mix(.4, 1, s)})`;
          date.style.opacity = String(local);
          label.style.opacity = String(local);
          date.style.transform = `translateX(-50%) translateY(${(1 - s) * 6 * u}px)`;
          label.style.transform = `translateX(-50%) translateY(${(1 - s) * 6 * u}px)`;
        }
      });
      return { el: wrap, t, land: t + dur };
    }
  },

  moves: {
    // 红笔标记：underline 划底线、highlight 荧光铺重点、strike 划掉、circle 圈关键词。
    // 笔先到，再画；画完离开。文字折行会逐行划完。
    mark({ clamp, easeOut, easeInOut, mix, bez, node, NS, svgTag, rectsOf, union, nib, placeNib, trackNib, boxRel }, D, opts = {}) {
      const { target, t = 0, dur = .6, kind = "underline", color, thickness = 4, pad = 7 } = opts;
      const { W, H, u } = D;
      const rects = rectsOf(target, D.el);
      if (!rects || !rects.length) throw Error("S.mark 找不到要标记的文字：" + target);
      const start = t, end = t + dur;
      const ink = color || "#B23A2E";
      const holder = node(D.el, "div", { position: "absolute", left: "0", top: "0", width: `${W}px`, height: `${H}px`, zIndex: "22", pointerEvents: "none" });

      if (kind === "highlight") {
        const widths = rects.map(r => Math.max(1, r.w));
        const total = widths.reduce((a, b) => a + b, 0);
        let acc = 0;
        const parts = rects.map((r, i) => {
          const left = r.x - 8 * u, top = r.y - r.h * .08, width = r.w + 16 * u, height = r.h * 1.16;
          const hl = node(holder, "div", { position: "absolute", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, background: color || "#F2C14E", opacity: ".56", borderRadius: `${4 * u}px`, transformOrigin: "0 50%", transform: "scaleX(0)", mixBlendMode: "multiply" });
          const part = { left, top, width, height, hl, ls: start + dur * acc / total, ld: dur * r.w / total };
          acc += r.w;
          return part;
        });
        const yellow = nib(D, "yellow");
        const posAt = k => {
          const tt = start + k * dur;
          let p = parts[parts.length - 1];
          for (const x of parts) if (tt <= x.ls + x.ld || x === parts[parts.length - 1]) { p = x; break; }
          const q = easeInOut(clamp((tt - p.ls) / Math.max(1e-4, p.ld)));
          return { x: p.left + p.width * q - 6 * u, y: p.top + p.height * .55, deg: -4 };
        };
        D.tick(tt => {
          for (const p of parts) {
            const raw = clamp((tt - p.ls) / Math.max(1e-4, p.ld));
            const q = easeInOut(raw);
            p.hl.style.opacity = raw > 0 ? ".56" : "0";
            p.hl.style.transform = `scaleX(${q})`;
          }
          const st = trackNib(tt, start, end, posAt, u);
          if (st) placeNib(yellow, st.x, st.y, st.deg, st.op); else placeNib(yellow, 0, 0, 0, 0);
        });
        return { el: holder, els: parts.map(p => p.hl), t: start, land: end, kind };
      }

      if (kind === "circle") {
        const box = union(rects);
        const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        const rx = box.w / 2 + 20 * u, ry = box.h / 2 + 13 * u;
        const rot = -2.4 * Math.PI / 180, cr = Math.cos(rot), sr = Math.sin(rot);
        const startA = -158 * Math.PI / 180, sweep = 368 * Math.PI / 180;
        const pt = a => {
          const ex = rx * Math.cos(a), ey = ry * Math.sin(a);
          return { x: cx + ex * cr - ey * sr, y: cy + ex * sr + ey * cr };
        };
        const steps = 56;
        let d = "";
        for (let i = 0; i <= steps; i++) {
          const p = pt(startA + sweep * i / steps);
          d += `${i ? "L" : "M"} ${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
        }
        const svg = svgTag("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:visible;pointer-events:none;z-index:23` }, holder);
        const path = svgTag("path", { d, fill: "none", stroke: ink, "stroke-width": thickness * 1.05 * u, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1" }, svg);
        const red = nib(D, "red");
        const posAt = k => {
          const q = easeInOut(clamp(k));
          const a = startA + sweep * q;
          const p = pt(a), p2 = pt(a + .02);
          return { x: p.x, y: p.y, deg: Math.atan2(p2.y - p.y, p2.x - p.x) * 180 / Math.PI - 18 };
        };
        D.tick(tt => {
          const raw = clamp((tt - start) / Math.max(1e-4, end - start));
          const q = easeInOut(raw);
          path.style.strokeDashoffset = String(1 - q);
          path.style.opacity = raw > 0 ? "1" : "0";
          const st = trackNib(tt, start, end, posAt, u);
          if (st) placeNib(red, st.x, st.y, st.deg, st.op); else placeNib(red, 0, 0, 0, 0);
        });
        return { el: holder, svg, path, t: start, land: end, kind };
      }

      // underline / strike：逐行曲线，笔尖沿曲线走
      const strikeKind = kind === "strike";
      const widths = rects.map(r => Math.max(1, r.w));
      const total = widths.reduce((a, b) => a + b, 0);
      let acc = 0;
      const parts = rects.map((r, i) => {
        const p = pad * u;
        const left = r.x - p, topY = (strikeKind ? r.y + r.h * .5 + 1 * u : r.y + r.h + 3 * u) - 13 * u;
        const width = r.w + p * 2, h = 26 * u;
        const sx = p, ex = p + r.w, mid = h / 2;
        const y1 = mid - 3.6 * u, y2 = mid + 3.6 * u;
        const svg = svgTag("svg", { width, height: h, viewBox: `0 0 ${width} ${h}`, style: `position:absolute;left:${left}px;top:${topY}px;overflow:visible` }, holder);
        const d = `M ${sx} ${mid} C ${mix(sx, ex, .32)} ${y1}, ${mix(sx, ex, .68)} ${y2}, ${ex} ${mid}`;
        const path = svgTag("path", { d, fill: "none", stroke: ink, "stroke-width": thickness * u, "stroke-linecap": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1" }, svg);
        const part = { left, top: topY, sx, ex, mid, y1, y2, h, path, ls: start + dur * acc / total, ld: dur * r.w / total, w: r.w };
        acc += r.w;
        return part;
      });
      const red = nib(D, "red");
      const posAt = k => {
        const tt = start + k * dur;
        let part = parts[parts.length - 1];
        for (const p of parts) if (tt <= p.ls + p.ld || p === parts[parts.length - 1]) { part = p; break; }
        const q = easeInOut(clamp((tt - part.ls) / Math.max(1e-4, part.ld)));
        const y = bez(part.mid, part.y1, part.y2, part.mid, q);
        const dy = 3 * (1 - q) * (1 - q) * (part.y1 - part.mid) + 6 * (1 - q) * q * (part.y2 - part.y1) + 3 * q * q * (part.mid - part.y2);
        return { x: part.left + part.sx + (part.ex - part.sx) * q, y: part.top + y, deg: Math.atan2(dy, part.ex - part.sx) * 180 / Math.PI - 18 };
      };
      D.tick(tt => {
        for (const p of parts) {
          const raw = clamp((tt - p.ls) / Math.max(1e-4, p.ld));
          const q = easeInOut(raw);
          p.path.style.opacity = raw > 0 ? "1" : "0";
          p.path.style.strokeDashoffset = String(1 - q);
        }
        const st = trackNib(tt, start, end, posAt, u);
        if (st) placeNib(red, st.x, st.y, st.deg, st.op); else placeNib(red, 0, 0, 0, 0);
      });
      return { el: holder, els: parts.map(p => p.path), t: start, land: end, kind };
    },

    // 手绘红箭头：从一句话/张纸指向另一处（批注、便签、补充原文）。红笔自己画过去。
    arrow({ clamp, easeOut, easeInOut, mix, bez, rectsOf, union, svgTag, nib, placeNib, trackNib }, D, opts = {}) {
      const { from, to, t = 0, dur = .56, bend = .16, color = "#B23A2E", thickness = 4 } = opts;
      const { W, H, u } = D;
      const fr = rectsOf(from, D.el), tr = rectsOf(to, D.el);
      if (!fr || !tr) throw Error("S.arrow 找不到起点或终点");
      const A = union(fr), B = union(tr);
      const gap = 9 * u;
      const ac = [A.x + A.w / 2, A.y + A.h / 2], bc = [B.x + B.w / 2, B.y + B.h / 2];
      const dx = bc[0] - ac[0], dy = bc[1] - ac[1];
      let a, b;
      if (Math.abs(dx) >= Math.abs(dy)) {
        a = [dx >= 0 ? A.x + A.w + gap : A.x - gap, ac[1]];
        b = [dx >= 0 ? B.x - gap : B.x + B.w + gap, bc[1]];
      } else {
        a = [ac[0], dy >= 0 ? A.y + A.h + gap : A.y - gap];
        b = [bc[0], dy >= 0 ? B.y - gap : B.y + B.h + gap];
      }
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const c = [mx + (b[1] - a[1]) / len * bend * len, my - (b[0] - a[0]) / len * bend * len];
      const svg = svgTag("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:visible;pointer-events:none;z-index:24` }, D.el);
      const main = svgTag("path", { d: `M ${a[0]} ${a[1]} Q ${c[0]} ${c[1]} ${b[0]} ${b[1]}`, fill: "none", stroke: color, "stroke-width": thickness * u, "stroke-linecap": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1" }, svg);
      const ang = Math.atan2(b[1] - c[1], b[0] - c[0]);
      const headLen = 20 * u;
      const heads = [-1, 1].map(side => {
        const ha = ang + Math.PI + side * .5;
        return svgTag("path", { d: `M ${b[0] + headLen * Math.cos(ha)} ${b[1] + headLen * Math.sin(ha)} L ${b[0]} ${b[1]}`, fill: "none", stroke: color, "stroke-width": thickness * u, "stroke-linecap": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1", opacity: "0" }, svg);
      });
      const red = nib(D, "red");
      const posAt = k => {
        const q = easeInOut(clamp(k));
        const x = bez(a[0], c[0], c[0], b[0], q), y = bez(a[1], c[1], c[1], b[1], q);
        const dxq = 3 * (1 - q) * (1 - q) * (c[0] - a[0]) + 6 * (1 - q) * q * (c[0] - c[0]) + 3 * q * q * (b[0] - c[0]);
        const dyq = 3 * (1 - q) * (1 - q) * (c[1] - a[1]) + 6 * (1 - q) * q * (c[1] - c[1]) + 3 * q * q * (b[1] - c[1]);
        return { x, y, deg: Math.atan2(dyq, dxq) * 180 / Math.PI - 18 };
      };
      D.tick(tt => {
        const raw = clamp((tt - t) / Math.max(1e-4, dur));
        const q = easeInOut(raw);
        main.style.strokeDashoffset = String(1 - q);
        main.style.opacity = raw > 0 ? "1" : "0";
        const hk = easeOut(clamp((tt - (t + dur * .7)) / (dur * .3)));
        for (const h of heads) { h.style.opacity = hk > 0 ? String(hk) : "0"; h.style.strokeDashoffset = String(1 - hk); }
        const st = trackNib(tt, t, t + dur, posAt, u);
        if (st) placeNib(red, st.x, st.y, st.deg, st.op); else placeNib(red, 0, 0, 0, 0);
      });
      return { el: svg, path: main, heads, t, land: t + dur };
    },

    // 红勾：核对“符合条件/已做到”时用；可放在某个元素左侧，也可给 x,y 比例落点。
    tick({ clamp, easeInOut, mix, svgTag, rectsOf, union, nib, placeNib, trackNib }, D, opts = {}) {
      const { x = .1, y = .65, target = null, size = 34, t = 0, dur = .34, color = "#B23A2E", thickness = 4.6, gap = 16 } = opts;
      const { W, H, u } = D;
      let cx, cy;
      if (target) {
        const box = union(rectsOf(target, D.el) || []);
        if (!box) throw Error("S.tick 找不到目标：" + target);
        cx = box.x - gap * u - size * u * .5;
        cy = box.y + box.h / 2;
      } else { cx = x * W; cy = y * H; }
      const s = size * u;
      const p0 = [cx - s * .44, cy + s * .02], p1 = [cx - s * .12, cy + s * .38], p2 = [cx + s * .52, cy - s * .42];
      const svg = svgTag("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, style: `position:absolute;left:0;top:0;width:${W}px;height:${H}px;overflow:visible;pointer-events:none;z-index:23` }, D.el);
      const path = svgTag("path", { d: `M ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]}`, fill: "none", stroke: color, "stroke-width": thickness * u, "stroke-linecap": "round", "stroke-linejoin": "round", "stroke-dasharray": "1", "stroke-dashoffset": "1", pathLength: "1" }, svg);
      const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const red = nib(D, "red");
      const posAt = k => {
        const q = easeInOut(clamp(k));
        if (q <= l1 / (l1 + l2)) {
          const f = q / (l1 / (l1 + l2));
          return { x: mix(p0[0], p1[0], f), y: mix(p0[1], p1[1], f), deg: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI - 18 };
        }
        const f = (q - l1 / (l1 + l2)) / (l2 / (l1 + l2));
        return { x: mix(p1[0], p2[0], f), y: mix(p1[1], p2[1], f), deg: Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) * 180 / Math.PI - 18 };
      };
      D.tick(tt => {
        const raw = clamp((tt - t) / Math.max(1e-4, dur));
        const q = easeInOut(raw);
        path.style.opacity = raw > 0 ? "1" : "0";
        path.style.strokeDashoffset = String(1 - q);
        const st = trackNib(tt, t, t + dur, posAt, u);
        if (st) placeNib(red, st.x, st.y, st.deg, st.op); else placeNib(red, 0, 0, 0, 0);
      });
      return { el: svg, path, t, land: t + dur };
    }
  }
});
