/* ꧁ الهاشمي ꧂ — classic card swipe for the أذكار reader (2026-12-15).
   Loaded from index.html. index.html also sets window.__mktFlip3d = true so the
   older 3D page-flip layer inside app.js never starts; this file replaces it. */

(function () {
  "use strict";
  if (window.__mktSwipe) return;
  window.__mktSwipe = true;

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var FOLLOW = 0.85;   /* how far the card follows the finger */
  var TRIGGER = 42;    /* px that counts as a swipe */
  var FLING = 0.35;    /* px/ms that counts as a flick */
  var MIN_FLING = 28;  /* ...but a flick still has to travel this far */
  var OUT_MS = 115;    /* card leaves */
  var IN_MS = 110;     /* new card arrives (225ms total) */

  function clearStyle(el) {
    el.style.transition = "";
    el.style.transform = "";
    el.style.opacity = "";
    el.style.willChange = "";
  }

  function attachSwipe(el, onNext, onPrev, mode) {
    if (!el || el.dataset.mktSwipe) return;
    el.dataset.mktSwipe = "1";
    if (getComputedStyle(el).position === "static") el.style.position = "relative";
    el.style.touchAction = "pan-y";

    var startX = 0, startY = 0, dx = 0, lastX = 0, lastT = 0, vel = 0,
        pid = null, dragging = false, locked = false, busy = false;

    function slide(x, ms, ease, opacity) {
      el.style.willChange = "transform, opacity";
      el.style.transition = ms
        ? "transform " + ms + "ms " + ease + ", opacity " + ms + "ms linear"
        : "none";
      el.style.transform = "translateX(" + x + "px)";
      el.style.opacity = opacity === undefined ? "1" : String(opacity);
    }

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
      slide(dx * FOLLOW, 0);
    }, { passive: true });

    function snapBack() {
      slide(0, reduceMotion ? 0 : 170, "cubic-bezier(.2,.7,.3,1)", 1);
      window.setTimeout(function () { if (!busy) clearStyle(el); }, reduceMotion ? 0 : 190);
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
      if (!run || run.can && !run.can()) { snapBack(); return; }
      if (reduceMotion) { run(); clearStyle(el); return; }

      var w = el.offsetWidth || 320;
      busy = true;

      if (mode === "nudge") {
        /* chapter list: a short push, then let the list do its own thing */
        slide(dir * 26, 90, "cubic-bezier(.3,0,.7,1)", 0.65);
        window.setTimeout(function () {
          el.style.transition = "none";
          el.style.transform = ""; el.style.opacity = ""; el.style.willChange = "";
          run();
          busy = false;
        }, 90);
        return;
      }

      /* 1) the card leaves and fades out (card only) */
      slide(dir * w, OUT_MS, "cubic-bezier(.4,0,.7,.4)", 0);
      window.setTimeout(function () {
        /* 2) swap while nothing is on screen: badge and counter change here,
              never during a visible move */
        run();
        /* 3) the new card arrives. The start state is flushed with one read
              (a single reflow on this one element) instead of waiting for two
              animation frames, so a slow phone does not stretch the gap. */
        el.style.transition = "none";
        el.style.transform = "translateX(" + (-dir * Math.round(w * 0.55)) + "px)";
        el.style.opacity = "0";
        void el.offsetWidth;
        slide(0, IN_MS, "cubic-bezier(.2,.7,.3,1)", 1);
        window.setTimeout(function () { clearStyle(el); busy = false; }, IN_MS + 40);
      }, OUT_MS);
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
    /* أذكار reader card */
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
