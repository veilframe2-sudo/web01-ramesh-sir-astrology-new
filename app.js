/* Jyothishakendram — interactions
   Vanilla JS. No framework dependencies.
*/

(function () {
  'use strict';

  /* ──────────────  MOBILE MENU  ────────────── */
  const menuBtn = document.getElementById('menuToggle');
  const mobMenu = document.getElementById('mobMenu');
  if (menuBtn && mobMenu) {
    menuBtn.addEventListener('click', () => {
      mobMenu.classList.toggle('on');
      menuBtn.textContent = mobMenu.classList.contains('on') ? 'Close' : 'Menu';
    });
    mobMenu.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => {
        mobMenu.classList.remove('on');
        menuBtn.textContent = 'Menu';
      })
    );
  }

  /* ──────────────  SCROLL-SPY NAV  ────────────── */
  const sections = Array.from(document.querySelectorAll('main section[id]'));
  const navLinks = Array.from(document.querySelectorAll('nav.primary a'));
  const linkById = Object.fromEntries(
    navLinks.map(a => [a.getAttribute('href').slice(1), a])
  );
  function spy() {
    const y = window.scrollY + 140;
    let current = sections[0]?.id;
    for (const s of sections) {
      if (s.offsetTop <= y) current = s.id;
    }
    navLinks.forEach(a => a.classList.remove('active'));
    if (current && linkById[current]) linkById[current].classList.add('active');
  }
  window.addEventListener('scroll', spy, { passive: true });
  spy();

  /* ──────────────  ARTICLE EXPAND/COLLAPSE  ────────────── */
  document.querySelectorAll('[data-article]').forEach(body => {
    const btn = body.querySelector('.read');
    if (!btn) return;
    btn.addEventListener('click', () => {
      const open = body.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.firstChild.nodeValue = open ? 'Collapse the essay ' : 'Read the full essay';
    });
  });

  /* ──────────────  LIGHTBOX  ────────────── */
  const lb = document.getElementById('lightbox');
  const lbFrame = document.getElementById('lbFrame');
  const lbClose = document.getElementById('lbClose');
  function openLb(html) {
    lbFrame.innerHTML = html;
    lb.classList.add('on');
    document.body.style.overflow = 'hidden';
  }
  function closeLb() {
    lb.classList.remove('on');
    lbFrame.innerHTML = '';
    document.body.style.overflow = '';
  }
  lbClose.addEventListener('click', closeLb);
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLb(); });

  document.querySelectorAll('.tile').forEach(tile => {
    tile.addEventListener('click', () => {
      if (tile.dataset.video) {
        openLb(`<video src="${tile.dataset.video}" controls autoplay playsinline></video>`);
      } else if (tile.dataset.image) {
        const cap = tile.dataset.cap || '';
        openLb(
          `<img src="${tile.dataset.image}" alt="${cap}" />` +
          (cap ? `<div style="margin-top:14px;color:#f5e9d0;font-family:'EB Garamond',serif;font-style:italic;font-size:16px;text-align:center">${cap}</div>` : '')
        );
      }
    });
  });

  // Gallery video previews — play on hover
  document.querySelectorAll('.tile video').forEach(v => {
    const tile = v.closest('.tile');
    tile.addEventListener('mouseenter', () => { v.play().catch(()=>{}); });
    tile.addEventListener('mouseleave', () => { v.pause(); v.currentTime = 0; });
  });

  /* ──────────────  FORM  ────────────── */
  const formCard = document.getElementById('formCard');
  const form = document.getElementById('bookForm');
  if (form && formCard) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      formCard.classList.add('sent');
      formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  /* ──────────────  ACHARYA'S VOICE  ──────────────
     Waveform built from a synthetic envelope (because we cannot
     decode the file synchronously). Real-time playhead reflects the
     audio currentTime; flame amplitude is driven by a live analyser.
  */

  const audio    = document.getElementById('narrationAudio');
  const playBtn  = document.getElementById('playBtn');
  const playIcon = document.getElementById('playIcon');
  const wave     = document.getElementById('wave');
  const curTime  = document.getElementById('curTime');
  const durTime  = document.getElementById('durTime');
  const flameWrap= document.getElementById('flameWrap');
  const lampHalo = document.getElementById('lampHalo');

  // --- Static bars (visual placeholder shape) ---
  const BARS = 84;
  const bars = [];
  for (let i = 0; i < BARS; i++) {
    const b = document.createElement('div');
    b.className = 'bar';
    // A gentle organic envelope: low at edges, undulating middle
    const t = i / (BARS - 1);
    const envelope = Math.sin(t * Math.PI) * 0.85 + 0.15;
    const noise = 0.55 + 0.45 * Math.sin(i * 1.7) * Math.cos(i * 0.6);
    const h = Math.max(0.18, envelope * (0.5 + 0.5 * noise));
    b.style.height = (h * 100) + '%';
    wave.appendChild(b);
    bars.push(b);
  }

  function fmt(t) {
    if (!isFinite(t)) return '—:—';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return m + ':' + (s < 10 ? '0' + s : s);
  }

  audio.addEventListener('loadedmetadata', () => {
    durTime.textContent = fmt(audio.duration);
  });

  audio.addEventListener('timeupdate', () => {
    const p = audio.currentTime / (audio.duration || 1);
    const idx = Math.floor(p * BARS);
    bars.forEach((b, i) => {
      b.classList.toggle('played', i < idx);
      b.classList.toggle('active', i === idx);
    });
    curTime.textContent = fmt(audio.currentTime);
    wave.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  });

  // Click waveform to seek
  wave.addEventListener('click', (e) => {
    const rect = wave.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    if (audio.duration) audio.currentTime = ratio * audio.duration;
  });

  // --- Play/pause ---
  const ICON_PLAY  = '<path d="M8 5v14l11-7z"/>';
  const ICON_PAUSE = '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>';

  let ac = null, analyser = null, src = null, dataArr = null, rafId = null;

  function ensureAudioGraph() {
    if (ac) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ac = new AC();
      analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      src = ac.createMediaElementSource(audio);
      src.connect(analyser);
      analyser.connect(ac.destination);
      dataArr = new Uint8Array(analyser.frequencyBinCount);
    } catch (err) {
      // Silently degrade — audio still plays via element
      console.warn('AudioContext unavailable; falling back to gentle flicker', err);
    }
  }

  function tickFlame() {
    let amp = 0;
    if (analyser) {
      analyser.getByteFrequencyData(dataArr);
      // Use lower-mid band for voice
      let sum = 0; const n = Math.min(40, dataArr.length);
      for (let i = 2; i < n; i++) sum += dataArr[i];
      amp = sum / (n * 255); // 0..1
      amp = Math.min(1, amp * 1.8);
    } else {
      // gentle synthetic pulse
      amp = 0.35 + 0.25 * Math.sin(performance.now() / 280);
    }
    flameWrap.style.setProperty('--amp', amp.toFixed(3));
    lampHalo.style.setProperty('--amp', amp.toFixed(3));
    rafId = requestAnimationFrame(tickFlame);
  }
  function stopTick() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    flameWrap.style.setProperty('--amp', '0');
    lampHalo.style.setProperty('--amp', '0');
  }

  playBtn.addEventListener('click', async () => {
    if (audio.paused) {
      ensureAudioGraph();
      if (ac && ac.state === 'suspended') { try { await ac.resume(); } catch (_) {} }
      try {
        await audio.play();
      } catch (err) {
        console.warn('Playback blocked:', err);
        return;
      }
      playIcon.innerHTML = ICON_PAUSE;
      playBtn.setAttribute('aria-label', 'Pause introduction');
      tickFlame();
    } else {
      audio.pause();
      playIcon.innerHTML = ICON_PLAY;
      playBtn.setAttribute('aria-label', 'Play introduction');
      stopTick();
    }
  });
  audio.addEventListener('ended', () => {
    playIcon.innerHTML = ICON_PLAY;
    playBtn.setAttribute('aria-label', 'Play introduction');
    stopTick();
  });
  audio.addEventListener('pause', () => {
    if (audio.ended) return;
    playIcon.innerHTML = ICON_PLAY;
    stopTick();
  });
})();
