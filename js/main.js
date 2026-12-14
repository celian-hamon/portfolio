/*
  Horizontal scroll engine.
  The page keeps a normal vertical scrollbar (so wheel, trackpad, keyboard,
  Page Down and scroll restoration all work). A sticky viewport shows the
  track, and the track is translated sideways by the scroll distance, eased.
*/
(() => {
  'use strict';

  const doc = document.documentElement;
  const mqH = matchMedia('(min-width: 761px) and (min-height: 500px)');
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');

  const scroller = document.getElementById('scroller');
  const track = document.getElementById('track');
  const panels = Array.from(track.children);
  const stops = panels.filter((p) => p.dataset.title);
  const parEls = Array.from(track.querySelectorAll('[data-speed]'));
  const menu = document.getElementById('menu');
  const menuBtn = document.querySelector('.menu-btn');
  const menuLabel = menuBtn.querySelector('.menu-label');
  const menuLinks = Array.from(menu.querySelectorAll('a'));
  const hudCount = document.querySelector('.hud-count');
  const hudTitle = document.querySelector('.hud-title');
  const hudBar = document.querySelector('.hud-bar i');
  const langBtn = document.querySelector('.lang-btn');
  const mark = document.querySelector('.mark');
  const header = document.querySelector('.site-header');
  const hud = document.querySelector('.hud');
  const uiParts = Array.from(document.querySelectorAll('.wordmark, .mark, .head-right, .hud-count, .hud-title, .hud-bar, .hud-hint'));

  const I18N = {
    fr: { title: 'Célian Hamon — Développeur Full-Stack', menu: 'Menu', close: 'Fermer', toggle: 'Switch to English', home: 'Retour au début' },
    en: { title: 'Célian Hamon — Full-Stack Developer', menu: 'Menu', close: 'Close', toggle: 'Passer en français', home: 'Back to the start' },
  };
  let lang = doc.lang === 'en' ? 'en' : 'fr';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const two = (n) => String(n).padStart(2, '0');

  let horizontal = false;
  let maxX = 0;
  let current = 0;
  let lastDrawn = NaN;
  let lastTime = performance.now();
  let starts = [];
  let par = [];
  let active = -1;
  let menuOpen = false;

  // Which menu entry each stop belongs to (project panels light up "Projects").
  const stopMenuLink = [];
  {
    let lastLink = null;
    stops.forEach((s) => {
      const link = menuLinks.find((a) => a.hash === '#' + s.id);
      if (link) lastLink = link;
      stopMenuLink.push(lastLink);
    });
  }

  /* ---------- layout ---------- */
  function measure() {
    let anchor = null;
    if (horizontal && starts.length) {
      let k = 0;
      for (let j = 0; j < starts.length; j++) if (starts[j] <= current + 1) k = j;
      anchor = { k, offset: current - starts[k] };
    }
    horizontal = mqH.matches;
    doc.classList.toggle('is-h', horizontal);

    if (horizontal) {
      const end = panels[panels.length - 1];
      maxX = Math.max(0, end.offsetLeft + end.offsetWidth - window.innerWidth);
      scroller.style.height = maxX + window.innerHeight + 'px';
      starts = stops.map((p) => p.offsetLeft);
      par = parEls.map((el) => {
        const p = el.closest('.panel');
        return { el, speed: parseFloat(el.dataset.speed) || 0, center: p.offsetLeft + p.offsetWidth / 2 };
      });
      if (anchor) window.scrollTo(0, clamp(starts[anchor.k] + anchor.offset, 0, maxX));
      current = clamp(window.scrollY, 0, maxX);
    } else {
      scroller.style.height = '';
      track.style.transform = '';
      parEls.forEach((el) => el.style.removeProperty('--px'));
      starts = stops.map((p) => p.getBoundingClientRect().top + window.scrollY);
    }
    lastDrawn = NaN;
    uiPoints = uiParts.map((el) => {
      const r = el.getBoundingClientRect();
      return { el, x: r.left + r.width / 2, y: r.top + r.height / 2, on: r.width > 0, dark: el.hasAttribute('data-ui') };
    });
    uiUntil = performance.now() + 1500;
  }

  /* ---------- header + HUD: black or white, whichever reads best on what is behind ---------- */
  let uiPoints = [];
  let uiUntil = 0;
  const lumCache = new WeakMap();

  function luminance(el) {
    if (lumCache.has(el)) return lumCache.get(el);
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    let L = null;
    if (m && m.length >= 3 && (m.length < 4 || +m[3] > 0.5)) {
      const [r, g, b] = m.slice(0, 3).map((v) => {
        v /= 255;
        return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    lumCache.set(el, L);
    return L;
  }

  function backdropAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (header.contains(el) || hud.contains(el)) continue;
      const L = luminance(el);
      if (L !== null) return L;
    }
    return 1;
  }

  function updateUi() {
    for (const p of uiPoints) {
      if (!p.on) continue;
      // above this luminance, near-black text has more contrast than white
      const dark = backdropAt(p.x, p.y) > 0.19;
      if (dark === p.dark) continue;
      p.dark = dark;
      if (dark) p.el.setAttribute('data-ui', 'dark');
      else p.el.removeAttribute('data-ui');
    }
  }

  /* ---------- drawing ---------- */
  function drawHorizontal() {
    track.style.transform = `translate3d(${(-current).toFixed(2)}px,0,0)`;

    if (!mqReduce.matches) {
      const mid = current + window.innerWidth / 2;
      const reach = window.innerWidth * 2;
      for (const p of par) {
        const dx = mid - p.center;
        if (Math.abs(dx) < reach) p.el.style.setProperty('--px', (-dx * p.speed).toFixed(1) + 'px');
      }
    }

    hudBar.style.transform = `scaleX(${maxX ? current / maxX : 0})`;
    const line = current + window.innerWidth * 0.5;
    let i = 0;
    for (let k = 0; k < starts.length; k++) if (starts[k] <= line) i = k;
    setActive(i);
    doc.classList.toggle('scrolled', current > 40);
  }

  function drawVertical() {
    const y = window.scrollY;
    const max = doc.scrollHeight - window.innerHeight;
    hudBar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    let i = 0;
    for (let k = 0; k < starts.length; k++) if (starts[k] <= y + window.innerHeight * 0.4) i = k;
    setActive(i);
  }

  function setActive(i) {
    if (i === active) return;
    active = i;
    hudCount.textContent = `${two(i + 1)} / ${two(stops.length)}`;
    hudTitle.textContent = (lang === 'fr' && stops[i].dataset.titleFr) || stops[i].dataset.title;
    menuLinks.forEach((a) => a.removeAttribute('aria-current'));
    if (stopMenuLink[i]) stopMenuLink[i].setAttribute('aria-current', 'true');
  }

  function frame(now) {
    const dt = Math.min(64, now - lastTime);
    lastTime = now;
    let moved = false;
    if (horizontal) {
      const target = clamp(window.scrollY, 0, maxX);
      const d = target - current;
      // frame-rate independent ease toward the scroll position
      const k = 1 - Math.pow(0.88, dt / 16.67);
      current = mqReduce.matches || Math.abs(d) < 0.4 ? target : current + d * k;
      if (current !== lastDrawn) {
        drawHorizontal();
        lastDrawn = current;
        moved = true;
      }
    } else if (window.scrollY !== lastDrawn) {
      drawVertical();
      lastDrawn = window.scrollY;
      moved = true;
    }
    if (moved || now < uiUntil) updateUi();
    requestAnimationFrame(frame);
  }

  /* ---------- navigation ---------- */
  function goTo(el, instant) {
    const panel = el.closest('.panel') || el;
    if (horizontal) {
      const x = clamp(panel.offsetLeft, 0, maxX);
      window.scrollTo({ top: x, behavior: 'auto' });
      if (instant) {
        current = x;
        drawHorizontal();
        lastDrawn = current;
      }
    } else {
      panel.scrollIntoView({ behavior: instant || mqReduce.matches ? 'auto' : 'smooth' });
    }
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = decodeURIComponent(a.hash.slice(1));
    const el = id && document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    const fromMenu = menuOpen;
    if (menuOpen) closeMenu(false);
    goTo(el, fromMenu); // the closing menu hides the jump
    history.replaceState(null, '', '#' + id);
    // keyboard users: move focus to the section they jumped to
    if (e.detail === 0 || a.classList.contains('skip')) {
      const panel = el.closest('.panel') || el;
      panel.setAttribute('tabindex', '-1');
      panel.focus({ preventScroll: true });
    }
  });

  // Tabbing to something off-screen brings it into view.
  document.addEventListener('focusin', (e) => {
    if (!horizontal || menuOpen) return;
    const t = e.target;
    if (!track.contains(t) || t.classList.contains('panel')) return;
    const r = t.getBoundingClientRect();
    if (r.left < 0 || r.right > window.innerWidth) {
      window.scrollTo({ top: clamp(current + r.left - window.innerWidth * 0.3, 0, maxX), behavior: 'auto' });
    }
  });

  // Sideways trackpad swipes and shift+wheel move the page too. Claiming the event stops
  // macOS browsers from also reading the swipe as back/forward, hence the non-passive listener.
  window.addEventListener('wheel', (e) => {
    if (!horizontal || menuOpen) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      if (e.cancelable) e.preventDefault();
      window.scrollBy(0, e.deltaX * (e.deltaMode === 1 ? 16 : 1));
    }
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (menuOpen) {
      if (e.key === 'Escape') closeMenu(true);
      else if (e.key === 'Tab') trapFocus(e);
      return;
    }
    if (!horizontal || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = document.activeElement ? document.activeElement.tagName : '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      window.scrollBy(0, (e.key === 'ArrowRight' ? 1 : -1) * window.innerWidth * 0.45);
    }
  });

  /* ---------- menu ---------- */
  const blockScroll = (e) => {
    if (menu.scrollHeight <= menu.clientHeight + 1) e.preventDefault();
  };

  function openMenu() {
    menuOpen = true;
    uiUntil = performance.now() + 900;
    doc.classList.add('menu-open');
    menu.removeAttribute('inert');
    menu.setAttribute('aria-hidden', 'false');
    menuBtn.setAttribute('aria-expanded', 'true');
    menuLabel.textContent = I18N[lang].close;
    window.addEventListener('wheel', blockScroll, { passive: false });
    window.addEventListener('touchmove', blockScroll, { passive: false });
    menuLinks[0].focus({ preventScroll: true });
  }

  function closeMenu(returnFocus) {
    menuOpen = false;
    uiUntil = performance.now() + 900;
    doc.classList.remove('menu-open');
    menu.setAttribute('inert', '');
    menu.setAttribute('aria-hidden', 'true');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuLabel.textContent = I18N[lang].menu;
    window.removeEventListener('wheel', blockScroll);
    window.removeEventListener('touchmove', blockScroll);
    if (returnFocus) menuBtn.focus({ preventScroll: true });
  }

  function trapFocus(e) {
    const items = [menuBtn, ...menuLinks];
    const first = items[0];
    const last = items[items.length - 1];
    const at = document.activeElement;
    if (!items.includes(at)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  }

  menuBtn.addEventListener('click', () => (menuOpen ? closeMenu(true) : openMenu()));

  /* ---------- language ---------- */
  function applyLang(next) {
    lang = next;
    doc.lang = next;
    try { localStorage.setItem('lang', next); } catch (e) { /* private mode */ }
    const t = I18N[next];
    document.title = t.title;
    langBtn.setAttribute('aria-label', t.toggle);
    mark.setAttribute('aria-label', t.home);
    menuLabel.textContent = menuOpen ? t.close : t.menu;
    active = -1; // refresh the HUD title
  }

  langBtn.addEventListener('click', () => {
    applyLang(lang === 'fr' ? 'en' : 'fr');
    requestAnimationFrame(measure); // text widths changed
  });
  applyLang(lang);

  /* ---------- entrance reveals ---------- */
  const reveals = Array.from(document.querySelectorAll('.rv'));
  panels.forEach((p) => {
    p.querySelectorAll('.rv').forEach((el, i) => el.style.setProperty('--d', Math.min(i, 8) * 70 + 'ms'));
  });
  if ('IntersectionObserver' in window && !mqReduce.matches) {
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) {
          en.target.classList.add('in');
          io.unobserve(en.target);
        }
      }
    }, { rootMargin: '0px -4% -4% 0px', threshold: 0.01 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('in'));
  }

  /* ---------- start ---------- */
  measure();
  if (location.hash) {
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) goTo(el, true);
  }
  requestAnimationFrame(frame);

  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(measure);
  });
  mqH.addEventListener('change', measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  window.addEventListener('load', measure);
})();
