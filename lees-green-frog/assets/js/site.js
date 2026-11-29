/* Lee's Green Frog: small enhancements on top of a page that already works without JavaScript. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var root = document.documentElement;

  /* ---------- Dock: rides with the header, then sticks near the top ---------- */
  var dock = $('.dock'), header = $('.site-header');
  function placeDock() {
    if (!dock || !header) return;
    var r = header.getBoundingClientRect();
    var top = Math.max(12, r.top + (r.height - dock.offsetHeight) / 2);
    root.style.setProperty('--dock-top', top.toFixed(1) + 'px');
    root.classList.toggle('docked', r.bottom < 0);
  }

  /* ---------- Hero: bowls roll across the lily pad as you scroll ---------- */
  var hero = $('.hero');
  var parade = null;
  if (hero) {
    var stage = $('.stage', hero), pad = $('.pad', hero), ring = $('.ring', hero);
    var bowls = $$('.bowl', hero), label = $('.label', hero);
    var nameEl = label && $('.name', label), metaEl = label && $('.meta', label);
    var W, H, R, cx, cy, size, step, cur = -1, swapTimer;

    var measure = function () {
      W = stage.clientWidth; H = stage.clientHeight;
      var mobile = W < 700;
      R = mobile ? W * 0.95 : Math.min(W * 0.5, H * 1.02);
      cx = W / 2;
      cy = H * (mobile ? 0.47 : 0.5) + R;
      var tablet = !mobile && W < 1000;
      size = mobile ? W * 0.66 : tablet ? W * 0.34 : Math.min(W * 0.26, H * 0.46);
      step = mobile ? 44 : Math.asin(Math.min(0.95, (W * (tablet ? 0.33 : 0.28)) / R)) * 180 / Math.PI;
      [pad, ring].forEach(function (el) {
        el.style.width = el.style.height = (2 * R) + 'px';
        el.style.left = (cx - R) + 'px';
        el.style.top = (cy - R) + 'px';
      });
      bowls.forEach(function (b) { b.style.width = b.style.height = size + 'px'; });
    };

    var progress = function () {
      if (reduce.matches) return 0;
      var total = hero.offsetHeight - window.innerHeight;
      return total > 0 ? clamp(-hero.getBoundingClientRect().top / total, 0, 1) : 0;
    };

    var setLabel = function (k) {
      var b = bowls[k];
      label.classList.add('swap');
      clearTimeout(swapTimer);
      swapTimer = setTimeout(function () {
        nameEl.textContent = b.getAttribute('data-name');
        metaEl.textContent = '#' + b.getAttribute('data-no') + ' on the menu, $' + b.getAttribute('data-price');
        label.classList.remove('swap');
      }, 160);
    };

    parade = function () {
      var p = progress(), i = p * (bowls.length - 1);
      bowls.forEach(function (b, k) {
        var d = k - i, a = d * step * Math.PI / 180, rr = R * 0.97;
        var x = cx + rr * Math.sin(a) - size / 2, y = cy - rr * Math.cos(a) - size / 2;
        var s = 1 - Math.min(Math.abs(d), 2) * 0.2;
        b.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (d * -34).toFixed(2) + 'deg) scale(' + s.toFixed(3) + ')';
        b.style.opacity = clamp(1 - (Math.abs(d) - 1.9) / 0.7, 0, 1).toFixed(3);
        b.style.zIndex = String(10 - Math.round(Math.abs(d) * 2));
      });
      ring.style.transform = 'rotate(' + (-p * 80).toFixed(2) + 'deg)';
      pad.style.transform = 'rotate(' + (-62 + p * 14).toFixed(2) + 'deg)';
      var k = Math.round(i);
      if (k !== cur) { cur = k; setLabel(k); }
      label.classList.toggle('moved', p > 0.02);
    };

    measure();
    parade();
    window.addEventListener('resize', function () { measure(); parade(); });
    reduce.addEventListener && reduce.addEventListener('change', function () { measure(); parade(); });
  }

  /* ---------- Noodle video: repeats while it's on screen ---------- */
  var media = $('.finder-media');
  if (media) {
    var video = $('video', media), btn = $('.media-btn', media);
    var btnText = btn && $('.vh', btn);
    var still = $('.video-fade', media); // holds the last frame while the video starts over
    var userPaused = false, primed = false;

    var setBtn = function (state) {
      btn.setAttribute('data-state', state);
      var label = state === 'paused' ? 'Play video' : 'Pause video';
      btn.setAttribute('aria-label', label);
      if (btnText) btnText.textContent = label;
    };

    var prime = function () {
      if (primed) return;
      primed = true;
      video.setAttribute('preload', 'auto');
      if (!reduce.matches) video.setAttribute('poster', video.getAttribute('data-start-poster'));
      video.load();
    };

    var tryPlay = function () {
      if (userPaused || reduce.matches) return;
      prime(); // load first: calling load() after play() would cancel playback
      var pr = video.play();
      if (pr && pr.catch) pr.catch(function () { setBtn('paused'); });
    };

    video.addEventListener('play', function () { setBtn('playing'); });
    // Reaching the end also fires "pause". Ignore that one, so the button doesn't flicker.
    video.addEventListener('pause', function () { if (!video.ended) setBtn('paused'); });

    // Repeat: keep the last frame on top, start over underneath, then fade the last frame out.
    video.addEventListener('ended', function () {
      if (reduce.matches) { setBtn('paused'); return; } // reduced motion: one play per press
      if (still && still.getContext) {
        still.width = video.videoWidth;
        still.height = video.videoHeight;
        still.getContext('2d').drawImage(video, 0, 0);
        still.classList.add('show');
        video.addEventListener('seeked', function () {
          requestAnimationFrame(function () { requestAnimationFrame(function () { still.classList.remove('show'); }); });
        }, { once: true });
      }
      video.currentTime = 0;
      var pr = video.play();
      if (pr && pr.catch) pr.catch(function () { setBtn('paused'); });
    });

    btn.addEventListener('click', function () {
      prime();
      if (video.paused) {
        userPaused = false;
        if (video.ended) video.currentTime = 0;
        var pr = video.play();
        if (pr && pr.catch) pr.catch(function () {});
      } else {
        userPaused = true;
        video.pause();
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (es[es.length - 1].isIntersecting) prime(); }, { rootMargin: '900px 0px' }).observe(media);
      new IntersectionObserver(function (es) {
        var e = es[es.length - 1]; // newest entry
        if (e.isIntersecting && e.intersectionRatio > 0.3) {
          if (video.paused && !video.ended) tryPlay();
        } else if (!video.paused) {
          video.pause();
        }
      }, { threshold: [0, 0.3, 0.6] }).observe(media);
    }
    setBtn('paused');
  }

  /* ---------- Scroll loop (one rAF for everything) ---------- */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      placeDock();
      if (parade) parade();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  placeDock();

  /* ---------- Hours: mark today (Sheridan time) ---------- */
  var hours = $('.hours');
  if (hours && window.Intl) {
    try {
      var today = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Los_Angeles' }).format(new Date());
      $$('tr[data-days]', hours).forEach(function (tr) {
        if (tr.getAttribute('data-days').split(' ').indexOf(today) > -1) {
          tr.classList.add('today');
          var th = $('th', tr);
          th.insertAdjacentHTML('beforeend', '<span class="vh"> (today)</span>');
        }
      });
    } catch (e) { /* hours still show without the highlight */ }
  }

  /* ---------- Menu page: highlight the section you're reading ---------- */
  var catNav = $('.cat-nav');
  if (catNav && 'IntersectionObserver' in window) {
    var links = $$('a', catNav);
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var list = $('ul', catNav);
    var mark = function (id) {
      links.forEach(function (a) { a.removeAttribute('aria-current'); });
      var a = byId[id];
      if (!a) return;
      a.setAttribute('aria-current', 'true');
      var left = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
      list.scrollTo({ left: left, behavior: reduce.matches ? 'auto' : 'smooth' });
    };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) mark(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('.cat[id]').forEach(function (s) { io.observe(s); });
  }
})();
