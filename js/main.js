/* حصيلة — interactions & motion */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- split titles into words for the word-by-word rise ---- */
  document.querySelectorAll('.split-words').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.style.setProperty('--wi', i);
      s.textContent = w;
      el.appendChild(s);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
  });

  /* ---- count-up numbers ---- */
  const toArabicDigits = n => String(n);
  function countUp(el) {
    const target = +el.dataset.count;
    const tpl = el.dataset.tpl || (el.dataset.tpl = el.textContent);
    const show = v => { el.textContent = tpl.replace(/\d+/, v); };
    if (reduce) { show(target); return; }
    const start = el.closest('.moment') ? Math.round(target * 0.97) : 0;
    const dur = 1600;
    const t0 = performance.now();
    const tick = now => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      show(toArabicDigits(Math.round(start + (target - start) * e)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---- reveal on scroll ---- */
  const targets = document.querySelectorAll(
    '.reveal, .tracks, .timeline, .hero-photo, .split-words, .list__row, .photo-reveal'
  );
  /* elements animate in when they enter, and reset when they fully leave —
     so scrolling back up plays the motion again (from the top) */
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const el = entry.target;
      if (entry.intersectionRatio >= 0.15) {
        if (el.classList.contains('in-view')) return;
        el.classList.add('in-view');
        el.querySelectorAll('[data-count]').forEach(countUp);
        if (el.matches('[data-count]')) countUp(el);
      } else if (entry.intersectionRatio === 0 && !reduce) {
        el.classList.remove('in-view');
      }
    });
  }, { threshold: [0, 0.15] });
  targets.forEach(t => io.observe(t));

  /* tall decorative ribbons hang off the page edge, so trigger them as soon as they appear */
  const ribbonIO = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in-view'); ribbonIO.unobserve(e.target); } });
  }, { threshold: 0, rootMargin: '0px 0px -25% 0px' });
  document.querySelectorAll('.ribbon--2').forEach(r => ribbonIO.observe(r));

  /* decorative lines: revealed by a plain scroll check (robust for shapes hanging off the edge) */
  const decos = [...document.querySelectorAll('.deco')];
  function checkDecos() {
    const vh = window.innerHeight;
    decos.forEach(d => {
      const b = d.getBoundingClientRect();
      if (b.top < vh * 0.85 && b.bottom > vh * 0.1) d.classList.add('in-view');
      else if ((b.bottom < 0 || b.top > vh) && !reduce) d.classList.remove('in-view');
    });
  }
  window.addEventListener('scroll', checkDecos, { passive: true });
  window.addEventListener('load', checkDecos);
  checkDecos();

  /* ---- scroll-linked: progress bar, cover parallax, timeline dot ---- */
  const root = document.documentElement;
  const coverBg = document.querySelector('.cover__bg');
  const building = document.querySelector('.cover__building');
  const cover = document.querySelector('.cover');
  const timeline = document.querySelector('.timeline');
  const bar = document.querySelector('.timeline__bar');
  const dot = document.querySelector('.timeline__dot');
  let ticking = false;

  let lastY = window.scrollY;
  const topBtn = document.querySelector('.to-top');
  function onScroll() {
    ticking = false;
    const y = window.scrollY;
    const up = y < lastY - 2, down = y > lastY + 2;
    if (up) document.body.classList.add('scroll-up');
    if (down) document.body.classList.remove('scroll-up');
    if (topBtn) topBtn.classList.toggle('show', up && y > window.innerHeight * 1.5 || (topBtn.classList.contains('show') && !down && y > window.innerHeight * 1.5));
    lastY = y;
    const vh = window.innerHeight;
    const max = root.scrollHeight - vh;
    root.style.setProperty('--progress', max > 0 ? (y / max).toFixed(4) : 0);

    if (!reduce) {
      // the gold dot travels down the timeline bar as the section scrolls by
      const r = timeline.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (vh * 0.55 - r.top) / r.height));
      const barH = bar.offsetHeight;
      const dotH = dot.offsetHeight;
      const startPct = (132 / 711) * 100;               // first moment, as in Figma
      const endPct = Math.max(startPct, 100 - (dotH / barH) * 100 - 2);
      dot.style.setProperty('--dot', (startPct + (endPct - startPct) * p).toFixed(2));
    }
  }
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  if (topBtn) topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
  onScroll();

  /* ---- auto-playing galleries (Figma: after 2.6s, smart-animate one photo, 850ms ease-in-out, looping) ---- */
  document.querySelectorAll('.carousel').forEach(car => {
    const track = car.querySelector('.carousel__track');
    const items = [...track.children];
    const half = Math.floor(items.length / 2);          // the strip is the photo set twice, for a seamless loop
    const delay = +car.dataset.autoplay || 2600;
    let idx = 0, timer = null, visible = false, hover = false, dragX = null;
    const offset = i => {
      const gap = parseFloat(getComputedStyle(track).columnGap) || 24;
      let x = 0; for (let k = 0; k < i; k++) x += items[k].getBoundingClientRect().width + gap;
      return x;
    };
    // RTL: the first photo sits on the right; moving forward slides the strip to the right
    const place = (animate = true) => {
      track.style.transition = animate && !reduce ? '' : 'none';
      track.style.transform = `translateX(${offset(idx)}px)`;
      items.forEach((it, k) => it.classList.toggle('is-active', k === idx));
    };
    function go(i) {
      if (i < 0) { idx = half; place(false); void track.offsetWidth; i = half - 1; }
      idx = i; place(true);
    }
    track.addEventListener('transitionend', () => {
      if (idx >= half) { idx -= half; place(false); }
    });
    const play = () => { stop(); if (visible && !hover && !reduce) timer = setInterval(() => go(idx + 1), delay); };
    const stop = () => { clearInterval(timer); timer = null; };
    car.addEventListener('mouseenter', () => { hover = true; stop(); });
    car.addEventListener('mouseleave', () => { hover = false; play(); });
    car.addEventListener('focusin', () => { hover = true; stop(); });
    car.addEventListener('focusout', () => { hover = false; play(); });
    // swipe
    track.addEventListener('pointerdown', e => { dragX = e.clientX; stop(); });
    window.addEventListener('pointerup', e => {
      if (dragX === null) return;
      const dx = e.clientX - dragX; dragX = null;
      if (Math.abs(dx) > 40) go(idx + (dx > 0 ? 1 : -1));
      play();
    });
    car.querySelectorAll('.carousel__btn').forEach(b => b.addEventListener('click', () => {
      go(idx + (b.dataset.dir === 'next' ? 1 : -1)); play();
    }));
    window.addEventListener('resize', () => place(false));
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? play() : stop(); }, { threshold: 0.3 }).observe(car);
    place(false);
  });
})();
