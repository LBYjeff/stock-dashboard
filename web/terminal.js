/* 美台股預測終端（正式版首頁）— 讀取 data/summary.json、data/<代號>.json；舊 iOS 介面在 classic.html */
"use strict";
const C = { up: "#ff3b5c", dn: "#1fe08f", cy: "#35d3ff", am: "#ffc53d", vi: "#a78bfa", bl: "#4f8cff",
  dim: "#5d6f84", dim2: "#2a3a4c", grid: "rgba(93,111,132,.13)", tx: "#cfe0f0" };
const MODELS = ["champion", "rule", "calib", "ml"];
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 私密模式忽略 */ } },
};
const ST = { sum: null, code: null, det: {}, model: LS.get("model", "champion"), mk: LS.get("term_mk", "台股"), rkH: "5", czH: "5 日", rng: LS.get("term_rng", "k3") };
const isTW = (c) => /^\d{4,6}[A-Z]?$/.test(c);
const inMk = (c) => isTW(c) === (ST.mk === "台股");
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));

// ---------------- 資料 ----------------
async function getJSON(p) {
  if (window.__SNAPSHOT__) return window.__SNAPSHOT__[p] ?? null;
  const r = await fetch(p + "?t=" + Date.now());
  if (!r.ok) throw new Error(p + " " + r.status);
  return r.json();
}
async function detail(c) {
  if (!ST.det[c]) ST.det[c] = await getJSON(`data/${encodeURIComponent(c)}.json`).catch(() => null);
  return ST.det[c];
}
function arr(v) {                       // plotly JSON 可能是 {dtype,bdata} 二進位壓縮
  if (Array.isArray(v)) return v;
  if (v && v.bdata) {
    const b = atob(v.bdata), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    const T = { f8: Float64Array, f4: Float32Array, i4: Int32Array, i2: Int16Array, i1: Int8Array, u1: Uint8Array,
      u2: Uint16Array, u4: Uint32Array }[v.dtype] || Float64Array;
    return Array.from(new T(u.buffer));
  }
  return [];
}

// ---------------- 格式 ----------------
const nf = (v, d = 2) => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const pd = (v) => (v >= 1000 ? 0 : v >= 100 ? 1 : 2);
const px = (v) => nf(v, pd(Math.abs(v || 0)));
const sg = (v, d = 2) => v == null || isNaN(v) ? "—" : (v > 0 ? "+" : "") + nf(v, d);
const pct = (v, d = 2) => v == null || isNaN(v) ? "—" : sg(v, d) + "%";
const cls = (v) => (v > 0 ? "up" : v < 0 ? "dn" : "fl");
const arrow = (d) => (d > 0 ? "▲" : d < 0 ? "▼" : "■");
const dirTag = (d, txt) => `<span class="tag ${cls(d)}">${arrow(d)}${txt ? " " + txt : ""}</span>`;
const p100 = (v) => (v == null ? "—" : Math.round(v * 100) + "%");
const mname = (m) => (ST.sum?.model_names || {})[m] || m;

// ---------------- 畫布 ----------------
function canvas(el) {
  const r = el.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  el.width = Math.max(1, r.width * d); el.height = Math.max(1, r.height * d);
  const g = el.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
  g.font = "10px ui-monospace,Menlo,Consolas,monospace";
  return [g, r.width, r.height];
}
function sparkline(el, ys, col) {
  const [g, w, h] = canvas(el);
  if (!ys || ys.length < 2) return;
  const lo = Math.min(...ys), hi = Math.max(...ys), k = (h - 4) / (hi - lo || 1);
  const pts = ys.map((y, i) => [i * (w - 2) / (ys.length - 1) + 1, h - 2 - (y - lo) * k]);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, col + "55"); gr.addColorStop(1, col + "00");
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.lineTo(w - 1, h); g.lineTo(1, h); g.fillStyle = gr; g.fill();
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = col; g.lineWidth = 1.2; g.stroke();
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function gauss(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h; }

// ---------------- 版面骨架 ----------------
function shell() {
  const P = (id, t, tag, body = "") => `<section class="pn" id="p-${id}"><header><b>${t}</b><i>${tag}</i></header><div class="pb">${body}</div></section>`;
  document.body.innerHTML = `
  <div class="top">
    <div class="logo">LB</div>
    <div class="ttl"><div class="s">● 自選股監控 · 5 日／20 日預測 · 4 模型競賽 · 每日快照</div>
      <h1>LBY-TERMINAL <span>// 美台股預測</span></h1></div>
    <button class="gear" id="gear" title="設定">⚙<span> 設定</span></button>
    <div class="seg mk" id="mkseg"></div>
    <div class="kpis" id="kpis"></div>
  </div>
  <div class="tape"><div class="lab">即時看板</div><div class="rail"><div class="run" id="tape"></div></div></div>
  <main class="grid">
    ${P("watch", "自選股", "WATCHLIST", `<div class="srch"><input id="q" type="search" placeholder="搜尋代號／名稱：2603、聯電、NVDA" autocomplete="off" autocapitalize="characters" enterkeyhint="search"><div class="qres" id="qres"></div></div><div class="wl" id="wl"></div>`)}
    ${P("hero", "個股主卡", "PRIMARY", `<div id="hero"></div>`)}
    ${P("regime", "大盤環境", "REGIME", `<div id="regime"></div>`)}
    ${P("cone", "預測區間 · 示意路徑", "FORECAST CONE", `<div class="row" id="conebar" style="margin-bottom:4px"></div><canvas class="cv" id="cone"></canvas><div class="lg" id="conelg"></div>`)}
    ${P("radar", "訊號雷達", "SIGNAL RADAR", `<div class="radar" id="radar"></div><div class="rf" id="radF"></div>`)}
    ${P("feed", "排行快訊", "FEED", `<div class="feed" id="feed"></div>`)}
    ${P("trace", "判斷依據", "DECISION TRACE", `<div id="trace"></div>`)}
    ${P("edge", "模型績效", "EDGE", `<div id="edge"></div>`)}
    ${P("chips", "籌碼", "FLOW", `<div id="chips"></div>`)}
    ${P("rank", "預估漲幅排行", "RANKING", `<div id="rank"></div>`)}
    ${P("causes", "失準原因", "POST-MORTEM", `<div id="causes"></div>`)}
    ${P("range", "價格位置", "RANGE", `<div id="range"></div>`)}
  </main>
  <div class="tape foot"><div class="rail"><div class="run" id="foot"></div></div></div>
  <div class="scan"></div>`;
}

// ---------------- 頂列 / 跑馬燈 ----------------
function renderTop() {
  const s = ST.sum, m = s.market?.[ST.mk], tw = s.market?.["台股"];
  const fx = tw?.chips?.find((c) => c.name.includes("美元")), fi = tw?.chips?.find((c) => c.name.includes("現貨"));
  const k = (lab, val, c = "", h = "") => `<div class="kpi ${h}"><i>${lab}</i><b class="${c}">${val}</b></div>`;
  $("#mkseg").innerHTML = ["台股", "美股"].map((x) => `<button data-mk="${x}" class="${x === ST.mk ? "on" : ""}">${x}</button>`).join("");
  document.querySelectorAll("#mkseg [data-mk]").forEach((b) => (b.onclick = () => setMarket(b.dataset.mk)));
  $("#kpis").innerHTML =
    (m ? k(`${ST.mk}環境`, `${m.label}`, cls(m.regime)) : "") +
    (ST.mk === "台股"
      ? (fi ? k("外資現貨", esc(fi.value), cls(fi.dir), "hide-t") : "") + (fx ? k("USD/TWD", esc(fx.value), "", "hide-t") : "")
      : (m?.vix != null ? k("VIX", nf(m.vix, 2), m.vix >= 20 ? "am" : "", "hide-t") : "") + (m ? k("月 RSI6", nf(m.mrsi6, 1), "", "hide-t") : "")) +
    k("資料更新", s.updated.slice(5), "cy", "hide-t") +
    `<div class="kpi clock"><i>台北時間</i><b class="num" id="clk">--:--:--</b></div>`;
  tick(); clearInterval(window.__clk); window.__clk = setInterval(tick, 1000);

  const items = [];
  for (const c of codes()) {
    const q = s.stocks[c]; if (!q || q.nodata) continue;
    const f = q.forecasts?.champion;
    items.push(`<span class="it"><b>${esc(c)}</b>${esc(q.name)} <span class="num">${px(q.close)}</span> <span class="${cls(q.pct)}">${arrow(q.pct)}${pct(q.pct)}</span>${f ? ` · 5日 <span class="${cls(f.dir5)}">${arrow(f.dir5)}</span>` : ""}</span>`);
  }
  (m?.notes || []).forEach((n) => items.push(`<span class="it am">${ST.mk}：${esc(n)}</span>`));
  (ST.mk === "台股" ? tw?.chips || [] : []).forEach((c) => items.push(`<span class="it"><b>${esc(c.name)}</b><span class="${cls(c.dir)}">${esc(c.value)}</span> ${esc(c.sub)}</span>`));
  $("#tape").innerHTML = items.join("");
  $("#tape").style.setProperty("--dur", Math.max(40, items.length * 4) + "s");
  $("#foot").innerHTML = `僅供個人研究，非投資建議 · 預測區間為模型估計，示意路徑為依區間隨機產生，非真實模擬 · 資料快照 ${esc(s.updated)} · 紅漲綠跌 · 最佳模型＝回測成績最好的模型 · `.repeat(2);
}
function tick() {
  const t = new Date().toLocaleTimeString("zh-TW", { hour12: false, timeZone: "Asia/Taipei" });
  const el = $("#clk"); if (el) el.textContent = t;
}
const wlName = () => { const ks = Object.keys(ST.sum.lists || {}), w = LS.get("wl", ""); return ks.includes(w) ? w : ks[0] || "我的自選"; };
// 剛加入／移除、雲端還沒更新的股票先記在這台裝置（與 iOS 版共用同一份紀錄）
function pendingAll() { try { return JSON.parse(LS.get("pending", "{}")) || {}; } catch (e) { return {}; } }
function pendingOf(l) { const p = pendingAll()[l] || {}; return { add: p.add || [], remove: p.remove || [], t: p.t || 0 }; }
function markPending(l, add = [], remove = []) {
  const all = pendingAll(), p = pendingOf(l);
  p.add = [...new Set([...p.add.filter((c) => !remove.includes(c)), ...add])];
  p.remove = [...new Set([...p.remove.filter((c) => !add.includes(c)), ...remove])];
  p.t = Date.now(); all[l] = p; LS.set("pending", JSON.stringify(all));
}
function cleanPending() {
  const all = pendingAll();
  for (const [l, p] of Object.entries(all)) {
    const base = ST.sum.lists[l] || [];
    p.add = p.add.filter((c) => !(base.includes(c) && ST.sum.stocks[c])); p.remove = p.remove.filter((c) => base.includes(c));
    if ((!p.add.length && !p.remove.length) || Date.now() - (p.t || 0) > 864e5) delete all[l];
  }
  LS.set("pending", JSON.stringify(all));
}
function allCodes() {
  const p = pendingOf(wlName()), cs = (ST.sum.lists[wlName()] || []).filter((c) => !p.remove.includes(c));
  p.add.forEach((c) => { if (!cs.includes(c)) cs.push(c); });
  return cs;
}
const codes = () => allCodes().filter(inMk);
const inWatch = (c) => allCodes().includes(c);
const isPending = (c) => pendingOf(wlName()).add.includes(c) && !(ST.sum.lists[wlName()] || []).includes(c);
const IDX = () => ST.sum.index || [];
const info = (c) => ST.sum.stocks[c] || IDX().find((x) => x.code === c) || { code: c, name: c, nodata: true };

// ---------------- 自選清單 ----------------
function renderWatch() {
  const s = ST.sum, cs = codes();
  $("#p-watch>header b").textContent = `${ST.mk}自選 · ${cs.length}`;
  $("#wl").innerHTML = (cs.length ? "" : `<div class="empty">還沒有${ST.mk}自選股<br>用上方搜尋加入</div>`) + cs.map((c) => {
    const q = s.stocks[c] || info(c);
    if (q.nodata || !q.spark) return `<div class="wr${c === ST.code ? " on" : ""}" data-c="${esc(c)}"><div><div class="c">${esc(c)}</div><div class="n">${esc(q.name)}</div></div>
      <span></span><div class="p num">${q.close != null ? `<div>${px(q.close)}</div><div class="${cls(q.pct)}">${pct(q.pct)}</div>` : `<div class="fl">無資料</div>`}</div>
      <div class="f">${isPending(c) ? `<span class="tag cy">雲端更新中</span>` : ""}</div></div>`;
    const f = q.forecasts?.champion || {};
    return `<div class="wr${c === ST.code ? " on" : ""}" data-c="${esc(c)}">
      <div><div class="c">${esc(c)}</div><div class="n">${esc(q.name)}</div></div>
      <canvas data-sp="${esc(c)}"></canvas>
      <div class="p num"><div>${px(q.close)}</div><div class="${cls(q.pct)}">${pct(q.pct)}</div></div>
      <div class="f">${dirTag(f.dir5, "5日")}${dirTag(f.dir20, "20日")}${f.high_vol ? `<span class="tag am">高波動</span>` : ""}</div></div>`;
  }).join("");
  document.querySelectorAll("[data-sp]").forEach((el) => {
    const q = s.stocks[el.dataset.sp]; if (q?.spark) sparkline(el, q.spark, q.pct >= 0 ? C.up : C.dn);
  });
  document.querySelectorAll(".wr").forEach((el) => (el.onclick = () => select(el.dataset.c)));
}

// ---------------- 個股主卡 ----------------
function segModels() {
  return `<div class="seg">${MODELS.map((m) => `<button data-m="${m}" class="${m === ST.model ? "on" : ""}">${mname(m)}</button>`).join("")}</div>`;
}
function watchBtn(c) {
  return inWatch(c) ? `<button class="btn ghost" data-rm="${esc(c)}">${isPending(c) ? "雲端更新中 · " : "★ 自選中 · "}移除</button>`
                    : `<button class="btn" data-add="${esc(c)}">＋ 加入自選</button>`;
}
function bindWatchBtns(root) {
  root.querySelectorAll("[data-add]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); addStock(b.dataset.add); }));
  root.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); removeStock(b.dataset.rm); }));
}
function renderHero(d) {
  const f = d.forecasts?.[ST.model] || d.forecasts?.champion;
  if (!f) { $("#hero").innerHTML = `<div class="row"><b>${esc(d.code)} ${esc(d.name)}</b><span class="sp"></span>${watchBtn(d.code)}</div><div class="empty">尚無預測</div>`; bindWatchBtns($("#hero")); return; }
  const r5 = (f.p5 / f.close - 1) * 100, r20 = (f.p20 / f.close - 1) * 100;
  const st5 = d.states?.["5"], st20 = d.states?.["20"];
  const used = (h) => (ST.model === "champion" ? f[`model${h}`] || d.states?.[h]?.champion : ST.model);
  const met = (h) => d.states?.[h]?.metrics?.[used(h)] || {};
  $("#hero").innerHTML = `
    <div class="row" style="margin-bottom:8px"><span class="sub">預測模型</span>${segModels()}<span class="sp"></span>
      ${f.high_vol ? `<span class="tag am">高波動 · 區間加寬</span>` : ""}${watchBtn(d.code)}</div>
    <div class="hero"><div class="top2">
      <div><div class="nm">${esc(d.code)} · ${esc(d.name)} <span class="tag ${d.tw ? "vi" : "cy"}">${d.tw ? "台股" : "美股"}</span></div>
        <div class="px num ${cls(d.chg)}">${px(d.close)}</div>
        <div class="ch num ${cls(d.chg)}">${arrow(d.chg)} ${sg(d.chg, pd(Math.abs(d.close)))}　${pct(d.pct)}　<span class="fl">${esc(d.date)} 收盤</span></div></div>
      <div class="sp"></div><canvas id="hsp" style="width:220px;height:52px;max-width:100%"></canvas></div>
      <div class="kg">
        <div class="kc"><i>5 日目標 · ${esc(d.dates?.["5"])}</i><b class="num ${cls(r5)}">${px(f.p5)}</b><s>${pct(r5)} · ${px(f.lo5)}～${px(f.hi5)}</s></div>
        <div class="kc"><i>20 日目標 · ${esc(d.dates?.["20"])}</i><b class="num ${cls(r20)}">${px(f.p20)}</b><s>${pct(r20)} · ${px(f.lo20)}～${px(f.hi20)}</s></div>
        <div class="kc"><i>方向判斷 5D / 20D</i><b>${dirTag(f.dir5)} ${dirTag(f.dir20)}</b><s>使用：${mname(used("5"))} / ${mname(used("20"))}</s></div>
        <div class="kc"><i>方向命中 5D / 20D</i><b class="num">${p100(met("5").dir)} <span class="fl">/</span> ${p100(met("20").dir)}</b><s>回測 ${met("5").n ?? "—"} 次 · 訓練 ${nf(st5?.n_train, 0)} 筆</s></div>
      </div><div class="why">${why(d, f, r5, r20, used)}</div></div>`;
  const sp = ST.sum.stocks[d.code]?.spark || arr(d.figs?.k3?.data?.find((t) => t.type === "candlestick")?.close).slice(-30);
  if (sp?.length) sparkline($("#hsp"), sp, d.chg >= 0 ? C.up : C.dn);
  bindWatchBtns($("#hero"));
  document.querySelectorAll("#hero [data-m]").forEach((b) => (b.onclick = () => { ST.model = b.dataset.m; LS.set("model", ST.model); renderDetail(); }));
}

function why(d, f, r5, r20, used) {             // 一句話解讀，全部由現有資料組成
  const dw = (x) => (x > 0 ? "<b class='up'>看漲</b>" : x < 0 ? "<b class='dn'>看跌</b>" : "<b class='fl'>方向不明</b>");
  const mk = ST.sum.market?.[d.tw ? "台股" : "美股"];
  const sig = (d.signals || []).filter((s) => s.w).sort((a, b) => Math.abs(b.w) - Math.abs(a.w))[0];
  const inst = d.chips?.inst?.find((x) => x.g === "外資");
  const parts = [`${mname(used("5"))}預估 5 日 <b class="${cls(r5)}">${pct(r5, 1)}</b>（${dw(f.dir5)}）、20 日 <b class="${cls(r20)}">${pct(r20, 1)}</b>（${dw(f.dir20)}）`];
  if (sig) parts.push(`最強訊號「${esc(sig.name)}」${sig.dir > 0 ? "偏多" : "偏空"}`);
  if (inst && inst.streak) parts.push(`外資${inst.streak > 0 ? "連買" : "連賣"} ${Math.abs(inst.streak)} 天`);
  if (mk) parts.push(`${d.tw ? "台股" : "美股"}大盤${esc(mk.label)}${mk.high_vol ? "且高波動，區間已加寬" : ""}`);
  return parts.join("；") + "。";
}

// ---------------- 預測區間圖 ----------------
function renderCone(d) {
  const el = $("#cone"), [g, w, h] = canvas(el);
  const rngs = [["k3", "3 個月"], ["k6", "6 個月"], ["k12", "1 年"]].filter(([k]) => d.figs?.[k]);
  const key = d.figs?.[ST.rng] ? ST.rng : "k3";
  $("#conebar").innerHTML = `<div class="seg">${rngs.map(([k, t]) => `<button data-rg="${k}" class="${k === key ? "on" : ""}">${t}</button>`).join("")}</div>
    <span class="sp"></span><span class="sub">${d.lite ? "精簡資料只有 3 個月" : "日 K · 未來 20 個交易日"}</span>`;
  document.querySelectorAll("#conebar [data-rg]").forEach((b) => (b.onclick = () => { ST.rng = b.dataset.rg; LS.set("term_rng", ST.rng); renderCone(d); }));
  const k = d.figs?.[key]?.data || [], cd = k.find((t) => t.type === "candlestick");
  if (!cd) { g.fillStyle = C.dim; g.fillText("無 K 線資料", 10, 20); return; }
  const O = arr(cd.open), H = arr(cd.high), L = arr(cd.low), Cl = arr(cd.close), X = cd.x || [];
  const ma = {}; k.filter((t) => /^MA\d+$/.test(t.name || "") && (t.yaxis || "y") === "y").forEach((t) => (ma[t.name] = arr(t.y)));
  const f = d.forecasts?.[ST.model] || d.forecasts?.champion;
  const n = Math.min(w < 520 ? (key === "k3" ? 30 : key === "k6" ? 60 : 120) : 250, Cl.length), off = Cl.length - n, F = 20;
  const pad = { l: 6, r: 62, t: 14, b: 20 }, W = w - pad.l - pad.r, Hh = h - pad.t - pad.b;
  let lo = Math.min(...L.slice(off)), hi = Math.max(...H.slice(off));
  if (f) { lo = Math.min(lo, f.lo20, f.lo5); hi = Math.max(hi, f.hi20, f.hi5); }
  if (d.support) lo = Math.min(lo, d.support); if (d.resistance) hi = Math.max(hi, d.resistance);
  const sp = (hi - lo) * 0.04; lo -= sp; hi += sp;
  const tot = n + F, bw = W / tot;
  const xA = (i) => pad.l + (i + 0.5) * bw, yA = (v) => pad.t + (hi - v) / (hi - lo) * Hh;

  // 格線、價格刻度
  g.strokeStyle = C.grid; g.lineWidth = 1; g.fillStyle = C.dim; g.textAlign = "left";
  for (let i = 0; i <= 5; i++) {
    const v = lo + (hi - lo) * i / 5, y = Math.round(yA(v)) + .5;
    g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke();
    g.fillText(px(v), w - pad.r + 6, y + 3);
  }
  // 未來區塊底色
  const x0 = pad.l + n * bw;
  const fg = g.createLinearGradient(x0, 0, w - pad.r, 0); fg.addColorStop(0, "rgba(53,211,255,.06)"); fg.addColorStop(1, "rgba(53,211,255,0)");
  g.fillStyle = fg; g.fillRect(x0, pad.t, w - pad.r - x0, Hh);
  g.strokeStyle = "rgba(53,211,255,.45)"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0, pad.t); g.lineTo(x0, h - pad.b); g.stroke(); g.setLineDash([]);

  // 支撐／壓力
  const hline = (v, col, lab) => { if (!v) return; const y = yA(v); g.strokeStyle = col; g.globalAlpha = .7; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(pad.l, y); g.lineTo(w - pad.r, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = col; g.fillText(`${lab} ${px(v)}`, pad.l + 4, y - 4); };
  hline(d.resistance, C.up, "壓力"); hline(d.support, C.dn, "支撐");

  // 均線
  const mc = { MA5: C.am, MA20: C.bl, MA60: C.vi };
  for (const [nm, ys] of Object.entries(ma)) {
    g.strokeStyle = mc[nm] || C.dim; g.lineWidth = 1; g.globalAlpha = .8; g.beginPath(); let st = false;
    for (let i = 0; i < n; i++) { const v = ys[off + i]; if (v == null || isNaN(v)) continue; const p = [xA(i), yA(v)]; st ? g.lineTo(...p) : g.moveTo(...p); st = true; }
    g.stroke(); g.globalAlpha = 1;
  }
  // K 棒
  for (let i = 0; i < n; i++) {
    const j = off + i, o = O[j], c = Cl[j], col = c >= o ? C.up : C.dn, x = xA(i);
    if (bw < 2.2) { g.strokeStyle = col; g.beginPath(); g.moveTo(x, yA(H[j])); g.lineTo(x, yA(L[j])); g.stroke(); continue; }
    g.strokeStyle = col; g.fillStyle = col; g.beginPath(); g.moveTo(x, yA(H[j])); g.lineTo(x, yA(L[j])); g.stroke();
    const y1 = yA(Math.max(o, c)), y2 = yA(Math.min(o, c)), bwid = Math.max(1, bw * .62);
    g.fillRect(x - bwid / 2, y1, bwid, Math.max(1, y2 - y1));
  }
  // 日期
  g.fillStyle = C.dim; g.textAlign = "center";
  for (let i = 4; i < n; i += Math.max(10, Math.round(n / 4))) g.fillText(String(X[off + i] || "").slice(5), xA(i), h - 5);
  if (bw * 15 > 70) g.fillText(`+5 ${d.dates?.["5"] || ""}`, xA(n + 4), h - 5); g.fillText(`+20 ${d.dates?.["20"] || ""}`, xA(n + 19) - 14, h - 5);

  if (!f) return;
  const c0 = f.close, xs = (t) => xA(n - 1 + t);
  const mid = (t) => c0 + (f.p20 - c0) * t / F, half = (t) => (f.hi20 - f.lo20) / 2 * Math.sqrt(t / F);
  // 區間扇形
  const cg = g.createLinearGradient(xs(0), 0, xs(F), 0); cg.addColorStop(0, "rgba(53,211,255,.22)"); cg.addColorStop(1, "rgba(53,211,255,.05)");
  g.beginPath(); for (let t = 0; t <= F; t++) g.lineTo(xs(t), yA(mid(t) + half(t))); for (let t = F; t >= 0; t--) g.lineTo(xs(t), yA(mid(t) - half(t)));
  g.closePath(); g.fillStyle = cg; g.fill();
  // 示意路徑（依區間寬度隨機產生，固定種子）
  const r = rng(hash(d.code + ST.model)), sd = (f.hi20 - f.lo20) / 2 / 1.28;
  for (let p = 0; p < 48; p++) {
    let W_ = 0; const ys = [c0];
    for (let t = 1; t <= F; t++) { W_ += gauss(r); ys.push(mid(t) + W_ / Math.sqrt(F) * sd); }
    const end = ys[F], col = end >= c0 ? C.up : C.dn;
    g.strokeStyle = col; g.globalAlpha = .16 + .1 * r(); g.lineWidth = 1; g.beginPath();
    ys.forEach((y, t) => (t ? g.lineTo(xs(t), yA(y)) : g.moveTo(xs(t), yA(y)))); g.stroke();
  }
  g.globalAlpha = 1;
  // 5 日區間
  g.strokeStyle = C.am; g.setLineDash([2, 3]); g.lineWidth = 1;
  [f.lo5, f.hi5].forEach((v) => { g.beginPath(); g.moveTo(xs(0), yA(c0)); g.lineTo(xs(5), yA(v)); g.stroke(); }); g.setLineDash([]);
  // 中線
  g.strokeStyle = "#fff"; g.lineWidth = 1.6; g.shadowColor = C.cy; g.shadowBlur = 8;
  g.beginPath(); g.moveTo(xs(0), yA(c0)); g.lineTo(xs(F), yA(f.p20)); g.stroke(); g.shadowBlur = 0;
  // 目標點
  const dot = (t, v, col, lab) => { const x = xs(t), y = yA(v); g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10;
    g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.shadowBlur = 0; g.textAlign = "left"; g.font = "bold 10px ui-monospace,Menlo,monospace";
    const tw = g.measureText(lab).width; const lx = Math.min(x + 6, w - pad.r - tw - 2);
    g.fillStyle = "rgba(4,7,12,.85)"; g.fillRect(lx - 2, y - 15, tw + 4, 13); g.fillStyle = col; g.fillText(lab, lx, y - 5);
    g.font = "10px ui-monospace,Menlo,monospace"; };
  dot(5, f.p5, C.am, `5D ${px(f.p5)}`); dot(F, f.p20, C.cy, `20D ${px(f.p20)}`);
  // 現價標籤
  const yc = yA(c0); g.fillStyle = c0 >= Cl[Cl.length - 2] ? C.up : C.dn; g.fillRect(w - pad.r + 2, yc - 7, pad.r - 4, 14);
  g.fillStyle = "#000"; g.textAlign = "left"; g.fillText(px(c0), w - pad.r + 5, yc + 3.5);

  $("#conelg").innerHTML = `<span style="--c:#fff">中位預估</span><span style="--c:${C.cy}">20 日區間</span><span style="--c:${C.am}">5 日區間</span>
    <span style="--c:${C.up}">示意路徑（收高）</span><span style="--c:${C.dn}">示意路徑（收低）</span>${Object.keys(ma).map((m) => `<span style="--c:${mc[m]}">${m}</span>`).join("")}`;
}

// ---------------- 判斷依據 ----------------
function renderTrace(d) {
  const sigs = d.signals || [];
  const lines = sigs.map((s) => `<div><span class="k">${esc(s.kind)}</span><span class="${cls(s.dir)}">${arrow(s.dir)}</span><span>${esc(s.name)}</span>
    <span class="w num ${cls(s.w)}">${s.w ? sg(s.w, 2) : "×0"}</span><span class="note">${esc(s.note)}</span></div>`).join("");
  const imp = d.states?.["5"]?.importance || [], mx = Math.max(...imp.map((x) => x.w), 1e-9);
  const ims = imp.map((x) => `<div class="imp"><span>${esc(x.name)}</span><div class="bar"><u style="width:${x.w / mx * 100}%;background:${x.sign > 0 ? C.up : C.dn}"></u></div>
    <span class="num ${x.sign > 0 ? "up" : "dn"}">${x.sign > 0 ? "正向" : "反向"}</span></div>`).join("");
  $("#trace").innerHTML = `<div class="sub">技術型態訊號（w＝個股校正後權重）</div><div class="log">${lines || `<div class="fl">今日無明顯型態訊號</div>`}</div>
    ${ims ? `<hr><div class="sub" style="margin-bottom:3px">機器學習 · 5 日最重要特徵</div>${ims}` : ""}`;
}

// ---------------- 模型績效 ----------------
function renderEdge(d) {
  let h = "";
  for (const hz of ["5", "20"]) {
    const st = d.states?.[hz]; if (!st?.metrics) continue;
    const ms = ["rule", "calib", "ml"].filter((m) => st.metrics[m]);
    const naive = st.metrics[ms[0]]?.naive;
    h += `<div class="row" style="margin:${hz === "20" ? "10px" : 0} 0 4px"><b>${hz} 日</b><span class="sub">誤差 ≤5% 比例 · 白線＝「股價不動」基準 ${p100(naive)}</span></div>
      <div class="ed"><span class="hd">模型</span><span class="hd">準確率</span><span class="hd">方向</span><span class="hd">IC</span>
      ${ms.map((m) => { const x = st.metrics[m], ch = m === st.champion;
        return `<span class="${ch ? "ch" : ""}">${ch ? "<b>★</b>" : ""}${mname(m)}</span>
        <div class="bar"><u style="width:${(x.ok5 || 0) * 100}%;background:${ch ? C.am : x.ok5 >= naive ? C.cy : C.dim}"></u><em style="left:${(naive || 0) * 100}%"></em></div>
        <span class="num">${p100(x.dir)}</span><span class="num ${cls(x.ic)}">${x.ic == null ? "—" : nf(x.ic, 2)}</span>`; }).join("")}</div>`;
  }
  const live = d.review?.champion?.live || [];
  if (live.length) h += `<hr><div class="sub" style="margin-bottom:3px">上線後實際紀錄（最佳模型 · ${d.review.champion.live_n} 筆）</div>
    ${live.map((r) => `<div class="row" style="font-size:10.5px"><b>${esc(r["週期"])}</b><span class="fl">已驗證 ${r["已驗證"]}</span><span class="sp"></span>
      準確 <b class="num">${p100(r["落差≤5%"])}</b> 方向 <b class="num">${r["方向判斷次數"] ? p100(r["方向命中"]) : "—"}</b></div>`).join("")}`;
  $("#edge").innerHTML = h || `<div class="empty">尚無回測</div>`;
}

// ---------------- 籌碼 ----------------
function renderChips(d) {
  const ch = d.chips || {};
  if (!ch.inst) {
    const s = d.stats || {};
    $("#chips").innerHTML = `<div class="sub" style="margin-bottom:6px">${d.tw ? "尚無法人資料" : "美股無三大法人資料 · 改看量能與乖離"}</div>
      <div class="mg"><div class="kc"><i>量比（對 5 日均量）</i><b class="num ${s.vr > 1.5 ? "am" : ""}">${nf(s.vr, 2)}×</b></div>
      <div class="kc"><i>MA20 乖離</i><b class="num ${cls(s.bias20)}">${pct(s.bias20)}</b></div>
      <div class="kc"><i>MA60 乖離</i><b class="num ${cls(s.bias60)}">${pct(s.bias60)}</b></div></div>`;
    return;
  }
  const mx = Math.max(...ch.inst.map((x) => Math.abs(x.s5)), 1);
  const rows = ch.inst.map((x) => { const w = Math.abs(x.s5) / mx * 50;
    return `<span>${esc(x.g)}</span><div class="mid"><u style="${x.s5 >= 0 ? `left:50%` : `right:50%`};width:${w}%;background:${x.s5 >= 0 ? C.up : C.dn}"></u></div>
      <span class="num ${cls(x.v)}" style="text-align:right">${sg(x.v, 0)}</span><span class="num ${cls(x.streak)}" style="text-align:right">${x.streak > 0 ? "連買" : x.streak < 0 ? "連賣" : ""}${Math.abs(x.streak) || "—"}</span>`; }).join("");
  const m = ch.margin || {};
  $("#chips").innerHTML = `<div class="row sub" style="margin-bottom:4px">三大法人（張）· ${esc(ch.inst_date)}<span class="sp"></span>條＝5 日累計</div>
    <div class="ins"><span class="sub">法人</span><span class="sub">5 日</span><span class="sub" style="text-align:right">當日</span><span class="sub" style="text-align:right">連續</span>${rows}</div>
    <canvas class="cv" id="instc"></canvas>
    <div class="mg"><div class="kc"><i>融資餘額</i><b class="num">${nf(m["融資餘額"], 0)}</b><s class="${cls(m["融資增減"])}">${sg(m["融資增減"], 0)}</s></div>
    <div class="kc"><i>融券餘額</i><b class="num">${nf(m["融券餘額"], 0)}</b><s class="${cls(m["融券增減"])}">${sg(m["融券增減"], 0)}</s></div>
    <div class="kc"><i>券資比</i><b class="num">${nf(m["券資比%"], 2)}%</b><s>使用率 ${nf(m["融資使用率%"], 2)}%</s></div></div>`;
  // 近 60 日法人買賣超柱狀
  const tr = d.figs?.inst?.data || []; if (!tr.length) return;
  const el = $("#instc"), [g, w, h] = canvas(el), cols = { "外資": C.bl, "投信": C.am, "自營商": C.vi };
  const ser = tr.map((t) => ({ n: t.name, y: arr(t.y) })), N = ser[0].y.length;
  let pos = Array(N).fill(0), neg = Array(N).fill(0);
  ser.forEach((s) => s.y.forEach((v, i) => (v >= 0 ? (pos[i] += v) : (neg[i] += v))));
  const top = Math.max(...pos, 1), bot = Math.min(...neg, -1), z = h * top / (top - bot), k = h / (top - bot), bw = w / N;
  pos = Array(N).fill(0); neg = Array(N).fill(0);
  ser.forEach((s) => { g.fillStyle = cols[s.n] || C.dim; s.y.forEach((v, i) => {
    const hgt = Math.abs(v) * k; if (v >= 0) { g.fillRect(i * bw + .5, z - pos[i] - hgt, bw - 1, hgt); pos[i] += hgt; }
    else { g.fillRect(i * bw + .5, z + neg[i], bw - 1, hgt); neg[i] += hgt; } }); });
  g.fillStyle = C.dim2; g.fillRect(0, z, w, 1);
  el.insertAdjacentHTML("beforebegin", `<div class="lg" style="margin-top:8px"><span class="fl">近 60 日法人買賣超</span>${Object.entries(cols).map(([n, c]) => `<span style="--c:${c}">${n}</span>`).join("")}</div>`);
}

// ---------------- 大盤 ----------------
function renderRegime() {
  const mk = Object.fromEntries(Object.entries(ST.sum.market || {}).filter(([k]) => k === ST.mk));
  $("#regime").innerHTML = Object.entries(mk).map(([nm, m]) => `<div class="rg">
    <div class="row"><b>${nm}</b><span class="tag ${cls(m.regime)}">${esc(m.label)}</span>${m.high_vol ? `<span class="tag am">高波動</span>` : ""}<span class="sp"></span><span class="sub">${esc(m.date)}</span></div>
    <div class="gauge"><u style="left:${(Math.max(-1, Math.min(1, m.regime)) + 1) * 50}%"></u></div>
    <div class="lr"><span>空頭 -1</span><span class="num">${sg(m.regime, 2)}</span><span>多頭 +1</span></div>
    <div class="mini" style="margin-top:5px"><div><i>月 RSI6</i><b class="num">${nf(m.mrsi6, 1)}</b></div><div><i>週 RSI6</i><b class="num">${nf(m.wrsi6, 1)}</b></div>
      <div><i>波動倍數</i><b class="num ${m.vol_ratio > 1.5 ? "am" : ""}">${nf(m.vol_ratio, 2)}×</b></div><div><i>VIX</i><b class="num">${nf(m.vix, 1)}</b></div></div>
    ${(m.notes || []).map((n) => `<div class="notes">⚠ ${esc(n)}</div>`).join("")}
    ${(m.chips || []).map((c) => `<div class="chip"><span>${esc(c.name)}</span><b class="num ${cls(c.dir)}">${esc(c.value)}</b><s>${esc(c.sub)} · ${esc(c.date)}</s></div>`).join("")}
  </div>`).join("") || `<div class="empty">無大盤資料</div>`;
}

// ---------------- 排行 ----------------
function renderRank() {
  const rk = ST.sum.rank || {}, mk = rk[ST.mk];
  if (!mk) { $("#rank").innerHTML = `<div class="empty">尚無排行</div>`; return; }
  const rows = mk.lists[`champion_${ST.rkH}`] || [];
  const lo = Math.min(...rows.map((r) => (r.lo / r.close - 1) * 100), -1), hi = Math.max(...rows.map((r) => (r.hi / r.close - 1) * 100), 1);
  const X = (v) => (v - lo) / (hi - lo) * 100;
  $("#rank").innerHTML = `<div class="row" style="margin-bottom:6px">
      <b>${ST.mk}</b>
      <div class="seg">${["5", "20"].map((k) => `<button data-h="${k}" class="${k === ST.rkH ? "on" : ""}">${k} 日</button>`).join("")}</div>
      <span class="sp"></span><span class="sub">最佳模型 · 股票池 ${mk.valid}/${mk.pool} · ${esc(mk.date)}</span></div>
    <div class="rk"><span class="hd">#</span><span class="hd">股票</span><span class="hd">預估區間（線）與中位（點）</span><span class="hd c4">預估 / 現價</span><span class="hd">方向命中</span>
    ${rows.map((r, i) => `<span class="fl num">${i + 1}</span><span class="nm" data-go="${esc(r.code)}">${inWatch(r.code) ? `<span class="am">★</span>` : ""}<b>${esc(r.code)}</b> ${esc(r.name)}</span>
      <div class="rng"><u style="left:${X((r.lo / r.close - 1) * 100)}%;right:${100 - X((r.hi / r.close - 1) * 100)}%"></u>
        <em style="left:${X(0)}%;background:${C.dim}"></em><em style="left:${X(r.ret)}%;background:${C.up};box-shadow:0 0 6px ${C.up}"></em></div>
      <span class="num c4"><b class="${cls(r.ret)}">${pct(r.ret, 1)}</b> <span class="fl">${px(r.close)}</span></span>
      <span class="num ${r.dirhit >= .55 ? "cy" : "fl"}">${p100(r.dirhit)}</span>`).join("")}</div>`;
  document.querySelectorAll("#rank [data-h]").forEach((b) => (b.onclick = () => { ST.rkH = b.dataset.h; renderRank(); }));
  document.querySelectorAll("#rank [data-go]").forEach((b) => (b.onclick = () => select(b.dataset.go, true)));
}

// ---------------- 失準原因 ----------------
function renderCauses(d) {
  const ch = d.review?.champion;
  if (!ch?.causes?.length) { $("#causes").innerHTML = `<div class="empty">${d.lite ? "完整檢討需加入自選<br>（雲端更新後產生）" : "尚無失準紀錄"}</div>`; return; }
  const H = ST.czH, mx = Math.max(...ch.causes.map((c) => c[H] || 0), 1);
  const fails = (ch.fails || []).filter((f) => f.h === H).slice(0, 4);
  $("#causes").innerHTML = `<div class="row" style="margin-bottom:6px"><div class="seg">${["5 日", "20 日"].map((k) => `<button data-cz="${k}" class="${k === H ? "on" : ""}">${k}</button>`).join("")}</div>
      <span class="sp"></span><span class="sub">誤差 >5% 的主因</span></div>
    <div class="cz">${ch.causes.map((c) => `<span>${esc(c.cause)}</span><div class="bar"><u style="width:${(c[H] || 0) / mx * 100}%;background:${C.am}"></u></div><span class="num" style="text-align:right">${c[H] || 0}</span>`).join("")}</div>
    ${d.review?.report_html ? `<button class="btn" id="rpt" style="margin-top:8px;width:100%">📝 完整檢討報告</button>` : ""}
    <hr><div class="sub">最近失準</div>
    ${fails.map((f) => `<div class="fx"><b>${esc(f.date)}</b> <span class="${cls(f.err)} num">${pct(f.err * 100, 1)}</span> · ${esc(f.cause)}<s>${esc(f.detail)}</s></div>`).join("") || `<div class="fl">—</div>`}`;
  document.querySelectorAll("#causes [data-cz]").forEach((b) => (b.onclick = () => { ST.czH = b.dataset.cz; renderCauses(d); }));
  const rb = $("#rpt"); if (rb) rb.onclick = () => openReport(d);
}

// ---------------- 價格位置 ----------------
function renderRange(d) {
  const blk = (lab, o) => { if (!o) return ""; const p = (d.close - o.low) / (o.high - o.low || 1) * 100;
    return `<div style="margin-bottom:8px"><div class="row"><b>${lab}</b><span class="sp"></span><span class="sub">距高 <span class="${cls(o.from_high)}">${pct(o.from_high, 1)}</span></span></div>
      <div class="pos"><u style="left:${Math.max(0, Math.min(100, p))}%"></u></div>
      <div class="lr"><span>低 ${px(o.low)} · ${esc(o.low_date)}</span><span>高 ${px(o.high)} · ${esc(o.high_date)}</span></div></div>`; };
  const s = d.stats || {}, b = (n) => { const v = s[`bias${n}`];
    return `<div><i>MA${n} 乖離</i><b class="num ${cls(v)}">${pct(v, 1)}</b><div class="mid" style="margin-top:3px"><u style="${v >= 0 ? "left:50%" : "right:50%"};width:${Math.min(50, Math.abs(v || 0) * 2.5)}%;background:${v >= 0 ? C.up : C.dn}"></u></div></div>`; };
  $("#range").innerHTML = blk("52 週", d.hl?.["52w"]) + blk("上市以來", d.hl?.all) +
    `<div class="mini" style="grid-template-columns:repeat(3,1fr);gap:8px">${b(5)}${b(20)}${b(60)}</div>
     <div class="row" style="margin-top:8px;font-size:10.5px"><span class="fl">量比</span><b class="num ${s.vr > 1.5 ? "am" : ""}">${nf(s.vr, 2)}×</b><span class="sp"></span><span class="fl">資料起始 ${esc(d.hl?.first)}</span></div>`;
}

// ---------------- 設定 ----------------
function openSettings() {
  const s = ST.sum, gh = s.repo ? `https://github.com/${s.repo}` : "";
  const row = (k, v = "", { sub = "", attrs = "", link = "", on = false } = {}) => {
    const tag = link ? "a" : attrs ? "button" : "div";
    return `<${tag} class="st${on ? " on" : ""}${link || attrs ? " act" : ""}" ${link ? `href="${link}" target="_blank" rel="noopener"` : ""} ${attrs}>
      <span><b>${k}</b>${sub ? `<s>${sub}</s>` : ""}</span><span class="v">${v}</span>${link || attrs ? `<i>›</i>` : ""}</${tag}>`; };
  const sec = (t, rows, note = "") => `<div class="sth">${t}</div><div class="stg">${rows.join("")}</div>${note ? `<div class="stn">${note}</div>` : ""}`;
  const lists = Object.keys(s.lists || {});
  const ov = modal(`<header><b>設定</b><i><button class="btn ghost" data-x>完成</button></i></header><div class="pb rpt stbox">
    ${lists.length > 1 ? sec("這台裝置的自選股清單", lists.map((n) => row(esc(n), n === wlName() ? "<span class='cy'>✓</span>" : "", { sub: `${s.lists[n].length} 檔`, attrs: `data-wl="${esc(n)}"` })),
      "每台裝置各自記住自己的選擇。") : ""}
    ${sec("預設預測模型", MODELS.map((m) => row(mname(m), m === ST.model ? "<span class='cy'>✓</span>" : "",
      { attrs: `data-model="${m}"`, sub: m === "champion" ? "每檔 5 日、20 日各自採用最近 250 日最準的模型" : "" })))}
    ${sec("資料更新", [row("最後更新", esc(s.updated)),
      row("自動更新時間", "", { sub: "週一～五 16:30（台股收盤、法人公布後）<br>週二～六 06:30（美股收盤後）" }),
      gh ? row("立即更新", "", { link: `${gh}/actions/workflows/daily.yml`, sub: "開啟 GitHub，按「Run workflow」" }) : ""], "自動更新由 GitHub 雲端執行，不需要你的電腦開著。")}
    ${sec("自選股管理", [row("GitHub 連線", GH.token() ? "<span class='dn'>已設定 ✓</span>" : "<span class='fl'>未設定</span>",
        { attrs: 'data-act="token"', sub: "設定後即可用搜尋「＋」新增、在個股主卡移除" }),
      gh ? row("在 GitHub 直接編輯清單", "", { link: `${gh}/edit/main/config.json`, sub: "可建立／重新命名多組清單" }) : ""],
      "權杖只存在這台裝置的瀏覽器，每台裝置第一次使用時設定一次（與舊版共用）。")}
    ${sec("關於", [row("版本", "每日快照版 · 終端機介面"), row("舊版介面", "", { link: "classic.html", sub: "原本的 iOS 風格介面，含歷史走勢、多清單切換" }),
      row("資料來源", "Yahoo Finance、FinMind")], "<span class='am'>⚠ 所有預測為統計推估，不構成投資建議。</span>")}
  </div>`);
  ov.querySelector(".dlg").classList.add("wide");
  ov.querySelector("[data-x]").onclick = closeModal;
  ov.querySelectorAll("[data-wl]").forEach((b) => (b.onclick = () => { LS.set("wl", b.dataset.wl); closeModal(); renderMarket(); select(firstCode()); openSettings(); }));
  ov.querySelectorAll("[data-model]").forEach((b) => (b.onclick = () => { ST.model = b.dataset.model; LS.set("model", ST.model); renderDetail(); openSettings(); }));
  const tk = ov.querySelector('[data-act="token"]');
  if (tk) tk.onclick = () => (GH.token() ? tokenMenu() : openToken(openSettings));
}
function tokenMenu() {
  const ov = modal(`<header><b>GitHub 連線</b></header><div class="pb"><div class="msg">這台裝置已設定權杖。</div>
    <div class="row" style="margin-top:12px"><button class="btn danger" data-clr>移除這台裝置的連線</button><span class="sp"></span>
    <button class="btn ghost" data-new>重新設定</button><button class="btn ghost" data-x>返回</button></div></div>`);
  ov.querySelector("[data-x]").onclick = openSettings;
  ov.querySelector("[data-new]").onclick = () => openToken(openSettings);
  ov.querySelector("[data-clr]").onclick = () => { LS.set("gh_token", ""); toast("已移除連線"); openSettings(); };
}

// ---------------- 檢討報告 ----------------
function openReport(d) {
  const ov = modal(`<header><b>${esc(d.code)} ${esc(d.name)} · 預測檢討報告</b><i><button class="btn ghost" data-x>關閉</button></i></header>
    <div class="pb rpt">${d.review.report_html}</div>
    <div class="pb row" style="border-top:1px solid var(--bd)"><span class="sp"></span><button class="btn" data-dl>下載完整報告（HTML）</button></div>`);
  ov.querySelector(".dlg").classList.add("wide");
  ov.querySelector("[data-x]").onclick = closeModal;
  ov.querySelector("[data-dl]").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([d.review.report_full], { type: "text/html" }));
    a.download = `${d.code}_預測檢討_${ST.sum.updated.slice(0, 10)}.html`;
    document.body.appendChild(a); a.click(); a.remove();
  };
}

// ---------------- 訊號雷達 ----------------
const PAL = ["#4f8cff", "#ff3b5c", "#ffc53d", "#1fe08f", "#a78bfa", "#35d3ff", "#f472b6", "#fb923c"];
const colOf = (s) => PAL[Math.abs(hash(s)) % PAL.length];
function renderRadar() {
  const box = $("#radar"); if (!box) return;
  const S = 300, c = S / 2, R = 128;
  const pts = codes().map((cd) => { const q = ST.sum.stocks[cd], f = q?.forecasts?.champion; if (!f?.close) return null;
    const r5 = (f.p5 / f.close - 1) * 100, r20 = (f.p20 / f.close - 1) * 100;
    const base = r5 >= 0 && r20 >= 0 ? -45 : r5 < 0 && r20 >= 0 ? -135 : r5 < 0 ? 135 : 45, jit = (Math.abs(hash(cd)) % 60) - 30;
    const a = (base + jit) * Math.PI / 180, rr = R * (.16 + .8 * (1 - Math.min(Math.abs(r20) / 12, 1)));
    return { cd, q, r5, r20, x: c + rr * Math.cos(a), y: c + rr * Math.sin(a), rr }; }).filter(Boolean);
  const best = pts.slice().sort((a, b) => a.rr - b.rr)[0];
  box.innerHTML = `<svg viewBox="0 0 ${S} ${S}">
    ${[1, .66, .33].map((k) => `<circle cx="${c}" cy="${c}" r="${R * k}" fill="none" stroke="#1a2838"/>`).join("")}
    <line x1="${c - R}" y1="${c}" x2="${c + R}" y2="${c}" stroke="#16222f"/><line x1="${c}" y1="${c - R}" x2="${c}" y2="${c + R}" stroke="#16222f"/>
    <g class="sweep"><path d="M${c},${c} L${c + R},${c} A${R},${R} 0 0,0 ${c + R * Math.cos(-.9)},${c + R * Math.sin(-.9)} Z" fill="${C.cy}" fill-opacity=".13"/>
      <line x1="${c}" y1="${c}" x2="${c + R}" y2="${c}" stroke="${C.cy}" stroke-width="1.5"/></g>
    <circle cx="${c}" cy="${c}" r="3" fill="${C.cy}"/>
    ${[["短多・長多", c + 74, 14], ["短空・長多", c - 74, 14], ["短空・長空", c - 74, S - 4], ["短多・長空", c + 74, S - 4]].map(([t, x, y]) =>
      `<text x="${x}" y="${y}" text-anchor="middle" font-size="10" fill="${C.dim}" font-family="ui-monospace,monospace">${t}</text>`).join("")}
    ${pts.map((p) => `<g class="rdot" data-c="${esc(p.cd)}"><title>${esc(p.cd)} ${esc(p.q.name)}：5日 ${pct(p.r5, 1)}、20日 ${pct(p.r20, 1)}</title>
      <circle cx="${p.x}" cy="${p.y}" r="${p.cd === ST.code ? 14 : 11}" fill="#04070c" stroke="${p.r20 >= 0 ? C.up : C.dn}" stroke-width="${p.cd === ST.code ? 2.5 : 1.2}"/>
      <circle cx="${p.x}" cy="${p.y}" r="8" fill="${colOf(p.cd)}" fill-opacity=".9"/>
      <text x="${p.x}" y="${p.y + 2.6}" text-anchor="middle" font-size="7" font-weight="700" fill="#04070c" font-family="ui-monospace,monospace">${esc(p.cd.slice(0, 4))}</text></g>`).join("")}
  </svg>`;
  box.querySelectorAll(".rdot").forEach((el) => (el.onclick = () => select(el.dataset.c, true)));
  $("#radF").innerHTML = best ? `<span>最強 <b class="cy">${esc(best.cd)} ${esc(best.q.name)}</b></span><span>${pts.length} 檔 · 越近中心＝20日幅度越大</span>` : "";
}

// ---------------- 排行快訊 ----------------
function renderFeed() {
  const mk = ST.sum.rank?.[ST.mk], m = ST.sum.market?.[ST.mk], items = [];
  (m?.notes || []).forEach((n) => items.push({ a: "盤", col: C.am, h: `${ST.mk}大盤 · ${m.label}`, t: m.date, x: `<span class="am">⚠ ${esc(n)}</span>`, m: `月 RSI6 ${nf(m.mrsi6, 1)} · 波動 ${nf(m.vol_ratio, 2)}×` }));
  const L5 = mk?.lists?.champion_5 || [], L20 = mk?.lists?.champion_20 || [];
  for (let i = 0; i < 6; i++) [[L5[i], "5"], [L20[i], "20"]].forEach(([r, hz]) => { if (!r) return;
    items.push({ c: r.code, a: r.code.slice(0, 4), col: colOf(r.code), h: `${hz}日排行 #${i + 1}${inWatch(r.code) ? " · ★自選" : ""}`, t: mk.date,
      x: `<b class="cy">${esc(r.code)} ${esc(r.name)}</b> 預估 ${hz} 日 <b class="${cls(r.ret)}">${pct(r.ret, 1)}</b>，區間 ${px(r.lo)}～${px(r.hi)}`,
      m: `方向命中 ${p100(r.dirhit)} · 現價 ${px(r.close)} · ${mname(r.model)}${r.high_vol ? " · 高波動" : ""}` }); });
  $("#feed").innerHTML = items.map((it) => `<div class="tw" ${it.c ? `data-c="${esc(it.c)}"` : ""}><span class="a" style="border-color:${it.col};color:${it.col}">${esc(it.a)}</span>
    <span class="h">${esc(it.h)}</span><span class="t">${esc(String(it.t || "").slice(5))}</span>
    <div class="x">${it.x}</div><div class="m">${esc(it.m)}</div></div>`).join("") || `<div class="empty">尚無排行</div>`;
  $("#feed").querySelectorAll("[data-c]").forEach((el) => (el.onclick = () => select(el.dataset.c, true)));
}

// ---------------- 流程 ----------------
function renderDetail() {
  const d = ST.det[ST.code]; if (!d) return;
  renderHero(d); renderCone(d); renderTrace(d); renderEdge(d); renderChips(d); renderCauses(d); renderRange(d); renderRadar();
}
async function select(c, scroll = false) {
  if (!c) { ["#hero", "#trace", "#edge", "#chips", "#causes", "#range"].forEach((k) => ($(k).innerHTML = "")); $("#conelg").innerHTML = "";
    canvas($("#cone")); $("#hero").innerHTML = `<div class="empty">用左上搜尋找股票</div>`; return; }
  if (!inMk(c)) { ST.mk = isTW(c) ? "台股" : "美股"; LS.set("term_mk", ST.mk); renderMarket(); }
  ST.code = c; history.replaceState(null, "", "#" + encodeURIComponent(c));
  document.querySelectorAll(".wr").forEach((el) => el.classList.toggle("on", el.dataset.c === c));
  const on = document.querySelector(`.wr[data-c="${CSS.escape(c)}"]`); on?.scrollIntoView({ block: "nearest", inline: "nearest" });
  $("#hero").innerHTML = `<div class="empty">載入 ${esc(c)}…</div>`;
  const d = await detail(c);
  if (ST.code !== c) return;
  if (!d) {
    const q = info(c);
    $("#hero").innerHTML = `<div class="row"><b>${esc(c)} ${esc(q.name)}</b><span class="sp"></span>${watchBtn(c)}</div>
      <div class="empty">${inWatch(c) ? "已加入自選，雲端下載資料、訓練模型約需 10～15 分鐘，完成後重新整理即可看到。" : "這檔還沒有資料。加入自選後，雲端會下載資料並訓練模型。"}</div>`;
    bindWatchBtns($("#hero")); return;
  }
  renderDetail();
  if (scroll) $("#p-hero").scrollIntoView({ behavior: "smooth", block: "start" });
}
function firstCode() { return codes().find((c) => ST.sum.stocks[c] && !ST.sum.stocks[c].nodata) || codes()[0]; }
function renderMarket() { renderTop(); renderWatch(); renderRegime(); renderRank(); renderFeed(); renderRadar(); }
function setMarket(mk) {
  if (mk === ST.mk) return;
  ST.mk = mk; LS.set("term_mk", mk); renderMarket();
  select(inMk(ST.code || "") ? ST.code : firstCode());
}

// ---------------- 搜尋 ----------------
function initSearch() {
  const q = $("#q"), box = $("#qres");
  const show = () => {
    const t = q.value.trim(), T = t.toUpperCase();
    if (!t) { box.innerHTML = ""; box.classList.remove("on"); return; }
    const hit = IDX().map((x) => ({ x, s: x.code === T ? 0 : x.code.startsWith(T) ? 1 : x.name.toUpperCase().includes(T) ? 2 : 9 }))
      .filter((h) => h.s < 9).sort((a, b) => a.s - b.s || (inMk(b.x.code) - inMk(a.x.code)) || a.x.code.localeCompare(b.x.code)).slice(0, 12).map((h) => h.x);
    const exact = hit.some((x) => x.code === T);
    const okCode = /^(\d{4,6}[A-Z]?|[A-Z][A-Z0-9.\-]{0,9})$/.test(T);
    box.innerHTML = hit.map((x) => `<div class="qr" data-go="${esc(x.code)}">
        <span class="tag ${x.tw ? "vi" : "cy"}">${x.tw ? "台" : "美"}</span><b>${esc(x.code)}</b><span class="n">${esc(x.name)}</span>
        <span class="num">${px(x.close)}</span><span class="num ${cls(x.pct)}">${pct(x.pct)}</span>
        <span class="${cls(x.dir5)}" title="最佳模型 5 日方向">${arrow(x.dir5)}</span>
        ${inWatch(x.code) ? `<span class="am" title="已在自選">★</span>` : `<button class="btn sm" data-add="${esc(x.code)}">＋</button>`}</div>`).join("") +
      (!exact && okCode ? `<div class="qr miss"><span class="fl">「${esc(T)}」不在股票池</span><span class="sp"></span>${inWatch(T) ? `<span class="am">已在自選</span>` : `<button class="btn sm" data-add="${esc(T)}">＋ 直接加入自選</button>`}</div>` : "") +
      (!hit.length && !okCode ? `<div class="qr miss fl">找不到符合的股票</div>` : "");
    box.classList.add("on");
    box.querySelectorAll("[data-go]").forEach((el) => (el.onclick = () => { q.value = ""; show(); q.blur(); select(el.dataset.go, true); }));
    bindWatchBtns(box);
  };
  q.addEventListener("input", show);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") box.querySelector("[data-go]")?.click(); if (e.key === "Escape") { q.value = ""; show(); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".srch")) box.classList.remove("on"); });
  q.addEventListener("focus", () => q.value && box.classList.add("on"));
}

// ---------------- 加入／移除自選（寫回 GitHub 的 config.json，與 iOS 版相同） ----------------
const GH = {
  token: () => LS.get("gh_token", ""),
  headers() { return { Authorization: `Bearer ${this.token()}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }; },
  url: () => `https://api.github.com/repos/${ST.sum.repo}/contents/config.json`,
};
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
const b64enc = (s) => { let o = ""; new TextEncoder().encode(s).forEach((x) => (o += String.fromCharCode(x))); return btoa(o); };
const ghError = (st) => ({ 401: "權杖無效或已過期，請重新設定。", 403: "權杖沒有寫入權限：Contents 要選 Read and write。",
  404: "找不到儲存庫：權杖要授權給這個儲存庫。" })[st] || `GitHub 回應錯誤（${st}），請稍後再試。`;
async function ghGet() {
  const r = await fetch(GH.url() + "?ref=main&t=" + Date.now(), { headers: GH.headers(), cache: "no-store" });
  if (!r.ok) throw new Error(ghError(r.status));
  const j = await r.json(), t = b64dec(j.content).replace(/^\uFEFF/, "").replace(/,\s*([}\]])/g, "$1");
  try { return { sha: j.sha, cfg: JSON.parse(t) }; } catch (e) { throw new Error("GitHub 上的 config.json 格式有誤，請到 GitHub 檢查。"); }
}
async function ghEdit(mutate) {
  for (let i = 0; i < 2; i++) {
    const { sha, cfg } = await ghGet();
    cfg.watchlists = cfg.watchlists || {};
    const msg = mutate(cfg);
    for (const k of Object.keys(cfg.watchlists)) cfg.watchlists[k] = [...new Set(cfg.watchlists[k])];
    const r = await fetch(GH.url(), { method: "PUT", headers: GH.headers(),
      body: JSON.stringify({ message: msg, content: b64enc(JSON.stringify(cfg, null, 2) + "\n"), sha, branch: "main" }) });
    if (r.ok) return;
    if (r.status !== 409 && r.status !== 422) throw new Error(ghError(r.status));
  }
  throw new Error("清單剛好被同時修改，請再試一次。");
}
function modal(inner) {
  closeModal();
  const ov = document.createElement("div"); ov.className = "ov";
  ov.innerHTML = `<div class="dlg pn" role="dialog">${inner}</div>`;
  ov.addEventListener("click", (e) => { if (e.target === ov) closeModal(); });
  document.body.appendChild(ov); return ov;
}
function closeModal() { document.querySelectorAll(".ov").forEach((o) => o.remove()); }
function toast(t) {
  const el = document.createElement("div"); el.className = "toast"; el.textContent = t; document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}
const setMsg = (ov, t, c = "") => { const m = ov.querySelector(".msg"); m.className = "msg " + c; m.textContent = t; };
function refreshAfterEdit() { renderTop(); renderWatch(); renderRank(); renderFeed(); renderRadar(); if (ST.det[ST.code]) renderDetail(); else select(ST.code); }

function addStock(c) {
  if (!ST.sum.repo) { toast("這個頁面沒有連結 GitHub 儲存庫（預覽版無法新增）"); return; }
  if (!GH.token()) { openToken(() => addStock(c)); return; }
  const q = info(c), l = wlName();
  const ov = modal(`<header><b>加入自選</b></header><div class="pb">
    <div style="font-size:15px;margin-bottom:6px"><b>${esc(c)}</b> ${esc(q.name !== c ? q.name : "")} <span class="tag ${isTW(c) ? "vi" : "cy"}">${isTW(c) ? "台股" : "美股"}</span></div>
    <div class="msg">加入「${esc(l)}」後，雲端會下載資料並訓練這檔的模型，約 10～15 分鐘後出現完整資料。</div>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn ghost" data-x>取消</button><button class="btn" data-ok>加入</button></div></div>`);
  ov.querySelector("[data-x]").onclick = closeModal;
  ov.querySelector("[data-ok]").onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "寫入中…"; setMsg(ov, "正在寫入 GitHub…");
    try {
      await ghEdit((cfg) => { const L = (cfg.watchlists[l] = cfg.watchlists[l] || []); if (!L.includes(c)) L.push(c); return `新增 ${c} 到「${l}」`; });
      markPending(l, [c]); closeModal(); toast(`已加入 ${c}，約 10～15 分鐘後出現完整資料`);
      if (!inMk(c)) setMarket(isTW(c) ? "台股" : "美股");
      refreshAfterEdit();
    } catch (err) { b.disabled = false; b.textContent = "加入"; setMsg(ov, err.message || "連線失敗", "err"); }
  };
}
function removeStock(c) {
  if (!GH.token()) { openToken(() => removeStock(c)); return; }
  const l = wlName();
  const ov = modal(`<header><b>移除自選</b></header><div class="pb">
    <div class="msg">要從「${esc(l)}」移除 ${esc(c)} ${esc(info(c).name)} 嗎？</div>
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn ghost" data-x>取消</button><button class="btn danger" data-ok>移除</button></div></div>`);
  ov.querySelector("[data-x]").onclick = closeModal;
  ov.querySelector("[data-ok]").onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "移除中…";
    try {
      await ghEdit((cfg) => { cfg.watchlists[l] = (cfg.watchlists[l] || []).filter((x) => x !== c); return `從「${l}」移除 ${c}`; });
      markPending(l, [], [c]); closeModal(); toast(`已移除 ${c}`); refreshAfterEdit();
    } catch (err) { b.disabled = false; b.textContent = "移除"; setMsg(ov, err.message || "連線失敗", "err"); }
  };
}
function openToken(then) {
  const ov = modal(`<header><b>連結 GitHub（每台裝置設定一次）</b></header><div class="pb tok">
    <div class="msg">新增／移除自選股會直接修改 GitHub 上的 config.json，需要一組權杖。iOS 版設定過的話，同網址下會自動共用。</div>
    <ol><li><a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">開啟 GitHub 建立權杖頁面 ↗</a></li>
      <li>Repository access 選 <b>Only select repositories</b> → ${esc((ST.sum.repo || "").split("/")[1] || "這個儲存庫")}</li>
      <li>Permissions → <b>Contents</b> 設為 <b>Read and write</b></li><li>Generate token，複製貼到下面</li></ol>
    <input id="tok" type="password" placeholder="github_pat_…" autocomplete="off">
    <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn ghost" data-x>取消</button><button class="btn" data-ok>儲存</button></div></div>`);
  ov.querySelector("[data-x]").onclick = closeModal;
  ov.querySelector("[data-ok]").onclick = async () => {
    const t = ov.querySelector("#tok").value.trim(); if (!t) { setMsg(ov, "請貼上權杖。", "err"); return; }
    const old = GH.token(); LS.set("gh_token", t); setMsg(ov, "驗證中…");
    try { await ghGet(); setMsg(ov, "連線成功 ✓", "ok"); setTimeout(() => { closeModal(); then && then(); }, 500); }
    catch (err) { LS.set("gh_token", old); setMsg(ov, err.message || "驗證失敗", "err"); }
  };
}

(async function init() {
  shell();
  try { ST.sum = await getJSON("data/summary.json"); }
  catch (e) { $("main").innerHTML = `<div class="empty">讀取資料失敗：${esc(e.message)}</div>`; return; }
  cleanPending(); renderMarket(); initSearch();
  $("#gear").onclick = openSettings;
  const want = decodeURIComponent(location.hash.slice(1)).toUpperCase();
  await select(want && (info(want).page || ST.sum.stocks[want]) ? want : firstCode());
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { renderWatch(); renderDetail(); }, 150); });
})();
