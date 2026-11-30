/* Lee's Green Frog: small enhancements on top of a page that already works without JavaScript. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var root = document.documentElement;
  root.classList.add('js'); // site.css keeps everything still until this runs

  /* ---------- Dock: rides with the header, then sticks near the top ---------- */
  var dock = $('.dock'), header = $('.site-header');
  function placeDock() {
    if (!dock || !header) return;
    var r = header.getBoundingClientRect();
    var top = Math.max(12, r.top + (r.height - dock.offsetHeight) / 2);
    root.style.setProperty('--dock-top', top.toFixed(1) + 'px');
    root.classList.toggle('docked', r.bottom < 0);
    // Tell the header how much room the buttons need, so the restaurant's name stays clear of them.
    if (r.bottom >= 0) root.style.setProperty('--dock-w', Math.ceil(dock.offsetWidth) + 'px');
  }

  /* ---------- Hero: bowls roll across the lily pad as you scroll ---------- */
  var hero = $('.hero');
  var parade = null, relayout = null;
  if (hero) {
    var stage = $('.stage', hero), pad = $('.pad', hero), ring = $('.ring', hero);
    var bowls = $$('.bowl', hero), label = $('.label', hero);
    var nameEl = label && $('.name', label), metaEl = label && $('.meta', label);
    var W, H, R, cx, cy, size, step, ringScale = 1, rolling = false, printing = false, cur = -1, swapTimer;

    // Measurements from the bowl drawings, as a share of the rim's width (380 units).
    var FRAME = 464 / 380;                                     // the whole picture
    var NORI = { away: 200 / 380, tilt: -2.6, r: 50 / 380 };   // a circle around the nori that sticks out past the rim
    var GAP = 6;                                               // space to keep between bowls and words, in px

    // The box around each line of text, measured from the top left of the stage.
    var lines = function (el) {
      var o = stage.getBoundingClientRect(), range = document.createRange();
      range.selectNodeContents(el);
      return Array.prototype.map.call(range.getClientRects(), function (q) {
        return { l: q.left - o.left, r: q.right - o.left, t: q.top - o.top, b: q.bottom - o.top };
      });
    };
    var hits = function (x, y, r, box) {
      var dx = Math.max(box.l - x, 0, x - box.r), dy = Math.max(box.t - y, 0, y - box.b);
      return dx * dx + dy * dy < (r + GAP) * (r + GAP);
    };

    // Where a bowl is when it's d places from the middle. "top" is the top of the lily pad.
    var spot = function (d, top) {
      var a = d * step * Math.PI / 180, rr = R * 0.97;
      return { x: cx + rr * Math.sin(a), y: top + R - rr * Math.cos(a), s: 1 - Math.min(Math.abs(d), 2) * 0.2, turn: d * -34 };
    };

    // Do bowls this wide (D), on a pad this high, stay off every word for the whole roll?
    var clear = function (D, top, boxes, name) {
      // The bowl's name has light letters, so it has to sit on the dark pad, away from the pad's notch.
      var up = top + R - name.t, side = (name.r - name.l) / 2, far = Math.sqrt(up * up + side * side);
      if (up <= 0 || far > R - 10 || (Math.atan2(side, up) > 0.73 && far > R * 0.6)) return false;
      for (var d = -2.55; d <= 2.551; d += 0.075) {
        var q = spot(d, top), rim = D / 2 * q.s, reach = (NORI.away + NORI.r) * D * q.s;
        if (q.x + reach < 0 || q.x - reach > W) continue;
        var t = (q.turn + NORI.tilt) * Math.PI / 180, far2 = NORI.away * D * q.s;
        var nx = q.x + Math.sin(t) * far2, ny = q.y - Math.cos(t) * far2, nr = NORI.r * D * q.s;
        for (var i = 0; i < boxes.length; i++) {
          if (hits(q.x, q.y, rim, boxes[i]) || hits(nx, ny, nr, boxes[i])) return false;
        }
      }
      return true;
    };

    // Try the normal or smaller text, and find the biggest bowls that never cover any words.
    var attempt = function (compact, full, smallest, mobile) {
      hero.classList.toggle('is-compact', compact);
      // Keep the headline below everything in the header.
      var headEnd = 0;
      $$('.hdr-info, .brand', header).forEach(function (el) {
        var box = el.getBoundingClientRect();
        if (box.height) headEnd = Math.max(headEnd, box.bottom - header.getBoundingClientRect().top);
      });
      hero.style.setProperty('--head-end', Math.ceil(headEnd) + 'px');
      // Lift the name enough to be on the first screen, below the sample bar.
      var base = compact ? 24 : mobile ? H * 0.1 : clamp(H * 0.06, 28, 60);
      var bottom = Math.max(base, hero.offsetTop + 14) + 'px';
      label.style.setProperty('--label-bottom', bottom);

      // Every word the bowls have to stay clear of, including the widest bowl name.
      var shown = nameEl.textContent, wide = 0, tall = 0;
      bowls.forEach(function (b) {
        nameEl.textContent = b.getAttribute('data-name');
        lines(nameEl).forEach(function (q) { wide = Math.max(wide, q.r - q.l); tall = Math.max(tall, q.b - q.t); });
      });
      nameEl.textContent = shown;
      var mid = label.offsetTop + nameEl.offsetTop + nameEl.offsetHeight / 2;
      tall = Math.max(tall, nameEl.offsetHeight);
      var name = { l: cx - wide / 2, r: cx + wide / 2, t: mid - tall / 2, b: mid + tall / 2 };
      var boxes = lines($('h1', hero)).concat(lines($('.hero-copy p', hero)), lines(metaEl), lines($('.hint', label)), [name, { l: 0, r: W, t: 0, b: 68 }]);
      var brand = header && $('.brand', header);
      if (brand) {
        var hb = header.getBoundingClientRect(), bb = brand.getBoundingClientRect();
        boxes.push({ l: bb.left, r: bb.right, t: bb.top - hb.top, b: bb.bottom - hb.top });
      }

      var want = H * (mobile ? 0.47 : 0.5);
      for (var D = full; D >= smallest; D -= 4) {
        for (var off = 0; off <= H * 0.3; off += 4) {
          if (clear(D, want + off, boxes, name)) return { compact: compact, bottom: bottom, D: D, top: want + off, name: name };
          if (off && clear(D, want - off, boxes, name)) return { compact: compact, bottom: bottom, D: D, top: want - off, name: name };
        }
      }
      return null;
    };

    var layout = function () {
      root.classList.remove('static-hero');
      hero.classList.remove('is-compact');
      rolling = false;
      if (!reduce.matches && !printing) {
        W = stage.clientWidth; H = stage.clientHeight;
        var mobile = W < 700, tablet = !mobile && W < 1000;
        R = mobile ? W * 0.95 : Math.min(W * 0.5, H * 1.02);
        cx = W / 2;
        step = mobile ? 44 : Math.asin(Math.min(0.95, (W * (tablet ? 0.33 : 0.28)) / R)) * 180 / Math.PI;
        var full = 0.95 * (mobile ? W * 0.66 : tablet ? W * 0.34 : Math.min(W * 0.26, H * 0.46));
        var smallest = Math.min(full, mobile ? 130 : 170);

        // Keep the normal text unless smaller text makes room for noticeably bigger bowls.
        var fit = attempt(false, full, smallest, mobile);
        if (!fit || fit.D < full * 0.85) {
          var small = attempt(true, full, smallest, mobile);
          if (small && (!fit || small.D > fit.D + 16)) fit = small;
        }
        if (fit) {
          rolling = true;
          hero.classList.toggle('is-compact', fit.compact);
          label.style.setProperty('--label-bottom', fit.bottom);
          size = fit.D * FRAME;
          cy = fit.top + R;
          // Push the circling words outward if they'd touch the bowl's name. If there's no room, hide them.
          var up = cy - fit.name.t, side = (fit.name.r - fit.name.l) / 2;
          ringScale = Math.max(1, (Math.sqrt(up * up + side * side) + 14) / (R * 0.784));
          ring.style.visibility = ringScale > 1.16 ? 'hidden' : '';
          [pad, ring].forEach(function (el) {
            el.style.width = el.style.height = (2 * R) + 'px';
            el.style.left = (cx - R) + 'px';
            el.style.top = (cy - R) + 'px';
          });
          bowls.forEach(function (b) { b.style.width = b.style.height = size + 'px'; });
        }
      }
      if (!rolling) {
        hero.classList.remove('is-compact');
        root.classList.add('static-hero');
        bowls.forEach(function (b) { b.removeAttribute('style'); });
      }
    };

    var progress = function () {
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
      if (!rolling) return;
      var p = progress(), i = p * (bowls.length - 1);
      bowls.forEach(function (b, k) {
        var d = k - i, q = spot(d, cy - R);
        b.style.transform = 'translate(' + (q.x - size / 2).toFixed(1) + 'px,' + (q.y - size / 2).toFixed(1) + 'px) rotate(' + q.turn.toFixed(2) + 'deg) scale(' + q.s.toFixed(3) + ')';
        b.style.opacity = clamp(1 - (Math.abs(d) - 1.9) / 0.7, 0, 1).toFixed(3);
        b.style.zIndex = String(10 - Math.round(Math.abs(d) * 2));
      });
      ring.style.transform = 'rotate(' + (-p * 80).toFixed(2) + 'deg) scale(' + ringScale.toFixed(3) + ')';
      pad.style.transform = 'rotate(' + (-62 + p * 14).toFixed(2) + 'deg)';
      var k = Math.round(i);
      if (k !== cur) { cur = k; setLabel(k); }
      label.classList.toggle('moved', p > 0.02);
    };

    relayout = function () { placeDock(); layout(); parade(); };
    relayout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout); // the real fonts change the text's size
    if (reduce.addEventListener) reduce.addEventListener('change', relayout);

    // Print the still bowls, then go back to the same spot on the page.
    var printY = 0;
    window.addEventListener('beforeprint', function () {
      if (!printing) printY = window.scrollY;
      printing = true;
      relayout();
    });
    window.addEventListener('afterprint', function () {
      printing = false;
      relayout();
      window.scrollTo({ top: printY, behavior: 'instant' });
    });
  }

  /* ---------- Resizing: redo the layout and keep the visitor's place ---------- */
  var parts = $$('main > section, .site-footer'), place = null;
  var lastW = window.innerWidth, lastH = window.innerHeight;
  var touch = window.matchMedia('(pointer: coarse)');
  function savePlace() {
    if (window.innerWidth !== lastW) return; // mid-rotation, so keep the spot saved before it
    place = null;
    if (window.scrollY < 10) return;
    var y = window.innerHeight / 3;
    parts.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) place = { el: el, part: (y - r.top) / r.height };
    });
  }
  window.addEventListener('resize', function () {
    var turned = window.innerWidth !== lastW;
    // On phones, the browser's bars slide in and out as you scroll. That isn't a real resize.
    if (!turned && (touch.matches || window.innerHeight === lastH)) return;
    lastW = window.innerWidth;
    lastH = window.innerHeight;
    if (relayout) relayout();
    if (turned && place) {
      var r = place.el.getBoundingClientRect();
      window.scrollBy({ top: r.top + place.part * r.height - window.innerHeight / 3, behavior: 'instant' });
    }
    onScroll();
  });

  /* ---------- Noodle video: repeats while it's on screen ---------- */
  var media = $('.reviews-media');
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

    // If the browser can't play the video, leave the picture and hide the button. An error on <source> doesn't reach
    // <video>, so listen to both.
    var broken = false;
    var fail = function () {
      broken = true;
      btn.style.display = 'none';
    };
    video.addEventListener('error', fail);
    $$('source', video).forEach(function (s) { s.addEventListener('error', fail); });
    if (video.error || video.networkState === 3) fail(); // 3: nothing here it can play

    var prime = function () {
      if (primed) return;
      primed = true;
      video.setAttribute('preload', 'auto');
      if (!reduce.matches) video.setAttribute('poster', video.getAttribute('data-start-poster'));
      video.load();
    };

    var tryPlay = function () {
      if (userPaused || broken || reduce.matches) return;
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
      savePlace();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  placeDock();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeDock);

  /* ---------- Hours: mark today (Sheridan time) ---------- */
  var hours = $('.hours');
  if (hours && window.Intl) {
    try {
      var today = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'America/Los_Angeles' }).format(new Date());
      $$('tr[data-days]', hours).forEach(function (tr) {
        if (tr.getAttribute('data-days').split(' ').indexOf(today) > -1) {
          tr.classList.add('today');
          var th = $('th', tr);
          th.insertAdjacentHTML('beforeend', ' <span class="today-badge">Today</span>');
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
    var center = function (a, smooth) {
      list.scrollTo({ left: a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2, behavior: smooth && !reduce.matches ? 'smooth' : 'auto' });
    };
    links.forEach(function (a) { a.addEventListener('focus', function () { center(a, false); }); });
    var mark = function (id) {
      links.forEach(function (a) { a.removeAttribute('aria-current'); });
      var a = byId[id];
      if (!a) return;
      a.setAttribute('aria-current', 'true');
      if (!list.contains(document.activeElement)) center(a, true); // don't move the tab someone is focused on
    };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) mark(e.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('.cat[id]').forEach(function (s) { io.observe(s); });
  }
})();
