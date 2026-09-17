// Preliminary conceptual model of INRPP vs traditional congestion control.
// Discrete-time computational model. Not a packet-level simulator.

// ---------- common scenario values (from the paper's dumbbell scenario) ----------
var dt = 0.01;                    // 10 ms model step
var bottleneck_bps = 10e6;        // 10 Mbps
var detour_bps = 10e6;            // 10 Mbps one-hop detour
var buffer_limit = 62500;         // 50 ms of traffic at 10 Mbps (bytes)
var cache_total = 1250000;        // 1.25 MB interface cache
var s_high = 1000000;             // 1 MB upper threshold
var s_low = 500000;               // 500 KB lower threshold
var flow_size = 10e6;             // 10 MB per flow
var flow_start = [1, 2, 3];       // flows enter 1 second apart
var packet_size = 1500;
var max_time = 120;

var prim_step = bottleneck_bps * dt / 8;   // bytes per step on the bottleneck
var det_step = detour_bps * dt / 8;        // bytes per step on the detour

// ---------- traditional (end-to-end, AIMD-like) model ----------
function run_traditional() {
  var rem = [flow_size, flow_size, flow_size];
  var rate = [1, 1, 1];        // Mbps, conceptual sending rate
  var fct = [0, 0, 0];
  var queue = 0, dropped = 0, served_total = 0;
  var q_sum = 0, q_max = 0, steps = 0, last_cut = -1;
  var series = [];
  var win_served = 0, win_drop = 0;
  var t = 0;

  while (t < max_time) {
    var offered = [0, 0, 0];
    var total_off = 0;
    var active = 0;
    for (var i = 0; i < 3; i++) {
      if (t >= flow_start[i] && rem[i] > 0) {
        active++;
        rate[i] = rate[i] + 1.5 * dt;              // additive increase
        offered[i] = Math.min(rem[i], rate[i] * 1e6 * dt / 8);
        total_off += offered[i];
      }
    }
    if (active === 0 && t > flow_start[2]) break;

    queue += total_off;
    if (queue > buffer_limit) {
      var drop = queue - buffer_limit;
      queue = buffer_limit;
      dropped += drop;
      win_drop += drop;
      if (t - last_cut > 0.2) {                    // multiplicative decrease
        last_cut = t;
        for (var j = 0; j < 3; j++) {
          if (rem[j] > 0) rate[j] = Math.max(0.5, rate[j] / 2);
        }
      }
      if (total_off > 0) {
        for (var k = 0; k < 3; k++) offered[k] = offered[k] * (1 - drop / total_off);
        total_off -= drop;
      }
    }

    var served = Math.min(prim_step, queue);
    queue -= served;
    served_total += served;
    win_served += served;

    if (total_off > 0) {
      for (var m = 0; m < 3; m++) {
        rem[m] -= served * (offered[m] / total_off);
        if (rem[m] <= 0 && fct[m] === 0) {
          rem[m] = 0;
          fct[m] = t - flow_start[m];
        }
      }
    }

    q_sum += queue; q_max = Math.max(q_max, queue); steps++;
    t += dt;

    if (steps % 10 === 0) {
      series.push({
        t: t,
        thr: win_served * 8 / 0.1 / 1e6,
        queue: queue,
        cache: 0,
        drop: win_drop,
        state: "-"
      });
      win_served = 0; win_drop = 0;
    }
  }

  var span = Math.max.apply(null, fct.map(function (f, i) { return f + flow_start[i]; }));
  return {
    name: "Traditional",
    series: series,
    fct: fct,
    span: span,
    served_total: served_total,
    dropped: dropped,
    q_avg: q_sum / steps,
    q_max: q_max,
    cache_max: 0,
    detour_bytes: 0,
    prim_util: served_total / (bottleneck_bps * span / 8) * 100,
    det_util: 0
  };
}

// ---------- INRPP-inspired model (push / store & detour / backpressure) ----------
function run_inrpp() {
  var rem = [flow_size, flow_size, flow_size];
  var fct = [0, 0, 0];
  var queue = 0, cache = 0, dropped = 0, served_total = 0, detour_total = 0;
  var q_sum = 0, q_max = 0, cache_max = 0, steps = 0;
  var state = "P";
  var series = [];
  var win_served = 0;
  var push_rate_step = 20e6 * dt / 8;   // open-loop push rate per flow (bytes/step)
  var t = 0;

  while (t < max_time) {
    var active = [];
    for (var i = 0; i < 3; i++) {
      if (t >= flow_start[i] && rem[i] > 0) active.push(i);
    }
    if (active.length === 0 && t > flow_start[2]) break;

    // detour is used only while the cache holds data (S&D or B state)
    var use_detour = (cache > 0) ? det_step : 0;
    var service = Math.min(prim_step + use_detour, queue + cache);

    // incoming traffic: closed loop while backpressure is on, open loop otherwise
    var offered_total;
    if (state === "B") {
      offered_total = 0.85 * service;                // closed loop: slightly less in than out
    } else {
      offered_total = active.length * push_rate_step;
    }
    var rem_total = 0;
    for (var a = 0; a < active.length; a++) rem_total += rem[active[a]];
    offered_total = Math.min(offered_total, rem_total);

    // store incoming: buffer first, excess to the interface cache
    var space_q = buffer_limit - queue;
    var to_q = Math.min(offered_total, space_q);
    queue += to_q;
    var to_cache = offered_total - to_q;
    if (cache + to_cache > cache_total) {
      dropped += cache + to_cache - cache_total;     // should stay 0 with backpressure
      to_cache = cache_total - cache;
    }
    cache += to_cache;

    // send out: cache is drained first (S&D pulls from the cache)
    var out = service;
    var from_cache = Math.min(out, cache);
    cache -= from_cache;
    var from_queue = Math.min(out - from_cache, queue);
    queue -= from_queue;
    var served = from_cache + from_queue;
    served_total += served;
    win_served += served;
    detour_total += Math.min(served, use_detour);

    // fair share of the delivered data among the active flows
    if (active.length > 0) {
      var share = served / active.length;
      for (var b = 0; b < active.length; b++) {
        var f = active[b];
        rem[f] -= share;
        if (rem[f] <= 0 && fct[f] === 0) {
          rem[f] = 0;
          fct[f] = t - flow_start[f];
        }
      }
    }

    // state machine (Algorithm 1 of the paper, simplified)
    if (state === "B" && cache < s_low) state = "DB";
    else if (state === "B") state = "B";          // stay in backpressure until S_low
    else if (cache > s_high) state = "B";
    else if (cache > 0) state = "S&D";
    else state = "P";

    q_sum += queue; q_max = Math.max(q_max, queue);
    cache_max = Math.max(cache_max, cache); steps++;
    t += dt;

    if (steps % 10 === 0) {
      series.push({
        t: t,
        thr: win_served * 8 / 0.1 / 1e6,
        queue: queue,
        cache: cache,
        drop: 0,
        state: state
      });
      win_served = 0;
    }
  }

  var span = Math.max.apply(null, fct.map(function (f, i) { return f + flow_start[i]; }));
  return {
    name: "INRPP-inspired",
    series: series,
    fct: fct,
    span: span,
    served_total: served_total,
    dropped: dropped,
    q_avg: q_sum / steps,
    q_max: q_max,
    cache_max: cache_max,
    detour_bytes: detour_total,
    prim_util: (served_total - detour_total) / (bottleneck_bps * span / 8) * 100,
    det_util: detour_total / (detour_bps * span / 8) * 100
  };
}

// ---------- helpers ----------
function kb(x) { return (x / 1024).toFixed(1) + " KB"; }
function mb(x) { return (x / 1e6).toFixed(2) + " MB"; }
function pc(x) { return x.toFixed(1) + "%"; }
function avg(list) {
  var s = 0;
  for (var i = 0; i < list.length; i++) s += list[i];
  return s / list.length;
}

var res_trad = null;
var res_inrpp = null;

function show_results() {
  var rows = [];
  rows.push(["Metric", "Traditional", "INRPP-inspired", true]);
  rows.push(["Total data delivered", mb(res_trad.served_total), mb(res_inrpp.served_total)]);
  rows.push(["Average throughput",
    (res_trad.served_total * 8 / res_trad.span / 1e6).toFixed(2) + " Mbps",
    (res_inrpp.served_total * 8 / res_inrpp.span / 1e6).toFixed(2) + " Mbps"]);
  rows.push(["Data dropped at bottleneck",
    mb(res_trad.dropped) + " (" + (res_trad.dropped / packet_size).toFixed(0) + " packets)",
    mb(res_inrpp.dropped) + " (" + (res_inrpp.dropped / packet_size).toFixed(0) + " packets)"]);
  rows.push(["Average queue size", kb(res_trad.q_avg), kb(res_inrpp.q_avg)]);
  rows.push(["Maximum queue size", kb(res_trad.q_max), kb(res_inrpp.q_max)]);
  rows.push(["Flow completion time (per flow)",
    res_trad.fct.map(function (f) { return f.toFixed(2); }).join(" / ") + " s",
    res_inrpp.fct.map(function (f) { return f.toFixed(2); }).join(" / ") + " s"]);
  rows.push(["Average flow completion time",
    avg(res_trad.fct).toFixed(2) + " s", avg(res_inrpp.fct).toFixed(2) + " s"]);
  rows.push(["Bottleneck utilisation", pc(res_trad.prim_util), pc(res_inrpp.prim_util)]);
  rows.push(["Detour utilisation", pc(res_trad.det_util), pc(res_inrpp.det_util)]);
  rows.push(["Maximum cache usage", "not used (" + kb(0) + ")", kb(res_inrpp.cache_max) + " of 1.25 MB"]);

  var afct_gain = (1 - avg(res_inrpp.fct) / avg(res_trad.fct)) * 100;
  rows.push(["AFCT change computed by this model", "reference",
    (afct_gain >= 0 ? afct_gain.toFixed(1) + "% faster" : Math.abs(afct_gain).toFixed(1) + "% slower")]);

  var html = "";
  for (var i = 0; i < rows.length; i++) {
    var tag = rows[i][3] ? "th" : "td";
    html += "<tr><" + tag + ">" + rows[i][0] + "</" + tag + "><" + tag + ">" +
      rows[i][1] + "</" + tag + "><" + tag + ">" + rows[i][2] + "</" + tag + "></tr>";
  }
  document.getElementById("res_table").innerHTML = html;
}

// ---------- simple canvas charts ----------
function axes(ctx, w, h, xmax, ymax, ylabel) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = "#999";
  ctx.fillStyle = "#555";
  ctx.font = "10px sans-serif";
  ctx.beginPath();
  ctx.moveTo(40, 10); ctx.lineTo(40, h - 24); ctx.lineTo(w - 8, h - 24);
  ctx.stroke();
  ctx.fillText(ylabel, 4, 12);
  ctx.fillText("0", 30, h - 12);
  ctx.fillText(xmax.toFixed(0) + " s", w - 34, h - 10);
  ctx.fillText(ymax.toFixed(0), 20, 20);
}

function plot_line(ctx, w, h, series, field, xmax, ymax, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (var i = 0; i < series.length; i++) {
    var x = 40 + (series[i].t / xmax) * (w - 50);
    var y = (h - 24) - (series[i][field] / ymax) * (h - 40);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

function draw_charts() {
  var xmax = Math.max(res_trad.span, res_inrpp.span) + 1;

  var c1 = document.getElementById("c_thr"), x1 = c1.getContext("2d");
  axes(x1, c1.width, c1.height, xmax, 25, "Mbps");
  plot_line(x1, c1.width, c1.height, res_trad.series, "thr", xmax, 25, "#b23a3a");
  plot_line(x1, c1.width, c1.height, res_inrpp.series, "thr", xmax, 25, "#1f6b45");

  var c2 = document.getElementById("c_q"), x2 = c2.getContext("2d");
  var ymax2 = Math.max(res_inrpp.cache_max, res_trad.q_max) / 1024 * 1.2 + 10;
  axes(x2, c2.width, c2.height, xmax, ymax2, "KB");
  var t_kb = res_trad.series.map(function (s) { return { t: s.t, v: s.queue / 1024 }; });
  var i_kb = res_inrpp.series.map(function (s) { return { t: s.t, v: s.cache / 1024 }; });
  plot_line(x2, c2.width, c2.height, t_kb, "v", xmax, ymax2, "#b23a3a");
  plot_line(x2, c2.width, c2.height, i_kb, "v", xmax, ymax2, "#1f6b45");

  var c3 = document.getElementById("c_util"), x3 = c3.getContext("2d");
  bars(x3, c3.width, c3.height, [
    { label: "Trad bottleneck", v: res_trad.prim_util, c: "#b23a3a" },
    { label: "Trad detour", v: res_trad.det_util, c: "#d98d8d" },
    { label: "INRPP bottleneck", v: res_inrpp.prim_util, c: "#1f6b45" },
    { label: "INRPP detour", v: res_inrpp.det_util, c: "#6fbb92" }
  ], 100, "%");

  var c4 = document.getElementById("c_fct"), x4 = c4.getContext("2d");
  var fmax = Math.max.apply(null, res_trad.fct.concat(res_inrpp.fct)) * 1.2;
  bars(x4, c4.width, c4.height, [
    { label: "T f1", v: res_trad.fct[0], c: "#b23a3a" },
    { label: "T f2", v: res_trad.fct[1], c: "#b23a3a" },
    { label: "T f3", v: res_trad.fct[2], c: "#b23a3a" },
    { label: "I f1", v: res_inrpp.fct[0], c: "#1f6b45" },
    { label: "I f2", v: res_inrpp.fct[1], c: "#1f6b45" },
    { label: "I f3", v: res_inrpp.fct[2], c: "#1f6b45" }
  ], fmax, "s");
}

function bars(ctx, w, h, items, ymax, unit) {
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = "#999";
  ctx.beginPath();
  ctx.moveTo(34, 10); ctx.lineTo(34, h - 34); ctx.lineTo(w - 8, h - 34);
  ctx.stroke();
  var bw = (w - 50) / items.length;
  ctx.font = "10px sans-serif";
  for (var i = 0; i < items.length; i++) {
    var bh = (items[i].v / ymax) * (h - 50);
    ctx.fillStyle = items[i].c;
    ctx.fillRect(38 + i * bw, h - 34 - bh, bw * 0.6, bh);
    ctx.fillStyle = "#333";
    ctx.fillText(items[i].label, 38 + i * bw, h - 20);
    ctx.fillText(items[i].v.toFixed(1) + unit, 38 + i * bw, h - 40 - bh);
  }
}

// ---------- animation of the two approaches ----------
var anim_canvas = document.getElementById("anim_canvas");
var actx = anim_canvas.getContext("2d");
var anim_t = 0;
var anim_on = false;
var phase = 0;

function sample_at(series, t) {
  if (!series || series.length === 0) return null;
  var idx = Math.min(series.length - 1, Math.round(t / 0.1));
  return series[idx];
}

function draw_pane(y0, title, s, kind) {
  var w = anim_canvas.width;
  actx.fillStyle = "#333";
  actx.font = "13px Georgia";
  actx.fillText(title, 12, y0 + 14);

  // nodes
  actx.strokeStyle = "#888";
  actx.fillStyle = "#eceada";
  actx.fillRect(120, y0 + 50, 70, 50); actx.strokeRect(120, y0 + 50, 70, 50);
  actx.fillRect(700, y0 + 50, 70, 50); actx.strokeRect(700, y0 + 50, 70, 50);
  actx.fillStyle = "#333";
  actx.font = "11px sans-serif";
  actx.fillText("Router 0", 130, y0 + 78);
  actx.fillText("Router 2", 710, y0 + 78);
  actx.fillText("Senders 1-3", 20, y0 + 78);
  actx.fillText("Receivers", 800, y0 + 78);

  // primary link
  actx.beginPath();
  actx.moveTo(190, y0 + 75); actx.lineTo(700, y0 + 75); actx.stroke();
  actx.fillText("bottleneck 10 Mbps", 380, y0 + 68);

  // detour link
  actx.beginPath();
  actx.setLineDash([4, 4]);
  actx.moveTo(190, y0 + 95); actx.lineTo(430, y0 + 135);
  actx.lineTo(700, y0 + 95); actx.stroke();
  actx.setLineDash([]);
  actx.fillText(kind === "inrpp" ? "detour 10 Mbps (in use)" : "detour 10 Mbps (unused)", 360, y0 + 150);

  if (!s) return;

  // occupancy bar (queue for traditional, cache for INRPP)
  var occ = kind === "inrpp" ? s.cache / cache_total : s.queue / buffer_limit;
  actx.fillStyle = "#ddd";
  actx.fillRect(120, y0 + 20, 200, 12);
  actx.fillStyle = kind === "inrpp" ? "#1f6b45" : "#b23a3a";
  actx.fillRect(120, y0 + 20, 200 * Math.min(1, occ), 12);
  actx.fillStyle = "#333";
  actx.fillText(kind === "inrpp"
    ? "cache " + kb(s.cache) + "  state " + s.state
    : "queue " + kb(s.queue) + (s.drop > 0 ? "  DROPPING" : ""), 330, y0 + 30);

  // moving dots on the primary path, count based on delivered throughput
  var prim_mbps = kind === "inrpp" ? Math.min(10, s.thr) : s.thr;
  var n_prim = Math.round(prim_mbps / 2);
  for (var i = 0; i < n_prim; i++) {
    var f = ((phase / 60) + i / Math.max(1, n_prim)) % 1;
    var x = 190 + f * 510;
    actx.beginPath();
    actx.fillStyle = "#2c4a70";
    actx.arc(x, y0 + 75, 4, 0, 6.2832);
    actx.fill();
  }

  // dots on the detour path (only INRPP uses it)
  if (kind === "inrpp") {
    var det_mbps = Math.max(0, s.thr - 10);
    var n_det = Math.round(det_mbps / 2);
    for (var d = 0; d < n_det; d++) {
      var g = ((phase / 60) + d / Math.max(1, n_det)) % 1;
      var dx, dy;
      if (g < 0.5) { dx = 190 + g * 2 * 240; dy = y0 + 95 + g * 2 * 40; }
      else { dx = 430 + (g - 0.5) * 2 * 270; dy = y0 + 135 - (g - 0.5) * 2 * 40; }
      actx.beginPath();
      actx.fillStyle = "#1f6b45";
      actx.arc(dx, dy, 4, 0, 6.2832);
      actx.fill();
    }
    if (s.state === "B") {
      actx.fillStyle = "#c79a12";
      actx.fillText("BACKPRESSURE: slow-down notification sent upstream", 380, y0 + 110);
    }
  } else if (s.drop > 0) {
    actx.strokeStyle = "#b23a3a";
    actx.lineWidth = 2;
    for (var k = 0; k < 4; k++) {
      var px = 205 + k * 10, py = y0 + 40 + (k % 2) * 8;
      actx.beginPath();
      actx.moveTo(px - 4, py - 4); actx.lineTo(px + 4, py + 4);
      actx.moveTo(px + 4, py - 4); actx.lineTo(px - 4, py + 4);
      actx.stroke();
    }
    actx.lineWidth = 1;
    actx.fillStyle = "#b23a3a";
    actx.fillText("packets dropped", 250, y0 + 46);
  }
}

function draw_anim() {
  actx.clearRect(0, 0, anim_canvas.width, anim_canvas.height);
  if (!res_trad) {
    actx.fillStyle = "#555";
    actx.font = "14px Georgia";
    actx.fillText("Run the comparison first.", 20, 30);
    return;
  }
  draw_pane(10, "A. Traditional congestion control", sample_at(res_trad.series, anim_t), "trad");
  draw_pane(200, "B. INRPP-inspired (store & detour + backpressure)", sample_at(res_inrpp.series, anim_t), "inrpp");
  document.getElementById("anim_time").textContent = "t = " + anim_t.toFixed(1) + " s";
}

function anim_loop() {
  if (anim_on) {
    phase += 1;
    anim_t += 0.05;
    var end = Math.max(res_trad.span, res_inrpp.span);
    if (anim_t > end) anim_t = 0;
    draw_anim();
  }
  requestAnimationFrame(anim_loop);
}
anim_loop();

document.getElementById("run_btn").onclick = function () {
  res_trad = run_traditional();
  res_inrpp = run_inrpp();
  show_results();
  draw_charts();
  anim_t = 0;
  anim_on = true;
  draw_anim();
  document.getElementById("run_note").textContent =
    " model finished: " + res_trad.series.length + " and " + res_inrpp.series.length + " samples recorded";
};

document.getElementById("anim_play").onclick = function () { anim_on = !anim_on; };
document.getElementById("anim_reset").onclick = function () { anim_t = 0; draw_anim(); };

// ---------- page navigation ----------
document.getElementById("nav1").onclick = function () {
  document.getElementById("page1").classList.remove("hidden");
  document.getElementById("page2").classList.add("hidden");
  this.classList.add("active");
  document.getElementById("nav2").classList.remove("active");
};
document.getElementById("nav2").onclick = function () {
  document.getElementById("page2").classList.remove("hidden");
  document.getElementById("page1").classList.add("hidden");
  this.classList.add("active");
  document.getElementById("nav1").classList.remove("active");
};

// ---------- page 2: live single-interface model ----------
var m_state = "P";
var m_cache = 0, m_queue = 0, m_time = 0, m_timer = null;
var m_demand = 45;
var m_prim = 0, m_det = 0, m_nonce = 0;
var rcanvas = document.getElementById("router_canvas");
var rctx = rcanvas.getContext("2d");

function log_event(msg) {
  var box = document.getElementById("log");
  var line = document.createElement("div");
  line.textContent = m_time.toFixed(1) + "s \u2014 " + msg;
  box.appendChild(line);
  box.scrollTop = box.scrollHeight;
}

function m_step() {
  m_time += dt;
  var use_detour = (m_cache > 0) ? det_step : 0;
  var service = Math.min(prim_step + use_detour, m_queue + m_cache);
  var incoming = (m_state === "B") ? 0.85 * service : m_demand * 1e6 * dt / 8;

  var space_q = buffer_limit - m_queue;
  var to_q = Math.min(incoming, space_q);
  m_queue += to_q;
  m_cache = Math.min(cache_total, m_cache + (incoming - to_q));

  var from_cache = Math.min(service, m_cache);
  m_cache -= from_cache;
  var from_queue = Math.min(service - from_cache, m_queue);
  m_queue -= from_queue;

  m_prim = Math.min(prim_step, from_cache + from_queue) / prim_step * 100;
  m_det = use_detour > 0 ? Math.max(0, (from_cache + from_queue) - prim_step) / det_step * 100 : 0;

  var old = m_state;
  if (m_state === "B" && m_cache < s_low) m_state = "DB";
  else if (m_state === "B") m_state = "B";        // stay in backpressure until S_low
  else if (m_cache > s_high) m_state = "B";
  else if (m_cache > 0) m_state = "S&D";
  else m_state = "P";

  if (old !== m_state) {
    if (m_state === "S&D") log_event("Bottleneck buffer full \u2014 entered STORE & DETOUR, detour interface used");
    if (m_state === "B") {
      m_nonce++;
      log_event("Cache above S_high (1 MB) \u2014 entered BACKPRESSURE, slow-down notification sent upstream (nonce " + m_nonce + ")");
    }
    if (m_state === "DB") log_event("Cache below S_low (500 KB) \u2014 DISABLE BACKPRESSURE, cancel notification sent (nonce " + m_nonce + ")");
    if (m_state === "P") log_event("Cache empty \u2014 back to PUSH, forwarding directly");
  }

  update_live();
  draw_router();
}

function update_live() {
  var names = { "P": "PUSH", "S&D": "STORE & DETOUR", "B": "BACKPRESSURE", "DB": "DISABLE BACKPRESSURE" };
  document.getElementById("l_state").textContent = names[m_state];
  document.getElementById("l_cache").textContent = kb(m_cache) + " / 1.25 MB";
  document.getElementById("l_prim").textContent = m_prim.toFixed(0) + "%";
  document.getElementById("l_det").textContent = m_det.toFixed(0) + "%";
  document.getElementById("l_queue").textContent = kb(m_queue);
  document.getElementById("l_bp").textContent = (m_state === "B") ? "ON" : "OFF";

  var map = { "P": "st_P", "S&D": "st_SD", "B": "st_B", "DB": "st_DB" };
  var ids = ["st_P", "st_SD", "st_B", "st_DB"];
  for (var i = 0; i < ids.length; i++) document.getElementById(ids[i]).classList.remove("on");
  document.getElementById(map[m_state]).classList.add("on");
}

function draw_router() {
  var w = rcanvas.width, h = rcanvas.height;
  rctx.clearRect(0, 0, w, h);
  rctx.font = "12px sans-serif";

  // incoming
  rctx.fillStyle = "#333";
  rctx.fillText("incoming traffic " + m_demand + " Mbps", 20, 40);
  rctx.strokeStyle = "#888";
  rctx.beginPath(); rctx.moveTo(20, 60); rctx.lineTo(260, 60); rctx.stroke();

  // router box
  rctx.fillStyle = "#f7f6ef";
  rctx.fillRect(260, 30, 320, 220);
  rctx.strokeRect(260, 30, 320, 220);
  rctx.fillStyle = "#333";
  rctx.fillText("INRPP router interface", 300, 24);

  // queue bar
  rctx.fillText("Buffer (queue)", 280, 60);
  rctx.fillStyle = "#ddd"; rctx.fillRect(280, 68, 280, 16);
  rctx.fillStyle = "#2c4a70"; rctx.fillRect(280, 68, 280 * (m_queue / buffer_limit), 16);

  // cache bar with thresholds
  rctx.fillStyle = "#333";
  rctx.fillText("Cache (1.25 MB)", 280, 112);
  rctx.fillStyle = "#ddd"; rctx.fillRect(280, 120, 280, 26);
  rctx.fillStyle = (m_state === "B") ? "#c79a12" : "#1f6b45";
  rctx.fillRect(280, 120, 280 * (m_cache / cache_total), 26);
  rctx.strokeStyle = "#b23a3a";
  rctx.beginPath();
  rctx.moveTo(280 + 280 * (s_high / cache_total), 116);
  rctx.lineTo(280 + 280 * (s_high / cache_total), 150); rctx.stroke();
  rctx.strokeStyle = "#2c4a70";
  rctx.beginPath();
  rctx.moveTo(280 + 280 * (s_low / cache_total), 116);
  rctx.lineTo(280 + 280 * (s_low / cache_total), 150); rctx.stroke();
  rctx.fillStyle = "#555";
  rctx.fillText("S_low", 280 + 280 * (s_low / cache_total) - 14, 162);
  rctx.fillText("S_high", 280 + 280 * (s_high / cache_total) - 16, 176);

  // outgoing interfaces
  rctx.strokeStyle = "#888";
  rctx.beginPath(); rctx.moveTo(580, 70); rctx.lineTo(900, 70); rctx.stroke();
  rctx.fillStyle = "#333";
  rctx.fillText("primary interface 10 Mbps \u2014 " + m_prim.toFixed(0) + "%", 600, 60);

  rctx.setLineDash([4, 4]);
  rctx.beginPath(); rctx.moveTo(580, 210); rctx.lineTo(900, 210); rctx.stroke();
  rctx.setLineDash([]);
  rctx.fillText("detour interface 10 Mbps \u2014 " + m_det.toFixed(0) + "%", 600, 200);

  // dots
  var np = Math.round(m_prim / 20), nd = Math.round(m_det / 20);
  for (var i = 0; i < np; i++) {
    var f = ((m_time * 4) + i / Math.max(1, np)) % 1;
    rctx.beginPath(); rctx.fillStyle = "#2c4a70";
    rctx.arc(580 + f * 320, 70, 4, 0, 6.2832); rctx.fill();
  }
  for (var j = 0; j < nd; j++) {
    var g = ((m_time * 4) + j / Math.max(1, nd)) % 1;
    rctx.beginPath(); rctx.fillStyle = "#1f6b45";
    rctx.arc(580 + g * 320, 210, 4, 0, 6.2832); rctx.fill();
  }

  if (m_state === "B") {
    rctx.fillStyle = "#c79a12";
    rctx.fillText("slow-down notification + nonce \u2192 upstream", 30, 100);
    rctx.strokeStyle = "#c79a12";
    rctx.beginPath(); rctx.moveTo(260, 110); rctx.lineTo(30, 110); rctx.stroke();
  }
}

document.getElementById("m_start").onclick = function () {
  if (m_timer) return;
  log_event("Model started, interface in PUSH state");
  m_timer = setInterval(m_step, 20);
};
document.getElementById("m_stop").onclick = function () {
  clearInterval(m_timer); m_timer = null;
  log_event("Model stopped");
};
document.getElementById("m_reset").onclick = function () {
  clearInterval(m_timer); m_timer = null;
  m_state = "P"; m_cache = 0; m_queue = 0; m_time = 0; m_prim = 0; m_det = 0;
  document.getElementById("log").innerHTML = "";
  update_live(); draw_router();
};
document.getElementById("m_demand").oninput = function () {
  m_demand = parseInt(this.value, 10);
  document.getElementById("m_demand_v").textContent = m_demand + " Mbps";
};

update_live();
draw_router();
draw_anim();
