/* ꧁ الهاشمي ꧂ — continuous card swipe for the أذكار reader (2026-12-15, v2).
   Loaded from index.html. index.html also sets window.__mktFlip3d = true so the
   older 3D page-flip layer inside app.js never starts; this file replaces it.

   What it does:
   - The card follows the finger (translateX only).
   - On release both cards move in the same motion, in the same frames: the
     dhikr you were reading leaves on one side while the next one arrives from
     the other side, 280ms, cubic-bezier(.2,0,.2,1), transform only, no fade.
   - The outgoing card is a still picture of the card taken at the moment the
     finger lifts (a fixed-position copy of just the card's own box, aria-hidden,
     no pointer events) and it is removed the moment the motion ends. The
     counter and the «الذكر n من m» badge are NOT part of it: they stay single
     and they never move.
   - Nothing but the two cards is transformed: no 3D, no perspective, no
     will-change left behind, no layout work while the motion runs. */
(function () {
  "use strict";
  if (window.__mktSwipe) return;
  window.__mktSwipe = true;

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var FOLLOW = 0.9;    /* how far the card follows the finger */
  var TRIGGER = 42;    /* px that counts as a swipe */
  var FLING = 0.35;    /* px/ms that counts as a flick */
  var MIN_FLING = 28;  /* ...but a flick still has to travel this far */
  var DUR = 280;       /* one continuous motion, both cards */
  var EASE = "cubic-bezier(.2,0,.2,1)";

  function clearStyle(el) {
    el.style.transition = "";
    el.style.transform = "";
    el.style.willChange = "";
  }

  /* A fixed-position still picture of the card, exactly where it is now. */
  function makeGhost(el, rect) {
    var g = document.createElement("div");
    g.className = el.className;
    g.setAttribute("aria-hidden", "true");
    g.innerHTML = el.innerHTML;
    g.style.cssText =
      "position:fixed;margin:0;box-sizing:border-box;z-index:2;pointer-events:none;" +
      "left:" + rect.left + "px;top:" + rect.top + "px;" +
      "width:" + rect.width + "px;height:" + rect.height + "px;" +
      "transform:translateX(0px);transition:none;will-change:transform;";
    document.body.appendChild(g);
    return g;
  }

  function attachSwipe(el, onNext, onPrev, mode) {
    if (!el || el.dataset.mktSwipe) return;
    el.dataset.mktSwipe = "1";
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    el.style.touchAction = "pan-y";

    var startX = 0, startY = 0, dx = 0, lastX = 0, lastT = 0, vel = 0,
        pid = null, dragging = false, locked = false, busy = false;

    el.addEventListener("pointerdown", function (e) {
      if (busy) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest && e.target.closest("button,a,input,select,textarea")) return;
      pid = e.pointerId;
      startX = lastX = e.clientX;
      startY = e.clientY;
      dx = 0; vel = 0; dragging = true; locked = false;
      lastT = performance.now();
    }, { passive: true });

    el.addEventListener("pointermove", function (e) {
      if (!dragging || e.pointerId !== pid) return;
      dx = e.clientX - startX;
      var now = performance.now();
      if (now > lastT) {
        vel = (e.clientX - lastX) / (now - lastT);
        lastX = e.clientX; lastT = now;
      }
      if (!locked) {
        if (Math.abs(dx) < 8) return;
        if (Math.abs(e.clientY - startY) > Math.abs(dx) * 1.2) { dragging = false; return; }
        locked = true;
        try { el.setPointerCapture(pid); } catch (err) {}
      }
      if (reduceMotion) return;
      el.style.willChange = "transform";
      el.style.transition = "none";
      el.style.transform = "translateX(" + (dx * FOLLOW) + "px)";
    }, { passive: true });

    function snapBack() {
      if (reduceMotion) { clearStyle(el); return; }
      el.style.transition = "transform 180ms cubic-bezier(.2,.7,.3,1)";
      el.style.transform = "translateX(0px)";
      window.setTimeout(function () { if (!busy) clearStyle(el); }, 200);
    }

    function finish(cancelled) {
      if (!dragging) return;
      dragging = false;
      if (!locked) return;
      locked = false;

      var goNext = !cancelled && (dx < -TRIGGER || (dx < -MIN_FLING && vel < -FLING));
      var goPrev = !cancelled && (dx > TRIGGER || (dx > MIN_FLING && vel > FLING));
      if (!goNext && !goPrev) { snapBack(); return; }

      var dir = goNext ? -1 : 1;
      var run = goNext ? onNext : onPrev;
      if (!run || (run.can && !run.can())) { snapBack(); return; }
      if (reduceMotion) { run(); clearStyle(el); return; }

      var rect = el.getBoundingClientRect();
      var w = Math.round(rect.width) || 320;
      busy = true;

      if (mode === "nudge") {
        /* chapter list: a short push, then the list does its own thing */
        el.style.transition = "transform 120ms " + EASE;
        el.style.transform = "translateX(" + (dir * 26) + "px)";
        window.setTimeout(function () {
          clearStyle(el);
          run();
          busy = false;
        }, 120);
        return;
      }

      /* the still picture of the card leaves while the card itself arrives */
      var ghost = makeGhost(el, rect);

      /* 1) swap the content and park the real card on the far side, then flush
            that start state once so both motions begin in the same frame */
      run();
      el.style.transition = "none";
      el.style.transform = "translateX(" + (-dir * w) + "px)";
      void el.offsetWidth;

      /* 2) both layers move now, transform only */
      el.style.willChange = "transform";
      el.style.transition = "transform " + DUR + "ms " + EASE;
      el.style.transform = "translateX(0px)";
      ghost.style.transition = "transform " + DUR + "ms " + EASE;
      ghost.style.transform = "translateX(" + (dir * w) + "px)";

      window.setTimeout(function () {
        if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
        clearStyle(el);
        busy = false;
      }, DUR + 40);
    }

    el.addEventListener("pointerup", function (e) {
      if (e.pointerId === pid) finish(false);
    }, { passive: true });
    el.addEventListener("pointercancel", function () { finish(true); }, { passive: true });

    /* The reader has its own touch-swipe handler on the same card; block it so
       one gesture advances exactly one dhikr, and block the click that would
       otherwise fire after a drag (نسخ / مشاركه inside the card). */
    el.addEventListener("touchend", function (e) {
      if (Math.abs(dx) > 12) e.stopPropagation();
    }, true);
    el.addEventListener("click", function (e) {
      if (Math.abs(dx) > 12) { e.stopPropagation(); e.preventDefault(); dx = 0; }
    }, true);
  }

  function adhkarBtn(label) {
    return document.querySelector('button[aria-label="' + label + '"]');
  }
  function clickIfEnabled(label) {
    var b = adhkarBtn(label);
    if (!b || b.disabled) return false;
    b.click();
    return true;
  }

  function scan() {
    var nextBtn = adhkarBtn("الذكر التالي");
    var prevBtn = adhkarBtn("الذكر السابق");
    if (nextBtn && prevBtn) {
      var arts = document.querySelectorAll("article");
      for (var i = 0; i < arts.length; i++) {
        if (arts[i].textContent.indexOf("التكرار") !== -1) {
          if (arts[i].dataset.mktSwipe) break;
          var goNext = function () { return clickIfEnabled("الذكر التالي"); };
          var goPrev = function () { return clickIfEnabled("الذكر السابق"); };
          goNext.can = function () { var b = adhkarBtn("الذكر التالي"); return !!b && !b.disabled; };
          goPrev.can = function () { var b = adhkarBtn("الذكر السابق"); return !!b && !b.disabled; };
          attachSwipe(arts[i], goNext, goPrev, "page");
          break;
        }
      }
    }
    /* حصن المسلم opened chapter */
    var open = document.querySelector('ol > li > button[aria-expanded="true"]');
    if (open && open.parentElement) {
      var li = open.parentElement;
      if (!li.dataset.mktSwipe) {
        attachSwipe(li,
          function () { stepChapter(li, 1); },
          function () { stepChapter(li, -1); },
          "nudge");
      }
    }
    /* lazy images */
    var imgs = document.querySelectorAll("img:not([loading])");
    for (var j = 0; j < imgs.length; j++) {
      imgs[j].loading = "lazy";
      imgs[j].decoding = "async";
    }
  }

  function stepChapter(li, dir) {
    var items = Array.prototype.slice.call(document.querySelectorAll("ol > li"));
    var idx = items.indexOf(li);
    var target = items[idx + dir];
    if (!target) return;
    var curBtn = li.querySelector('button[aria-expanded="true"]');
    if (curBtn) curBtn.click();
    var btn = target.querySelector("button");
    if (btn) btn.click();
    window.setTimeout(function () {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () { scheduled = false; scan(); });
  }
  function init() {
    scan();
    var mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else init();
})();
