/* ============================================
   BRENICKS — MAIN JS
   ============================================ */
(function () {
  'use strict';

  // ── THEME ──────────────────────────────────
  const html = document.documentElement;
  const themeBtn = document.getElementById('themeToggle');
  const stored = localStorage.getItem('brenicks-theme');
  const setTheme = (t) => { html.setAttribute('data-theme', t); localStorage.setItem('brenicks-theme', t); };
  if (stored) setTheme(stored);
  else setTheme('dark');
  themeBtn?.addEventListener('click', () => setTheme(html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

  // ── NAV SCROLL ─────────────────────────────
  const nav = document.getElementById('nav');
  const onScroll = () => nav?.classList.toggle('scrolled', window.scrollY > 48);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ── MOBILE BURGER ──────────────────────────
  const burger = document.getElementById('navBurger');
  const mobileNav = document.getElementById('navMobile');

  function openMenu() {
    mobileNav?.classList.add('open');
    nav?.classList.add('menu-open');
    burger?.setAttribute('aria-expanded', 'true');
  }

  function closeMenu() {
    mobileNav?.classList.remove('open');
    nav?.classList.remove('menu-open');
    burger?.setAttribute('aria-expanded', 'false');
  }

  burger?.addEventListener('click', () => {
    mobileNav?.classList.contains('open') ? closeMenu() : openMenu();
  });

  // Close smoothly when scrolling starts
  let scrollCloseTimer;
  window.addEventListener('scroll', () => {
    if (mobileNav?.classList.contains('open')) {
      clearTimeout(scrollCloseTimer);
      scrollCloseTimer = setTimeout(closeMenu, 80);
    }
  }, { passive: true });

  // Mark the page you are on in the mobile menu
  const norm = (u) => u.replace(/index\.html$/, '').replace(/\/+$/, '');
  const here = norm(location.pathname);
  mobileNav?.querySelectorAll('ul a').forEach(a => {
    const path = norm(new URL(a.getAttribute('href'), location.href).pathname);
    if (path && (here === path || here.startsWith(path + '/'))) a.setAttribute('aria-current', 'page');
  });

  // Close when a nav link is clicked
  mobileNav?.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', closeMenu);
  });

  // ── REVEAL ON SCROLL ───────────────────────
  const reveals = document.querySelectorAll('.reveal');
  const revealObserver = new IntersectionObserver(
    (entries) => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('visible'); revealObserver.unobserve(entry.target); }
    }),
    { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
  );
  reveals.forEach(el => revealObserver.observe(el));

  // ── SMOOTH ANCHOR LINKS ────────────────────
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href').slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
    });
  });

  // ── WORK CATALOGUE FILTER ──────────────────
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      document.querySelectorAll('.catalogue-card').forEach(card => {
        card.style.display = (filter === 'all' || card.dataset.category === filter) ? '' : 'none';
      });
    });
  });

  // ── CONTACT FORM ───────────────────────────
  const form = document.getElementById('briefForm');
  if (form) {
    const btn = form.querySelector('button[type="submit"]'), label = btn.textContent;
    const note = document.getElementById('briefNote');
    const say = (text) => { note.textContent = text; note.hidden = !text; };
    const mark = (names) => form.querySelectorAll('input[required], textarea[required]').forEach(f => { const bad = names.includes(f.name); f.setAttribute('aria-invalid', String(bad)); });
    let id = '', busy = false; // one id per brief, so a second press after a weak signal is kept once
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      const data = Object.fromEntries(new FormData(form));
      const missing = ['firstName', 'lastName', 'email', 'message'].filter(k => !String(data[k] || '').trim());
      if (!missing.includes('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email.trim())) missing.push('email');
      mark(missing);
      if (missing.length) { say('Please fill in the marked boxes, with an email address we can reply to.'); form.querySelector('[name="' + missing[0] + '"]').focus(); return; }
      busy = true; say(''); btn.textContent = 'Sending…'; btn.disabled = true;
      id = id || Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('');
      let error = 'Your message did not go through. Please try again, or email hello@brenicks.com.';
      try {
        const r = await fetch('/api/brief', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign(data, { id })) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) {
          form.innerHTML = `<div class="form-success" role="status" tabindex="-1"><div class="form-success__icon">✓</div><h3>Message received.</h3><p>We'll be in touch within 24 hours.</p></div>`;
          form.firstElementChild.focus(); return;
        }
        if (j.error) error = j.error;
        if (j.missing) mark(j.missing);
      } catch (err) { /* no connection: what they wrote stays in the form */ }
      busy = false; btn.textContent = label; btn.disabled = false; say(error);
    });
  }

  // ── SERVICE PILLS (contact page) ───────────
  document.querySelectorAll('.service-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.service-pill').forEach(p => p.classList.remove('selected'));
      pill.classList.add('selected');
      const inp = document.getElementById('serviceInput');
      if (inp) inp.value = pill.dataset.val;
    });
  });

  // ── CURSOR GLOW (desktop only) ─────────────
  if (window.matchMedia('(pointer: fine)').matches) {
    const glow = document.createElement('div');
    glow.style.cssText = 'position:fixed;pointer-events:none;z-index:9999;width:400px;height:400px;border-radius:50%;background:radial-gradient(circle,rgba(200,169,110,0.04) 0%,transparent 70%);transform:translate(-50%,-50%);transition:left 0.8s cubic-bezier(0.23,1,0.32,1),top 0.8s cubic-bezier(0.23,1,0.32,1);will-change:left,top;';
    document.body.appendChild(glow);
    document.addEventListener('mousemove', e => { glow.style.left = e.clientX + 'px'; glow.style.top = e.clientY + 'px'; });
  }

})();

/* Brenicks add-on: first-party visit counts (no cookies), the website chat and the promo strip. */
(function () {
  var load = function () {
    ['/brenicks-beacon.js', '/brenicks-chat.js'].forEach(function (src) { var s = document.createElement('script'); s.src = src; s.defer = true; document.head.appendChild(s); });
    var p = document.createElement('script'); p.src = '/promo-strip.js'; p.defer = true;
    p.dataset.site = 'brenicks.com'; p.dataset.push = '.nav'; document.head.appendChild(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', load); else load();
})();
