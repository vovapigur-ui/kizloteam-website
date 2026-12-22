// The Kizlo Team · /sales/. The page ships with the sales as they stood when it
// was last committed (#sales-data and the visible text). This draws the map
// from them, then asks Kizlo HQ for the current list. If Kizlo HQ is down or
// answers with something odd, the committed numbers stay.
(function () {
  "use strict";
  var FEED = "https://kizlohq.onrender.com/api/public/sales";
  var NS = "http://www.w3.org/2000/svg";
  var W = 1000, H = 940, WEST = -82.95, NORTH = 29.75, SCALE = W / 2.6, SQUEEZE = 0.88;
  var VIEWS = { region: [0, 0, W, H], metro: [442, 412, 250, 235], west: [470, 493, 115, 108.1] };
  var CLOSEST = 90;   // locations are rounded, so going closer would only look precise
  var MAIN = ["Orange", "Polk", "Osceola", "Seminole", "Lake"];
  var TOWNS = [["Windermere", -81.535, 28.495, 600, "end"], ["Winter Garden", -81.586, 28.565, 600, "end"], ["Orlando", -81.379, 28.538, 0, "start"],
    ["Clermont", -81.773, 28.575, 0, "start"], ["Davenport", -81.602, 28.161, 0, "end"], ["Kissimmee", -81.408, 28.292, 600, "start"],
    ["St. Cloud", -81.281, 28.249, 600, "start"], ["Longwood", -81.338, 28.703, 600, "start"], ["Horizon West", -81.62, 28.448, 200, "end"], ["Hamlin", -81.637, 28.463, 200, "end"], ["Dr. Phillips", -81.492, 28.449, 200, "start"],
    ["Ocoee", -81.544, 28.57, 200, "start"], ["Oakland", -81.633, 28.555, 200, "end"], ["Butler Chain", -81.55, 28.478, 200, "start"],
    ["Tampa", -82.457, 27.95, 0, "start"],
    ["Ocala", -82.14, 29.187, 0, "start"], ["Palm Coast", -81.208, 29.585, 0, "end"], ["Daytona Beach", -81.023, 29.211, 0, "end"]];
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  var WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");

  var $ = function (id) { return document.getElementById(id); };
  var svg = $("sales-svg"), source = $("sales-data");
  if (!svg || !source) return;
  var saved = JSON.parse(source.textContent), data = saved;
  var area = "", side = "", view = "region", box = VIEWS.region.slice(), frame = 0, dots = [], labels = [];

  var px = function (lng) { return (lng - WEST) * SCALE; };
  var py = function (lat) { return (NORTH - lat) * SCALE / SQUEEZE; };
  var money = function (n) { return "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 }); };
  var month = function (m) { return MONTHS[Number(m.slice(5, 7)) - 1] + " " + m.slice(0, 4); };
  var represented = function (s) { return "Represented " + (s === "both" ? "both sides" : "the " + s); };
  var group = function (s) { return MAIN.indexOf(s.county) >= 0 ? s.county : "Other"; };
  var onSide = function (s) { return !side || s.side === side || s.side === "both"; };
  var add = function (parent, tag, text, cls) {
    var el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    parent.appendChild(el);
  };
  var all = function (q, fn) { Array.prototype.forEach.call(document.querySelectorAll(q), fn); };

  // Enough of the shape to trust it, and no sudden collapse in the count.
  function valid(d) {
    var okMonth = function (m) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(m); };
    var okSale = function (s) { return s && s.price > 0 && okMonth(s.month) && ["buyer", "seller", "both"].indexOf(s.side) >= 0; };
    return !!d && d.version === 1 && d.count >= saved.count * 0.9 && d.volume > 0 && okMonth(d.first) && okMonth(d.through) &&
      Array.isArray(d.top) && d.top.length > 0 && d.top.every(function (s) { return okSale(s) && typeof s.place === "string"; }) &&
      Array.isArray(d.map) && d.map.length > 0 && d.map.every(function (s) { return okSale(s) && isFinite(s.lat) && isFinite(s.lng) && typeof s.county === "string"; });
  }

  function pick(dot) {
    dots.forEach(function (d) { d.el.classList.toggle("is-on", d === dot); });
    var out = $("sales-picked"), s = dot.sale;
    out.textContent = "";
    var home = s.beds && s.baths && s.sqft ? " · " + s.beds + " bed, " + s.baths + " bath · " + Number(s.sqft).toLocaleString("en-US") + " sq ft" : "";
    add(out, "b", money(s.price));
    add(out, "span", (typeof s.place === "string" && s.place ? s.place : s.county + " County") + home);
    add(out, "span", "Sold " + month(s.month) + " · " + represented(s.side));
  }

  function size() {
    var w = svg.clientWidth || 600, u = box[2] / w, near = box[2] < 600, step = Math.min(9 * u, 4);
    svg.setAttribute("viewBox", box.join(" "));
    svg.classList.toggle("is-zoomed", box[2] < W - 1);
    dots.forEach(function (d) {
      // Sales that share a rounded location open out around it.
      var far = step * Math.sqrt(d.n), turn = d.n * 2.4;
      d.x = d.cx + far * Math.cos(turn);
      d.y = d.cy + far * Math.sin(turn);
      d.el.setAttribute("cx", d.x);
      d.el.setAttribute("cy", d.y);
      d.el.setAttribute("r", u * (near ? 1.35 : 1) * (w < 500 ? 0.8 : 1) * Math.max(3.5, Math.min(12, Math.sqrt(d.sale.price / 1e5) * 2.9)));
    });
    labels.forEach(function (l) {
      l.el.setAttribute("font-size", 14 * u);
      l.el.setAttribute("stroke-width", 4 * u);
      l.el.style.display = l.near && box[2] >= l.near ? "none" : "";
    });
    all('[data-step="in"]', function (b) { b.disabled = box[2] <= CLOSEST + 0.5; });
    all('[data-step="out"]', function (b) { b.disabled = box[2] >= W - 0.5; });
  }

  // Any box, kept to the map's shape and inside its edges.
  function fit(x, y, w) {
    w = Math.max(CLOSEST, Math.min(W, w));
    var h = w * H / W;
    return [Math.max(0, Math.min(W - w, x)), Math.max(0, Math.min(H - h, y)), w, h];
  }

  function move(next) { cancelAnimationFrame(frame); box = next; view = ""; size(); marks(); }

  function fly(to, name) {
    var from = box.slice(), start = performance.now();
    view = name || "";
    marks();
    cancelAnimationFrame(frame);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { box = to.slice(); size(); return; }
    (function step(now) {
      var t = Math.max(0, Math.min(1, (now - start) / 800)), e = 1 - Math.pow(1 - t, 4);
      box = from.map(function (v, i) { return v + (to[i] - v) * e; });
      size();
      if (t < 1) frame = requestAnimationFrame(step);
    })(start);
  }

  function marks() { all("[data-zoom]", function (b) { b.setAttribute("aria-pressed", String(b.dataset.zoom === view)); }); }

  function nudge(way) {
    var w = Math.max(CLOSEST, Math.min(W, box[2] * (way === "in" ? 0.55 : 1 / 0.55)));
    fly(fit(box[0] + (box[2] - w) / 2, box[1] + (box[3] - w * H / W) / 2, w));
  }

  // Drag to move, pinch to zoom, tap for the nearest sale. At the full view one
  // finger still scrolls the page (touch-action), and the wheel is never taken.
  function gestures() {
    var fingers = {}, moved = false, last = null;
    var list = function () { return Object.keys(fingers).map(function (k) { return fingers[k]; }); };
    var at = function (e) { var r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    var state = function () {
      var f = list(), a = f[0], b = f[1] || a;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: f[1] ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
    };
    svg.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button) return;
      if (!list().length) moved = false;
      fingers[e.pointerId] = at(e);
      last = state();
    });
    window.addEventListener("pointermove", function (e) {
      if (!fingers[e.pointerId]) return;
      fingers[e.pointerId] = at(e);
      var now = state(), u = box[2] / svg.clientWidth;
      if (!moved && !now.gap && Math.hypot(now.x - last.x, now.y - last.y) < 5) return;
      moved = true;
      svg.classList.add("is-dragging");
      var w = Math.max(CLOSEST, Math.min(W, now.gap && last.gap ? box[2] * last.gap / now.gap : box[2])), v = w / svg.clientWidth;
      move(fit(box[0] + last.x * u - now.x * v, box[1] + last.y * u - now.y * v, w));
      last = now;
    });
    var up = function (e) {
      if (!fingers[e.pointerId]) return;
      delete fingers[e.pointerId];
      if (list().length) { last = state(); return; }
      svg.classList.remove("is-dragging");
      if (moved || e.type === "pointercancel") return;
      var p = at(e), u = box[2] / svg.clientWidth, best = null, reach = 24;
      dots.forEach(function (d) {
        var gap = Math.hypot((d.x - box[0]) / u - p.x, (d.y - box[1]) / u - p.y);
        if (gap < reach && !d.el.classList.contains("is-off")) { reach = gap; best = d; }
      });
      if (best) pick(best);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function filter() {
    var first = null;
    dots.forEach(function (d) {
      var on = onSide(d.sale) && (!area || group(d.sale) === area);
      d.el.classList.toggle("is-off", !on);
      if (on && !first) first = d;
    });
    all("[data-area]", function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.area === area));
      b.lastElementChild.textContent = data.map.filter(function (s) { return onSide(s) && (!b.dataset.area || group(s) === b.dataset.area); }).length;
    });
    all("[data-side]", function (b) { b.setAttribute("aria-pressed", String(b.dataset.side === side)); });
    if (first) pick(first); else $("sales-picked").textContent = "No sales match that choice.";
  }

  function drawDots() {
    var g = $("sales-dots");
    g.textContent = "";
    var seen = {};
    dots = data.map.filter(function (s) { var x = px(s.lng), y = py(s.lat); return x > 0 && x < W && y > 0 && y < H; })
      .sort(function (a, b) { return b.price - a.price; })
      .map(function (s) {
        var el = document.createElementNS(NS, "circle"), key = s.lat + "," + s.lng;
        var dot = { el: el, sale: s, cx: px(s.lng), cy: py(s.lat), n: seen[key] || 0 };
        seen[key] = dot.n + 1;
        el.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse" && !e.buttons) pick(dot); });
        g.appendChild(el);
        return dot;
      });
    size();
    filter();
  }

  function write() {
    var word = WORDS[data.repeat] || String(data.repeat);
    var put = function (name, value) { all('[data-sales="' + name + '"]', function (el) { el.textContent = value; }); };
    put("count", data.count);
    put("volume", "$" + (data.volume / 1e6).toFixed(1) + "M");
    put("first", month(data.first));
    put("through", month(data.through));
    put("shown", data.map.length);
    put("repeat", word);
    put("Repeat", word.charAt(0).toUpperCase() + word.slice(1));
    svg.setAttribute("aria-label", "Map of Central Florida with " + data.map.length + " closed sales, most of them around Windermere, Winter Garden and Orlando");
    var list = $("sales-list");
    list.textContent = "";
    data.top.forEach(function (s) {
      var li = document.createElement("li");
      add(li, "b", money(s.price));
      add(li, "span", s.place, "place");
      add(li, "span", month(s.month));
      add(li, "span", represented(s.side));
      list.appendChild(li);
    });
  }

  TOWNS.forEach(function (t) {
    var el = document.createElementNS(NS, "text");
    el.textContent = t[0];
    el.setAttribute("x", px(t[1]));
    el.setAttribute("y", py(t[2]));
    el.setAttribute("text-anchor", t[4]);
    $("sales-towns").appendChild(el);
    labels.push({ el: el, near: t[3] });
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-area], [data-side], [data-zoom], [data-step]") : null;
    if (!b) return;
    if ("area" in b.dataset) { area = b.dataset.area; if (area && area !== "Orange" && box[2] < W) fly(VIEWS.region, "region"); }
    if ("side" in b.dataset) side = b.dataset.side;
    if ("zoom" in b.dataset) { fly(VIEWS[b.dataset.zoom], b.dataset.zoom); return; }
    if ("step" in b.dataset) { nudge(b.dataset.step); return; }
    filter();
  });
  window.addEventListener("resize", size);
  gestures();
  drawDots();

  fetch(FEED).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!valid(d)) return;
    data = d;
    write();
    drawDots();
  }).catch(function () {});
})();
