/* Taktelio Startseite – Entwurf v4-g: Animationen (GSAP 3.15.1 + ScrollTrigger, lokal)
   Ohne GSAP oder bei prefers-reduced-motion bleiben alle Endzustaende sichtbar;
   Zustaende werden erst hier per gsap.set/from gesetzt, nie dauerhaft per CSS versteckt. */
(function () {
  'use strict';
  var d = document;
  var G = window.gsap, ST = window.ScrollTrigger;
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var canAnim = !!(G && ST);

  /* Mobiles Menue – laeuft unabhaengig von GSAP */
  var burger = d.querySelector('.burger'), links = d.getElementById('navlinks');
  if (burger && links) {
    burger.addEventListener('click', function () {
      var open = links.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
    });
    links.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        links.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
        burger.setAttribute('aria-label', 'Menü öffnen');
      }
    });
  }

  /* Header wird beim Scrollen kompakter (ohne GSAP, nur CSS-Klasse) */
  var nav = d.querySelector('.nav');
  if (nav) {
    var navTick = false;
    var setNav = function () {
      navTick = false;
      nav.classList.toggle('nav--compact', window.scrollY > 24);
    };
    window.addEventListener('scroll', function () {
      if (!navTick) { navTick = true; window.requestAnimationFrame(setNav); }
    }, { passive: true });
    setNav();
  }

  if (!canAnim) return;
  G.registerPlugin(ST);

  /* FAQ: weiches Auf-/Zuklappen per GSAP. Ohne GSAP oder bei Reduced Motion bleibt details nativ. */
  var faq = d.querySelector('.faq');
  if (faq && !reduce) {
    faq.classList.add('is-js');
    faq.querySelectorAll('details').forEach(function (det) {
      var sum = det.querySelector('summary');
      var body = det.querySelector('.faq__a');
      var ic = det.querySelector('.faq__ic');
      var busy = false;
      if (det.open && ic) G.set(ic, { rotate: 45 });
      sum.addEventListener('click', function (e) {
        e.preventDefault();
        if (busy || !body) return;
        busy = true;
        var done = function () { busy = false; };
        if (!det.open) {
          det.open = true;
          G.fromTo(body,
            { height: 0, opacity: 0, paddingBottom: 0, overflow: 'hidden' },
            { height: 'auto', opacity: 1, paddingBottom: 20, duration: 0.34, ease: 'power2.out',
              onComplete: function () { G.set(body, { clearProps: 'height,opacity,paddingBottom,overflow' }); done(); } });
          if (ic) G.to(ic, { rotate: 45, duration: 0.3, ease: 'power2.out' });
        } else {
          G.to(body, { height: 0, opacity: 0, paddingBottom: 0, overflow: 'hidden', duration: 0.28, ease: 'power2.in',
            onComplete: function () {
              det.open = false;
              G.set(body, { clearProps: 'height,opacity,paddingBottom,overflow' });
              done();
            } });
          if (ic) G.to(ic, { rotate: 0, duration: 0.25, ease: 'power2.out' });
        }
      });
    });
  }

  /* Ab hier nur noch Bewegung, und nur wenn der Nutzer sie erlaubt. */
  var mm = G.matchMedia();
  var g = function (sel) { return G.utils.toArray(sel); };
  var cards = g('.hcard');
  var steps = g('.steps .slist');
  var ablauf = d.querySelector('.ablauf');
  var prog = d.querySelector('.ablauf__prog i');

  /* ================= Bewegung ohne Reduced Motion ================= */
  mm.add('(prefers-reduced-motion: no-preference)', function () {

    /* ---------- Count-up ---------- */
    var runCount = function (el) {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      var raw = el.getAttribute('data-count');
      var parts = raw.split(/[\u2013-]/).map(function (s) { return parseInt(s, 10) || 0; });
      var o = { v: 0 };
      G.to(o, {
        v: 1, duration: 0.9, ease: 'power2.out',
        onUpdate: function () {
          el.textContent = parts.map(function (n) { return Math.round(n * o.v); }).join('\u2013');
        },
        onComplete: function () { el.textContent = raw; }
      });
    };

    /* ---------- 1 Hero-Intro (einmalig, ca. 1,3 s) ---------- */
    G.set('.boardbig .draw', { strokeDasharray: 1 });
    var intro = G.timeline({ defaults: { ease: 'power3.out' } });
    intro
      .from('.hero__tag', { opacity: 0, y: 10, duration: 0.4 }, 0)
      .from('.hero h1 span', { opacity: 0, y: 38, duration: 0.7, ease: 'power4.out', stagger: 0.08 }, 0.05)
      .from('.hero__lead', { opacity: 0, y: 16, duration: 0.55 }, 0.42)
      .from('.hero__actions', { opacity: 0, y: 14, duration: 0.5 }, 0.5)
      .from('.hero__meta', { opacity: 0, y: 12, duration: 0.5 }, 0.58)
      .from('.b-lines', { opacity: 0, duration: 0.45, ease: 'power2.out' }, 0.2)
      .from('.b-white circle, .b-lime circle', { scale: 0, transformOrigin: '50% 50%', duration: 0.45, ease: 'back.out(2.2)', stagger: 0.035 }, 0.3)
      .fromTo('.boardbig .draw', { strokeDashoffset: 1, opacity: 0 },
        { strokeDashoffset: 0, opacity: 1, duration: 0.7, ease: 'power2.inOut', stagger: 0.14 }, 0.5)
      .from('.hero__phone', { opacity: 0, y: 30, rotate: -14, scale: 0.92, duration: 0.75 }, 0.34)
      .from('.hcard__float', { opacity: 0, y: 26, scale: 0.94, duration: 0.45, ease: 'power2.out', stagger: 0.08 }, 0.66)
      .from('.vchip', { opacity: 0, y: 8, duration: 0.35, ease: 'power2.out', stagger: 0.06 }, 0.82);

    var heroNums = g('.hero [data-count]');
    G.delayedCall(0.95, function () { heroNums.forEach(runCount); });
    g('[data-count]').forEach(function (el) {
      if (el.closest('.hero')) return;
      ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: function () { runCount(el); } });
    });

    /* ---------- 2 Taktikboard-Spielzug als Loop (ca. 9 s) ---------- */
    var ball = d.querySelector('.b-ball');
    var p1 = d.getElementById('g-pass-1'), p2 = d.getElementById('g-pass-2');
    var t1 = d.querySelector('.b-t1'), t2 = d.querySelector('.b-t2');
    if (ball && p1 && p2 && t1 && t2) {
      var along = function (tl, path, startT, dur) {
        var len = path.getTotalLength();
        var o = { t: 0 };
        tl.to(o, {
          t: 1, duration: dur, ease: 'power1.inOut',
          onUpdate: function () {
            var pt = path.getPointAtLength(len * o.t);
            G.set(ball, { x: pt.x - 322, y: pt.y - 278 });
          }
        }, startT);
      };
      var pulse = function (tl, el, startT) {
        tl.fromTo(el, { scale: 1, transformOrigin: '50% 50%' },
          { scale: 1.35, duration: 0.22, yoyo: true, repeat: 1, ease: 'sine.out', immediateRender: false }, startT);
      };
      var loop = G.timeline({ repeat: -1, delay: 2.2 });
      loop
        .set(ball, { x: 0, y: 0, opacity: 0 }, 0)
        .to(ball, { opacity: 1, duration: 0.2, ease: 'none' }, 0.1)
        .fromTo(p1, { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: 1.8, ease: 'power1.inOut' }, 0.3);
      along(loop, p1, 0.3, 1.8);
      pulse(loop, t1, 2.1);
      loop
        .to(ball, { opacity: 0, duration: 0.12, ease: 'none' }, 2.9)
        .set(ball, { x: -30, y: -106 }, 3.02)
        .to(ball, { opacity: 1, duration: 0.12, ease: 'none' }, 3.05)
        .fromTo(p2, { strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0, opacity: 1, duration: 1.8, ease: 'power1.inOut' }, 3.2);
      along(loop, p2, 3.2, 1.8);
      pulse(loop, t2, 5.0);
      loop
        .to(ball, { opacity: 0, duration: 0.15, ease: 'none' }, 5.8)
        .to([p1, p2], { opacity: 0, duration: 0.4, ease: 'none' }, 6.1)
        .set([p1, p2], { strokeDashoffset: 1 }, 6.55)
        .set(ball, { x: 0, y: 0 }, 6.6)
        .to({}, { duration: 0.01 }, 8.99);

      var heroEl = d.querySelector('.hero');
      if (heroEl) {
        var hr = heroEl.getBoundingClientRect();
        var heroVisible = hr.bottom > 0 && hr.top < window.innerHeight;
        ST.create({
          trigger: heroEl, start: 'top bottom', end: 'bottom top',
          onToggle: function (self) {
            if (self.isActive) loop.play(); else loop.pause();
            heroVisible = self.isActive;
          }
        });
        if (!heroVisible) loop.pause();
      }
    }

    /* ---------- 3.1 F-Karten: sanftes Schweben (versetzt) ---------- */
    cards.forEach(function (c, i) {
      var f = c.querySelector('.hcard__float');
      if (f) G.to(f, { y: -(4 + (i % 3) * 2), duration: 6.4 + i * 1.1, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.5 + i * 0.35 });
    });

    /* ---------- 4 Scroll-Reveals (einmalig, nicht in der Hero) ---------- */
    var revealItems = g('[data-reveal]').filter(function (el) { return !el.closest('.hero') && !el.closest('.steps'); });
    G.set(revealItems, { opacity: 0, y: 20 });
    ST.batch(revealItems, {
      start: 'top 88%', once: true,
      onEnter: function (batch) {
        G.to(batch, {
          opacity: 1, y: 0, duration: 0.7, ease: 'power2.out', stagger: 0.07, overwrite: true,
          onComplete: function () { G.set(batch, { clearProps: 'opacity,transform' }); }
        });
      }
    });

    /* ---------- 7 Limetten-Marquee: gleichmaessig, pausiert bei Hover und offscreen ---------- */
    var ticker = d.querySelector('.ticker'), track = d.querySelector('.ticker__track');
    if (ticker && track) {
      var marquee = G.to(track, { xPercent: -50, duration: 34, ease: 'none', repeat: -1 });
      var hovered = false;
      var tr = ticker.getBoundingClientRect();
      var inView = tr.bottom > 0 && tr.top < window.innerHeight;
      var sync = function () { if (hovered || !inView) marquee.pause(); else marquee.play(); };
      ticker.addEventListener('mouseenter', function () { hovered = true; sync(); });
      ticker.addEventListener('mouseleave', function () { hovered = false; sync(); });
      ST.create({
        trigger: ticker, start: 'top bottom', end: 'bottom top',
        onToggle: function (self) { inView = self.isActive; sync(); }
      });
      if (!inView) marquee.pause();
    }

    window.addEventListener('load', function () { ST.refresh(); });
  });

  /* ================= 3.2 F-Karten: Hover-Lift + Maus-Parallax (nur Desktop mit Zeiger) ================= */
  mm.add('(prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine)', function () {
    var visual = d.querySelector('.hero__visual');
    if (!visual || !cards.length) return;
    var movers = cards.map(function (c) {
      return { qx: G.quickTo(c, 'x', { duration: 0.6, ease: 'power3.out' }), qy: G.quickTo(c, 'y', { duration: 0.6, ease: 'power3.out' }) };
    });
    var onMove = function (e) {
      var r = visual.getBoundingClientRect();
      var nx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      var ny = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      movers.forEach(function (m) { m.qx(nx * -6); m.qy(ny * -6); });
    };
    var onLeave = function () { movers.forEach(function (m) { m.qx(0); m.qy(0); }); };
    visual.addEventListener('mousemove', onMove);
    visual.addEventListener('mouseleave', onLeave);
    cards.forEach(function (c) {
      var inner = c.querySelector('.hcard__in');
      if (!inner) return;
      c.addEventListener('mouseenter', function () { G.to(inner, { y: -6, scale: 1.02, duration: 0.3, ease: 'power2.out', overwrite: 'auto' }); });
      c.addEventListener('mouseleave', function () { G.to(inner, { y: 0, scale: 1, duration: 0.4, ease: 'power2.out', overwrite: 'auto' }); });
    });
    return function () {
      visual.removeEventListener('mousemove', onMove);
      visual.removeEventListener('mouseleave', onLeave);
    };
  });

  /* ================= 6 Sticky-Ablauf (Desktop) ================= */
  mm.add('(prefers-reduced-motion: no-preference) and (min-width: 841px)', function () {
    if (!ablauf || steps.length < 3) return;
    ablauf.classList.add('is-story');
    G.set(steps, { opacity: 0, y: 28 });
    var tl = G.timeline({
      defaults: { ease: 'power2.out' },
      scrollTrigger: { trigger: ablauf, start: 'top 120px', end: '+=1400', pin: true, scrub: 0.6, anticipatePin: 1, invalidateOnRefresh: true }
    });
    tl.to(steps[0], { opacity: 1, y: 0, duration: 0.5 }, 0.05)
      .to(steps[0], { opacity: 0, y: -22, duration: 0.35 }, 1.0)
      .to(steps[1], { opacity: 1, y: 0, duration: 0.5 }, 1.15)
      .to(steps[1], { opacity: 0, y: -22, duration: 0.35 }, 2.0)
      .to(steps[2], { opacity: 1, y: 0, duration: 0.5 }, 2.15)
      .to({}, { duration: 0.6 }, 2.65);
    if (prog) tl.fromTo(prog, { scaleX: 0 }, { scaleX: 1, duration: 3.25, ease: 'none' }, 0);
    return function () { ablauf.classList.remove('is-story'); };
  });

  /* ================= 6 Ablauf auf Mobil/Tablet: normale Stapelung mit Reveal ================= */
  mm.add('(prefers-reduced-motion: no-preference) and (max-width: 840px)', function () {
    if (!steps.length) return;
    G.set(steps, { opacity: 0, y: 20 });
    ST.batch(steps, {
      start: 'top 88%', once: true,
      onEnter: function (b) {
        G.to(b, {
          opacity: 1, y: 0, duration: 0.6, ease: 'power2.out', stagger: 0.07,
          onComplete: function () { G.set(b, { clearProps: 'opacity,transform' }); }
        });
      }
    });
  });
})();
