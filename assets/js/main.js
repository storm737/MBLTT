/* =========================================================
   MB LTT — main.js
   GSAP + ScrollTrigger + Lenis + instant EN/SR switching
   ========================================================= */
(function () {
  'use strict';

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined';
  // Touch devices keep their native momentum scrolling — it is smoother than
  // anything a JS scroll loop can do, and it frees the main thread.
  var TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  if (hasGSAP && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  /* ---------------------------------------------------
     Split text into .word > .char (spaces preserved)
     --------------------------------------------------- */
  function splitText(el) {
    var text = el.textContent.replace(/\s+/g, ' ').trim();
    var words = text.split(' ');
    el.textContent = '';

    words.forEach(function (word, wi) {
      var wEl = document.createElement('span');
      wEl.className = 'word';
      for (var i = 0; i < word.length; i++) {
        var cEl = document.createElement('span');
        cEl.className = 'char';
        cEl.textContent = word[i];
        wEl.appendChild(cEl);
      }
      el.appendChild(wEl);
      if (wi < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
    return el.querySelectorAll('.char');
  }

  // Registry so headings can be re-split when the language changes.
  var headings = [];
  document.querySelectorAll('.main-animated-text').forEach(function (el) {
    splitText(el);
    headings.push({ el: el, hero: true, revealed: false });
  });
  document.querySelectorAll('.animated-text').forEach(function (el) {
    splitText(el);
    headings.push({ el: el, hero: false, revealed: false });
  });

  function findHeading(el) {
    for (var i = 0; i < headings.length; i++) if (headings[i].el === el) return headings[i];
    return null;
  }

  function revealChars(el, quick) {
    var chars = el.querySelectorAll('.char');
    if (!hasGSAP || REDUCED) {
      chars.forEach(function (c) { c.style.transform = 'none'; });
      return;
    }
    gsap.fromTo(chars,
      { scaleY: 0 },
      {
        scaleY: 1,
        duration: quick ? 0.5 : 0.8,
        ease: 'power3.out',
        stagger: quick ? 0.006 : 0.015,
        overwrite: true
      });
  }

  /* ---------------------------------------------------
     i18n
     --------------------------------------------------- */
  var I18N = {
    lang: 'en',
    dict: window.MBLTT_TRANSLATIONS || { en: {}, sr: {} },

    t: function (key) {
      var d = this.dict[this.lang] || {};
      var v = d[key];
      if (v == null) v = (this.dict.en || {})[key];
      if (v == null) return key;
      return String(v).replace('{year}', new Date().getFullYear());
    },

    stored: function () {
      try { return localStorage.getItem('mbltt-lang'); } catch (e) { return null; }
    },

    save: function (lang) {
      try { localStorage.setItem('mbltt-lang', lang); } catch (e) {}
    },

    apply: function (lang, animate) {
      if (!this.dict[lang]) lang = 'en';
      this.lang = lang;
      document.documentElement.lang = lang;

      var self = this;

      // text nodes
      document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var value = self.t(el.getAttribute('data-i18n'));
        var h = findHeading(el);
        if (h) {
          // split headings must be rebuilt, then put back into the
          // reveal state they were already in
          el.textContent = value;
          splitText(el);
          if (h.revealed) revealChars(el, true);
          else if (hasGSAP && !REDUCED) gsap.set(el.querySelectorAll('.char'), { scaleY: 0 });
        } else {
          el.textContent = value;
        }
      });

      // attributes
      document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
        el.setAttribute('alt', self.t(el.getAttribute('data-i18n-alt')));
      });
      document.querySelectorAll('[data-i18n-aria-label]').forEach(function (el) {
        el.setAttribute('aria-label', self.t(el.getAttribute('data-i18n-aria-label')));
      });
      document.querySelectorAll('[data-i18n-content]').forEach(function (el) {
        el.setAttribute('content', self.t(el.getAttribute('data-i18n-content')));
      });

      // burger label depends on menu state, not just language
      syncBurgerLabel();
      syncToggle(lang, animate);

      // copy length changed -> every trigger position is stale
      if (window.ScrollTrigger) ScrollTrigger.refresh();

      document.dispatchEvent(new CustomEvent('mbltt:langchange', { detail: { lang: lang } }));
    }
  };

  /* ---------------------------------------------------
     Language toggle
     --------------------------------------------------- */
  var langToggle = document.getElementById('langToggle');

  function syncToggle(lang, animate) {
    if (!langToggle) return;
    var btns = langToggle.querySelectorAll('.lang__btn');
    var thumb = langToggle.querySelector('.lang__thumb');
    var index = 0;

    btns.forEach(function (b, i) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) index = i;
    });

    if (thumb) {
      if (!animate) thumb.style.transition = 'none';
      thumb.style.transform = 'translateX(' + (index * 100) + '%)';
      if (!animate) {
        void thumb.offsetWidth; // flush, then restore the transition
        thumb.style.transition = '';
      }
    }
  }

  if (langToggle) {
    langToggle.addEventListener('click', function (e) {
      var btn = e.target.closest('.lang__btn');
      if (!btn) return;
      var lang = btn.getAttribute('data-lang');
      if (lang === I18N.lang) return;
      I18N.save(lang);
      I18N.apply(lang, true);
    });
  }

  /* ---------------------------------------------------
     Smooth scroll (Lenis) wired into ScrollTrigger
     --------------------------------------------------- */
  var lenis = null;
  if (typeof window.Lenis !== 'undefined' && !REDUCED && !TOUCH) {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
    if (hasGSAP) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      requestAnimationFrame(function raf(t) { lenis.raf(t); requestAnimationFrame(raf); });
    }
  }

  function scrollToTarget(el) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: -10, duration: 1.2 });
    else el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href || href === '#') return;
    var target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    closeMenu();
    scrollToTarget(target);
  });

  /* ---------------------------------------------------
     Preloader
     --------------------------------------------------- */
  var preloader = document.getElementById('preloader');
  var countEl = document.getElementById('preloaderCount');
  var fillEl = document.getElementById('preloaderFill');

  var heroRevealed = false;
  function revealHero() {
    if (heroRevealed) return;
    heroRevealed = true;
    headings.forEach(function (h) {
      if (h.hero && !(preloader && preloader.contains(h.el))) h.revealed = true;
    });
    if (!hasGSAP || REDUCED) return;

    headings.filter(function (h) {
      return h.hero && !(preloader && preloader.contains(h.el));
    }).forEach(function (h, i) {
      gsap.to(h.el.querySelectorAll('.char'), {
        scaleY: 1, duration: 0.85, ease: 'power3.out', stagger: 0.022, delay: i * 0.06
      });
    });

    gsap.to('.hero .opacity-block', {
      opacity: 1, y: 0, duration: 0.9, ease: 'power2.out', stagger: 0.1, delay: 0.35
    });
  }

  var preloaderDone = false;

  // Idempotent teardown — also the escape hatch if the timeline never runs
  // (e.g. the page was opened in a background tab, so rAF is parked).
  function finishPreloader(instant) {
    if (preloaderDone) return;
    preloaderDone = true;
    document.body.classList.remove('is-locked');
    if (lenis) lenis.start();
    revealHero();
    if (preloader) {
      if (instant && hasGSAP) gsap.set(preloader, { yPercent: -100 });
      preloader.classList.add('is-done');
      preloader.remove();
    }
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }

  function runPreloader() {
    if (!preloader) { finishPreloader(true); return; }
    if (!hasGSAP || REDUCED) { finishPreloader(true); return; }

    // Failsafe: never leave the visitor staring at a locked white screen.
    setTimeout(function () { finishPreloader(true); }, 5000);

    document.body.classList.add('is-locked');
    if (lenis) lenis.stop();

    var pre = headings.filter(function (h) { return preloader.contains(h.el); });
    var counter = { v: 0 };
    var tl = gsap.timeline();

    pre.forEach(function (h) {
      tl.to(h.el.querySelectorAll('.char'),
        { scaleY: 1, duration: 0.7, ease: 'power3.out', stagger: 0.03 }, 0.05);
    });

    tl.to(counter, {
      v: 100,
      duration: 1.6,
      ease: 'power2.inOut',
      onUpdate: function () {
        var v = Math.round(counter.v);
        if (countEl) countEl.textContent = v + '%';
        if (fillEl) fillEl.style.transform = 'scaleX(' + (counter.v / 100).toFixed(4) + ')';
      }
    }, 0);

    tl.to(preloader, {
      yPercent: -100,
      duration: 0.9,
      ease: 'expo.inOut',
      onStart: function () {
        if (preloaderDone) return;
        document.body.classList.remove('is-locked');
        if (lenis) lenis.start();
        revealHero();
      },
      onComplete: function () { finishPreloader(false); }
    }, '+=0.15');
  }

  /* ---------------------------------------------------
     Scroll-triggered reveals
     --------------------------------------------------- */
  function initReveals() {
    if (!hasGSAP || !window.ScrollTrigger || REDUCED) {
      document.querySelectorAll('.opacity-block').forEach(function (el) { el.style.opacity = 1; });
      document.querySelectorAll('.char').forEach(function (el) { el.style.transform = 'none'; });
      headings.forEach(function (h) { h.revealed = true; });
      return;
    }

    // headings: per-character scaleY reveal, re-queried each time so a
    // language switch (which rebuilds the chars) stays wired up
    headings.filter(function (h) { return !h.hero; }).forEach(function (h) {
      var st = ScrollTrigger.create({
        trigger: h.el,
        start: 'top 88%',
        onEnter: function () { h.revealed = true; revealChars(h.el); }
      });
      if (st.progress > 0 || st.isActive) { h.revealed = true; revealChars(h.el); }
    });

    // generic fade-up blocks (hero ones handled by the preloader timeline)
    document.querySelectorAll('.opacity-block').forEach(function (el) {
      if (el.closest('.hero')) { gsap.set(el, { y: 24 }); return; }
      gsap.fromTo(el,
        { opacity: 0, y: 24 },
        {
          opacity: 1, y: 0, duration: 0.85, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 92%' }
        });
    });

    // Big rounded cards scale in. Desktop only: one of them wraps the playing
    // hero video, and re-rasterising that on every scroll frame is the single
    // jankiest thing we could ask a phone GPU to do.
    var scaleBlocks = function () {
      document.querySelectorAll('.scale-block').forEach(function (el) {
        gsap.fromTo(el,
          { scale: 0.94, yPercent: 3 },
          {
            scale: 1, yPercent: 0, ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'top 55%', scrub: 0.6 }
          });
      });
    };

    if (gsap.matchMedia) gsap.matchMedia().add('(min-width: 1101px)', scaleBlocks);
    else scaleBlocks();
  }

  /* ---------------------------------------------------
     Number counters
     --------------------------------------------------- */
  function initCounters() {
    document.querySelectorAll('[data-count]').forEach(function (el) {
      var target = parseFloat(el.dataset.count) || 0;
      if (!hasGSAP || !window.ScrollTrigger || REDUCED) { el.textContent = target; return; }
      var obj = { v: 0 };
      gsap.to(obj, {
        v: target, duration: 1.6, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 92%' },
        onUpdate: function () { el.textContent = Math.round(obj.v); }
      });
    });
  }

  /* ---------------------------------------------------
     Advantages — progress bar + active card
     --------------------------------------------------- */
  function initAdvantages() {
    var box = document.getElementById('advScroll');
    var fill = document.getElementById('advFill');
    if (!box || !fill) return;
    var items = box.querySelectorAll('.advantages__item');
    if (!items.length) return;

    if (!hasGSAP || !window.ScrollTrigger || REDUCED) { fill.style.transform = 'scaleX(1)'; return; }

    ScrollTrigger.create({
      trigger: box,
      start: 'top 75%',
      end: 'bottom 75%',
      onUpdate: function (self) {
        fill.style.transform = 'scaleX(' + self.progress.toFixed(4) + ')';
      }
    });

    items.forEach(function (item) {
      ScrollTrigger.create({
        trigger: item,
        start: 'top 65%',
        end: 'bottom 55%',
        onToggle: function (self) { item.classList.toggle('is-active', self.isActive); }
      });
    });
  }

  /* ---------------------------------------------------
     Services — stacked cards driven by a tall scroller
     --------------------------------------------------- */
  function initServices() {
    var scroller = document.getElementById('servicesScroller');
    var wrap = document.getElementById('servicesItems');
    var fill = document.getElementById('svcFill');
    var current = document.getElementById('svcCurrent');
    if (!scroller || !wrap) return;

    var cards = Array.prototype.slice.call(wrap.querySelectorAll('.services__item'));
    var n = cards.length;
    if (n < 2) return;

    function flatten() {
      cards.forEach(function (c) { c.style.transform = 'none'; });
      if (fill) fill.style.transform = 'scaleX(1)';
      if (current) current.textContent = '01';
    }

    if (!hasGSAP || !window.ScrollTrigger || REDUCED || !gsap.matchMedia) {
      flatten();
      return;
    }

    var steps = n - 1;

    // matchMedia so a resize/rotation across the breakpoint rebuilds (and
    // reverts) the stack instead of stranding the cards off-screen.
    gsap.matchMedia().add('(min-width: 1101px)', function () {
      cards.forEach(function (c, i) {
        c.style.zIndex = String(i + 1);
        // y:0 is required — the CSS fallback sets translateY(102%), which GSAP
        // would otherwise read as a px offset and stack on top of yPercent.
        gsap.set(c, { y: 0, yPercent: i === 0 ? 0 : 102 });
      });

      function apply(p) {
        for (var i = 1; i < n; i++) {
          var local = p * steps - (i - 1);
          local = local < 0 ? 0 : (local > 1 ? 1 : local);
          gsap.set(cards[i], { y: 0, yPercent: 102 * (1 - local) });
        }
        var idx = Math.min(n - 1, Math.max(0, Math.round(p * steps)));
        if (current) current.textContent = ('0' + (idx + 1)).slice(-2);
        if (fill) fill.style.transform = 'scaleX(' + ((1 / n) + p * ((n - 1) / n)).toFixed(4) + ')';
      }

      ScrollTrigger.create({
        trigger: scroller,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: function (self) { apply(self.progress); },
        onRefresh: function (self) { apply(self.progress); }
      });

      apply(0);

      return function () {
        cards.forEach(function (c) { c.style.zIndex = ''; c.style.transform = ''; });
      };
    });
  }

  /* ---------------------------------------------------
     Header — stick / hide on scroll
     --------------------------------------------------- */
  function initHeader() {
    var header = document.getElementById('header');
    if (!header) return;
    var last = 0;
    var ticking = false;

    function update() {
      ticking = false;
      var y = window.scrollY || document.documentElement.scrollTop;
      header.classList.toggle('is-stuck', y > 40);
      if (!document.body.classList.contains('is-menu-open')) {
        header.classList.toggle('is-hidden', y > last && y > 260);
      }
      last = y;
    }

    // coalesce to one class update per frame instead of one per scroll event
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    if (lenis) lenis.on('scroll', onScroll);
    else window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  /* ---------------------------------------------------
     Fullscreen menu
     --------------------------------------------------- */
  var menu = document.getElementById('menu');
  var burger = document.getElementById('burger');
  var header = document.getElementById('header');

  function syncBurgerLabel() {
    if (!burger) return;
    var open = !!(menu && menu.classList.contains('is-open'));
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', I18N.t(open ? 'nav.menuClose' : 'nav.menuOpen'));
  }

  function closeMenu() {
    if (!menu || !menu.classList.contains('is-open')) return;
    menu.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    if (header) header.classList.remove('is-menu-open');
    document.body.classList.remove('is-menu-open', 'is-locked');
    syncBurgerLabel();
    if (lenis) lenis.start();
    resumeHeroVideo();
  }

  function openMenu() {
    if (!menu) return;
    menu.classList.add('is-open');
    menu.setAttribute('aria-hidden', 'false');
    if (header) { header.classList.add('is-menu-open'); header.classList.remove('is-hidden'); }
    document.body.classList.add('is-menu-open', 'is-locked');
    syncBurgerLabel();
    if (lenis) lenis.stop();
  }

  if (burger) {
    burger.addEventListener('click', function () {
      if (menu && menu.classList.contains('is-open')) closeMenu(); else openMenu();
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });

  /* ---------------------------------------------------
     Form + misc
     --------------------------------------------------- */
  function initForm() {
    var form = document.getElementById('contactForm');
    var note = document.getElementById('formNote');
    if (!form) return;

    var submit = form.querySelector('button[type="submit"]');
    var noteKey = null;
    var sending = false;

    function say(key) {
      noteKey = key;
      if (note) note.textContent = I18N.t(key);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (sending) return;

      if (!form.checkValidity()) {
        form.reportValidity();
        say('con.err');
        return;
      }

      var data = new FormData(form);
      data.append('lang', I18N.lang);

      sending = true;
      if (submit) submit.disabled = true;
      say('con.sending');

      fetch(form.getAttribute('action'), { method: 'POST', body: data })
        .then(function (r) { return r.text(); })
        .then(function (text) {
          // Only a well-formed {"ok":true} counts. A 200 carrying anything else
          // means PHP did not run (the handler's source served as a plain file,
          // an HTML error page, …) — reporting that as sent would lose the lead.
          var res = null;
          try { res = JSON.parse(text); } catch (e) { /* not JSON */ }
          if (res && res.ok === true) {
            say('con.ok');
            form.reset();
          } else {
            say('con.fail');
          }
        })
        .catch(function () { say('con.fail'); })
        .finally(function () {
          sending = false;
          if (submit) submit.disabled = false;
        });
    });

    // keep an already-shown message in the newly chosen language
    document.addEventListener('mbltt:langchange', function () {
      if (noteKey && note) note.textContent = I18N.t(noteKey);
    });
  }

  /* ---------------------------------------------------
     Hero video
     --------------------------------------------------- */
  // Set by initHeroVideo; called when the fullscreen menu closes.
  var resumeHeroVideo = function () {};

  function initHeroVideo() {
    var v = document.getElementById('heroVideo');
    if (!v) return;

    if (REDUCED) {
      // leave the poster frame showing instead of moving footage
      v.removeAttribute('autoplay');
      v.pause();
      return;
    }

    function tryPlay() {
      var p = v.play();
      if (p && p.catch) p.catch(function () { /* blocked until interaction — poster stays */ });
    }

    tryPlay();
    v.addEventListener('loadeddata', tryPlay, { once: true });

    // Opening the menu locks the body to 100vh, which collapses the layout and
    // trips the observer below into pausing. Resume explicitly on close rather
    // than waiting for the observer to fire a second time.
    resumeHeroVideo = tryPlay;

    // don't decode frames while it is scrolled out of view
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) tryPlay(); else v.pause();
        });
      }, { threshold: 0.05 }).observe(v);
    }
  }

  function initMisc() {
    var top = document.getElementById('toTop');
    if (top) {
      top.addEventListener('click', function () {
        if (lenis) lenis.scrollTo(0, { duration: 1.2 });
        else window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
      });
    }
  }

  /* ---------------------------------------------------
     Boot
     --------------------------------------------------- */
  function boot() {
    window.__mblttBooted = true;

    initHeader();
    initReveals();
    initCounters();
    initAdvantages();
    initServices();
    initForm();
    initHeroVideo();
    initMisc();

    // Language before the preloader so the hero reveals in the right one.
    // The page's own <html lang> is authoritative: /en/ is a real, separately
    // indexed page, so landing there must not be overridden by a stored choice.
    // On the Serbian root, a previously toggled preference still wins.
    var pageLang = (document.documentElement.getAttribute('lang') || 'sr').toLowerCase();
    var start = pageLang === 'en' ? 'en' : (I18N.stored() === 'en' ? 'en' : 'sr');
    I18N.apply(start, false);

    runPreloader();

    if (window.ScrollTrigger) {
      window.addEventListener('load', function () { ScrollTrigger.refresh(); });
      var rt;
      window.addEventListener('resize', function () {
        clearTimeout(rt);
        rt = setTimeout(function () { ScrollTrigger.refresh(); }, 200);
      });
    }

    window.MBLTT = { i18n: I18N };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
