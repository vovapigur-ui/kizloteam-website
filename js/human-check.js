/* Human check for the lead forms (11/23).
   Bots were posting the forms as "Free Ai Api". Kizlo HQ now asks Cloudflare
   Turnstile whether each post came from a person. This script puts the
   (normally invisible) Turnstile widget in every form that posts to Kizlo HQ;
   the widget adds a hidden `cf-turnstile-response` field, which the forms'
   own submit code already sends along with the rest of the form.

   When Send is pressed before the check is done, the send is held here and let
   go the moment the token arrives. It never holds a person for good: with no
   answer it goes out without a token, and Kizlo HQ saves it as unverified
   (12/22). If the Cloudflare script fails to load, nothing is held at all.

   SITE_KEY is the public key of the Turnstile widget in Cloudflare
   (Turnstile > kizloteam.com). Empty means off: the forms work as before. */
(function () {
  "use strict";
  var SITE_KEY = "0x4AAAAAAGPY8jB7NLhj291h";
  var WAIT_MS = 5000;        // no answer from Cloudflare: send without a token
  var TICK_WAIT_MS = 30000;  // the box is showing and nobody ticks it: same
  var MAX_WAIT_MS = 40000;   // whatever happens, a send is never held longer
  var CHECKING = "Checking, one moment";
  var TICK = "Please tick the box above to send";
  if (!SITE_KEY) return;

  var forms = Array.prototype.filter.call(document.querySelectorAll("form"), function (f) {
    return /\/api\/public\/website-lead/.test(f.getAttribute("action") || "");
  });
  if (!forms.length) return;

  // The listing pages do not load kizlo.css, so the box brings its own rules.
  // Idle, it is out of the flow: no gap above the button, no extra grid row.
  // Showing, it is as wide as the form, and width 0 + min-width 100% keeps the
  // widget's own 300px minimum from stretching a grid column.
  var css = document.createElement("style");
  css.textContent =
    ".human-check{position:absolute;width:1px;height:0;overflow:hidden}" +
    ".human-check.is-shown{position:static;width:0;min-width:100%;height:auto;overflow:visible;margin-bottom:16px}" +
    "form>.human-check.is-shown{margin-bottom:0}" +
    ".human-check p{margin:8px 0 0;max-width:none;font-size:15px;line-height:1.5;color:inherit}" +
    ".human-check p:empty{display:none}";
  document.head.appendChild(css);

  var failed = false;   // the Cloudflare script did not load
  var widgets = forms.map(function (form) {
    var btn = form.querySelector('[type="submit"]');
    var box = document.createElement("div");
    var holder = document.createElement("div");
    var msg = document.createElement("p");
    box.className = "human-check";
    msg.setAttribute("role", "status");
    msg.setAttribute("aria-live", "polite");
    box.appendChild(holder);
    box.appendChild(msg);
    // Directly above the button, whatever the button sits in.
    if (btn) btn.parentNode.insertBefore(box, btn); else form.appendChild(box);
    return {
      form: form, btn: btn, box: box, holder: holder, msg: msg,
      id: null, token: "",
      spent: false,     // the token was sent; the next send needs a new one
      asking: false,    // Cloudflare wants a click
      waiting: false,   // a send is being held
      revealed: false,  // the box was scrolled to during this hold
      release: false,   // the submit event now firing is the held one
      timer: null, since: 0, label: ""
    };
  });
  var find = function (form) {
    for (var i = 0; i < widgets.length; i++) if (widgets[i].form === form) return widgets[i];
    return null;
  };

  // Show the box only while there is something in it to look at. The widget's
  // height is measured as well, in case it appears without the callback.
  function layout(w) {
    var shown = !w.spent && (w.asking || w.holder.offsetHeight >= 40);
    w.box.classList.toggle("is-shown", shown);
  }

  // What the visitor sees while a send is held.
  function paint(w) {
    if (!w.waiting) return;
    clearTimeout(w.timer);
    var left = Math.max(0, w.since + MAX_WAIT_MS - Date.now());
    w.timer = setTimeout(function () { send(w); }, Math.min(left, w.asking ? TICK_WAIT_MS : WAIT_MS));
    w.msg.textContent = w.asking ? TICK : CHECKING;
    if (w.btn) w.btn.textContent = w.asking ? w.label : CHECKING;
  }

  // Bring the box and its message into view, once per held send. Cloudflare can
  // ask for the tick before the press or after it.
  function reveal(w) {
    if (!w.waiting || !w.asking || w.revealed || !w.box.scrollIntoView) return;
    w.revealed = true;
    w.box.scrollIntoView({ block: "nearest" });
  }

  function hold(w) {
    w.waiting = true;
    w.revealed = false;
    w.since = Date.now();
    if (w.btn) {
      w.label = w.btn.textContent;
      // aria-disabled, not disabled: the button keeps keyboard focus, and a
      // second press is swallowed in the submit handler below.
      w.btn.setAttribute("aria-disabled", "true");
    }
    if (w.spent) {
      w.spent = false;
      try { window.turnstile.reset(w.id); } catch (err) { /* widget gone: the timer sends it */ }
    }
    layout(w);
    paint(w);
    reveal(w);
  }

  // Let a held send go, with whatever token there is. The button is put back
  // first, because the form's own handler reads its label and sets its state.
  function send(w) {
    if (!w.waiting) return;
    clearTimeout(w.timer);
    w.waiting = false;
    w.msg.textContent = "";
    if (w.btn) {
      w.btn.textContent = w.label;
      w.btn.removeAttribute("aria-disabled");
    }
    w.release = true;
    if (typeof w.form.requestSubmit === "function") w.form.requestSubmit();
    else w.form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    w.release = false;
  }

  window.kizloTurnstileReady = function () {
    widgets.forEach(function (w) {
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(function () { layout(w); }).observe(w.holder);
      }
      try {
        w.id = window.turnstile.render(w.holder, {
          sitekey: SITE_KEY,
          appearance: "interaction-only",   // shows only if Cloudflare needs a click
          size: "flexible",
          callback: function (token) {
            w.token = token;
            w.spent = false;
            w.asking = false;
            layout(w);
            send(w);
          },
          "before-interactive-callback": function () { w.asking = true; layout(w); paint(w); reveal(w); },
          "after-interactive-callback": function () { w.asking = false; layout(w); paint(w); },
          "expired-callback": function () { w.token = ""; },
          "error-callback": function () { w.token = ""; }
        });
      } catch (err) {
        failed = true;
        send(w);
      }
    });
  };

  // Capture phase on window: runs before every other submit handler, so a held
  // press is not seen (or counted) by any of them until it is let go.
  window.addEventListener("submit", function (e) {
    var w = find(e.target);
    if (!w) return;
    var busy = w.btn && (w.btn.disabled || w.btn.getAttribute("aria-disabled") === "true");
    if (!w.release && (w.waiting || busy || (!w.token && !failed))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      // Already held, or the form's own code is mid-send: one press is enough.
      if (!w.waiting && !busy) hold(w);
      return;
    }
    // A token works once. The form's own handler has read it by the time the
    // timeout runs. A fresh one is fetched only if there is a second send, so
    // Cloudflare never asks for a click under a "thank you".
    setTimeout(function () {
      w.token = "";
      w.spent = w.id !== null;
      w.asking = false;
      layout(w);
    }, 0);
  }, true);

  var s = document.createElement("script");
  s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=kizloTurnstileReady";
  s.async = true;
  s.defer = true;
  s.onerror = function () {
    failed = true;
    widgets.forEach(send);
  };
  document.head.appendChild(s);
})();
