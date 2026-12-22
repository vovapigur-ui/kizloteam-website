// The Kizlo Team · /sales/. The page ships with the sales as they stood when it
// was last committed (#sales-data and the visible text). This draws the map
// from them, then asks Kizlo HQ for the current list. If Kizlo HQ is down or
// answers with something odd, the committed numbers stay.
(function () {
  "use strict";
  var FEED = "https://kizlohq.onrender.com/api/public/sales";
  var NS = "http://www.w3.org/2000/svg";
  var W = 1000, H = 940, WEST = -82.95, NORTH = 29.75, SCALE = W / 2.6, SQUEEZE = 0.88;
  var REGION = [0, 0, W, H], METRO = [442, 412, 250, 235];
  var MAIN = ["Orange", "Polk", "Osceola", "Seminole", "Lake"];
  var TOWNS = [["Windermere", -81.535, 28.495, 1, "end"], ["Winter Garden", -81.586, 28.565, 1, "end"], ["Orlando", -81.379, 28.538, 0, "start"],
    ["Clermont", -81.773, 28.575, 0, "start"], ["Davenport", -81.602, 28.161, 0, "end"], ["Kissimmee", -81.408, 28.292, 1, "start"],
    ["St. Cloud", -81.281, 28.249, 1, "start"], ["Longwood", -81.338, 28.703, 1, "start"], ["Tampa", -82.457, 27.95, 0, "start"],
    ["Ocala", -82.14, 29.187, 0, "start"], ["Palm Coast", -81.208, 29.585, 0, "end"], ["Daytona Beach", -81.023, 29.211, 0, "end"]];
  var MONTHS = "January February March April May June July August September October November December".split(" ");
  var WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");

  var $ = function (id) { return document.getElementById(id); };
  var svg = $("sales-svg"), source = $("sales-data");
  if (!svg || !source) return;
  var saved = JSON.parse(source.textContent), data = saved;
  var area = "", side = "", metro = false, box = REGION.slice(), frame = 0, dots = [], labels = [];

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
    add(out, "b", money(s.price));
    add(out, "span", s.county + " County");
    add(out, "span", month(s.month));
    add(out, "span", represented(s.side));
  }

  function size() {
    var w = svg.clientWidth || 600, u = box[2] / w, near = box[2] < 600;
    svg.setAttribute("viewBox", box.join(" "));
    dots.forEach(function (d) {
      d.el.setAttribute("r", u * (near ? 1.5 : 1) * (w < 500 ? 0.8 : 1) * Math.max(3.5, Math.min(12, Math.sqrt(d.sale.price / 1e5) * 2.9)));
    });
    labels.forEach(function (l) {
      l.el.setAttribute("font-size", 14 * u);
      l.el.setAttribute("stroke-width", 4 * u);
      l.el.style.display = l.near && !near ? "none" : "";
    });
  }

  function zoom(on) {
    metro = on;
    var from = box.slice(), to = on ? METRO : REGION, start = performance.now();
    cancelAnimationFrame(frame);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { box = to.slice(); size(); return; }
    (function step(now) {
      var t = Math.max(0, Math.min(1, (now - start) / 900)), e = 1 - Math.pow(1 - t, 4);
      box = from.map(function (v, i) { return v + (to[i] - v) * e; });
      size();
      if (t < 1) frame = requestAnimationFrame(step);
    })(start);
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
    all("[data-zoom]", function (b) { b.setAttribute("aria-pressed", String((b.dataset.zoom === "metro") === metro)); });
    if (first) pick(first); else $("sales-picked").textContent = "No sales match that choice.";
  }

  function drawDots() {
    var g = $("sales-dots");
    g.textContent = "";
    dots = data.map.filter(function (s) { var x = px(s.lng), y = py(s.lat); return x > 0 && x < W && y > 0 && y < H; })
      .sort(function (a, b) { return b.price - a.price; })
      .map(function (s) {
        var el = document.createElementNS(NS, "circle"), dot = { el: el, sale: s };
        el.setAttribute("cx", px(s.lng));
        el.setAttribute("cy", py(s.lat));
        el.addEventListener("pointerenter", function () { pick(dot); });
        el.addEventListener("click", function () { pick(dot); });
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
    labels.push({ el: el, near: t[3] === 1 });
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-area], [data-side], [data-zoom]") : null;
    if (!b) return;
    if ("area" in b.dataset) { area = b.dataset.area; if (metro && area && area !== "Orange") zoom(false); }
    if ("side" in b.dataset) side = b.dataset.side;
    if ("zoom" in b.dataset) zoom(b.dataset.zoom === "metro");
    filter();
  });
  window.addEventListener("resize", size);
  drawDots();

  fetch(FEED).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!valid(d)) return;
    data = d;
    write();
    drawDots();
  }).catch(function () {});
})();
