/**
 * Home page effects, all controlled from the dashboard (Appearance, stored in site_content as ui.*):
 *  1. Loader: brand name, progress line and 0-100 counter, then the screen collapses (once per visit).
 *  2. Hero cursor reveal: the cover layer has a cut-out that follows the cursor and shows what is under it.
 * Settings are cached in localStorage so they apply before the network answers.
 */
(function () {
    'use strict';
    const KEY = 'ambrand-ui-v1';
    const DEF = {
        'ui.loader.on': '1', 'ui.loader.name': 'ambrand®', 'ui.loader.secs': '2.5', 'ui.loader.bg': '#DA1F26', 'ui.loader.fg': '#F1F1F2',
        'ui.reveal.on': '1', 'ui.reveal.size': '240', 'ui.reveal.overlay': '#F1F1F2', 'ui.reveal.overlayop': '100', 'ui.reveal.color': '#010101',
        'ui.draw.on': '1', 'ui.hero.mode': 'none', 'ui.hero.color': '#010101'
    };
    let cfg = Object.assign({}, DEF);
    try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* ignore */ }
    const get = (k) => cfg[k];
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hex = (v, d) => (/^#[0-9A-Fa-f]{6}$/.test(v || '') ? v : d);
    const url = (v) => (/^https:\/\/\S+$/.test(v || '') ? v : '');
    const num = (v, d, lo, hi) => { const n = parseFloat(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    window.AmbrandUI = { get: get, listeners: [] };

    /* ---------------- Loader ---------------- */
    const ld = document.getElementById('ldr');
    function runLoader() {
        const root = document.documentElement;
        if (!ld || !root.classList.contains('ld-on')) return;
        const secs = num(get('ui.loader.secs'), 2.5, 1, 8);
        ld.style.setProperty('--ld-bg', hex(get('ui.loader.bg'), '#DA1F26'));
        ld.style.setProperty('--ld-fg', hex(get('ui.loader.fg'), '#F1F1F2'));
        const name = document.getElementById('ldName'), bar = document.getElementById('ldBar'), numEl = document.getElementById('ldNum');
        const text = String(get('ui.loader.name') || 'ambrand®').slice(0, 30);
        name.textContent = '';
        [].forEach.call(text, (ch, i) => { const s = document.createElement('span'); s.textContent = ch; s.style.animationDelay = (0.05 + i * 0.035) + 's'; name.appendChild(s); });
        let done = false;
        function finish() {
            if (done) return; done = true;
            try { sessionStorage.setItem('ambrand-loaded', '1'); } catch (e) { /* ignore */ }
            ld.classList.add('ld-out');
            setTimeout(() => { root.classList.remove('ld-on'); ld.remove(); }, 800);
        }
        const t0 = performance.now(), ms = secs * 1000;
        (function tick(now) {
            const k = Math.min((now - t0) / ms, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
            bar.style.transform = 'scaleX(' + e + ')'; numEl.textContent = Math.round(e * 100);
            if (k < 1) requestAnimationFrame(tick); else setTimeout(finish, 150);
        })(t0);
        setTimeout(finish, ms + 6000); // safety net
        ld.addEventListener('click', finish);
    }
    runLoader();


    /* ---------------- Hero background (colour / image / video) ---------------- */
    function heroBgOn() { const m = get('ui.hero.mode'); return m === 'color' || (m === '3d' && url(get('ui.hero.f3d.src'))) || ((m === 'image' || m === 'video') && url(get('ui.hero.' + m))); }
    function heroLogo() {
        const img = document.querySelector('.ag-brand img, header img[src*="ambrand-horizontal"]'), sec = document.getElementById('home');
        if (!img || !sec) return;
        const red = 'images/brand/cases/ambrand-horizontal-red.svg', light = 'images/brand/cases/ambrand-horizontal-light.svg';
        const want = sec.classList.contains('hero-red') && sec.getBoundingClientRect().bottom > 70 ? light : red;
        if (!img.src.endsWith(want)) img.src = want;
    }
    window.addEventListener('scroll', () => heroLogo(), { passive: true });
    let f3d = null;
    function applyHeroBg() {
        if (f3d) { f3d.destroy(); f3d = null; }
        const el = document.getElementById('heroBg'), sec = document.getElementById('home');
        if (!el || !sec) return;
        el.innerHTML = ''; el.style.background = '';
        sec.classList.remove('hero-dark', 'hero-media', 'hero-red'); heroLogo();
        const m = get('ui.hero.mode');
        if (m === 'color') {
            const c = hex(get('ui.hero.color'), '#010101'); el.style.background = c;
            const n = parseInt(c.slice(1), 16), L = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
            if (L < 0.5) sec.classList.add('hero-dark');
            const r = (n >> 16) - 218, g = ((n >> 8) & 255) - 31, bl = (n & 255) - 38;
            if (Math.sqrt(r * r + g * g + bl * bl) < 110) sec.classList.add('hero-dark', 'hero-red');
        } else if (m === '3d' && url(get('ui.hero.f3d.src'))) {
            const src = url(get('ui.hero.f3d.src'));
            el.style.background = hex(get('ui.hero.color'), '#010101'); sec.classList.add('hero-dark', 'hero-media');
            const plain = () => {
                if (/\.(mp4|webm|mov)(\?|#|$)/i.test(src)) { const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = !reduce; v.src = src; el.appendChild(v); }
                else { const im = document.createElement('img'); im.alt = ''; im.src = src; el.appendChild(im); }
            };
            f3d = window.mountFake3d ? window.mountFake3d(el, { src: src, depth: url(get('ui.hero.f3d.depth')), strength: get('ui.hero.f3d.str'), invert: get('ui.hero.f3d.inv') === '1', listen: sec, onError: plain }) : null;
            if (!f3d) plain();
        } else if (m === 'image' && url(get('ui.hero.image'))) {
            const im = document.createElement('img'); im.alt = ''; im.src = url(get('ui.hero.image')); el.appendChild(im); sec.classList.add('hero-dark', 'hero-media');
        } else if (m === 'video' && url(get('ui.hero.video'))) {
            const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = url(get('ui.hero.video'));
            el.appendChild(v); sec.classList.add('hero-dark', 'hero-media');
            if (!reduce) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
        }
        heroLogo();
    }

    /* ---------------- Hero cursor reveal ---------------- */
    const hero = document.getElementById('home');
    const cv = document.getElementById('heroReveal');
    let rv = null;
    function loadImg(src) {
        return new Promise((res) => { if (!src) { res(null); return; } const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    }
    function cover(ctx, img, w, h) {
        const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s;
        ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    function startReveal() {
        if (!hero || !cv) return;
        if (rv) { rv.stop(); rv = null; }
        const on = get('ui.reveal.on') !== '0' && !heroBgOn();
        cv.hidden = !on; hero.classList.toggle('has-reveal', on);
        if (!on) return;
        const ctx = cv.getContext('2d');
        let W = 0, H = 0, dpr = 1, raf = 0, stopped = false;
        let imgs = { fg: null, bg: null, mask: null };
        const size = num(get('ui.reveal.size'), 240, 40, 600);
        const overlay = hex(get('ui.reveal.overlay'), '#F1F1F2'), opacity = num(get('ui.reveal.overlayop'), 100, 0, 100) / 100, color = hex(get('ui.reveal.color'), '#010101');
        const target = { x: 0.5, y: 0.5 }, pos = { x: 0.5, y: 0.5 };
        let inside = false, grow = 0;
        Promise.all([loadImg(url(get('ui.reveal.fgimg'))), loadImg(url(get('ui.reveal.bgimg'))), loadImg(url(get('ui.reveal.mask')))]).then((r) => { imgs = { fg: r[0], bg: r[1], mask: r[2] }; draw(); });
        function resize() {
            const r = hero.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = Math.round(r.width); H = Math.round(r.height);
            cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; draw();
        }
        function draw() {
            if (stopped || !W) return;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
            if (imgs.fg) cover(ctx, imgs.fg, W, H);
            if (opacity > 0) { ctx.save(); ctx.globalAlpha = opacity; ctx.fillStyle = overlay; ctx.fillRect(0, 0, W, H); ctx.restore(); }
            if (grow > 0.01) {
                const s = size * grow, cx = pos.x * W, cy = pos.y * H;
                ctx.save(); ctx.globalCompositeOperation = 'destination-out';
                if (imgs.mask) { const mh = s / (imgs.mask.width / imgs.mask.height || 1); ctx.drawImage(imgs.mask, cx - s / 2, cy - mh / 2, s, mh); }
                else { ctx.beginPath(); ctx.arc(cx, cy, s / 2, 0, Math.PI * 2); ctx.fill(); }
                ctx.restore();
                ctx.save(); ctx.globalCompositeOperation = 'destination-over';
                if (imgs.bg) cover(ctx, imgs.bg, W, H); else { ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); }
                ctx.restore();
            }
        }
        function loop() {
            const dx = target.x - pos.x, dy = target.y - pos.y, g = (inside ? 1 : 0) - grow;
            pos.x += dx * 0.2; pos.y += dy * 0.2; grow += g * 0.18;
            draw();
            if (Math.abs(dx) * W > 0.3 || Math.abs(dy) * H > 0.3 || Math.abs(g) > 0.01) raf = requestAnimationFrame(loop); else raf = 0;
        }
        const kick = () => { if (!raf && !stopped) raf = requestAnimationFrame(loop); };
        function move(e) {
            if (e.pointerType === 'touch' && e.type === 'pointermove' && !e.isPrimary) return;
            const r = hero.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
            if (x < 0 || y < 0 || x > r.width || y > r.height) { inside = false; kick(); return; }
            if (!inside) { pos.x = x / r.width; pos.y = y / r.height; }
            inside = true; target.x = x / r.width; target.y = y / r.height; kick();
        }
        const leave = () => { inside = false; kick(); };
        hero.addEventListener('pointermove', move); hero.addEventListener('pointerdown', move); hero.addEventListener('pointerleave', leave); hero.addEventListener('pointercancel', leave);
        hero.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') leave(); });
        const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null; if (ro) ro.observe(hero); else window.addEventListener('resize', resize);
        resize();
        rv = { stop() { stopped = true; cancelAnimationFrame(raf); hero.removeEventListener('pointermove', move); hero.removeEventListener('pointerdown', move); hero.removeEventListener('pointerleave', leave); if (ro) ro.disconnect(); } };
    }
    applyHeroBg();
    startReveal();

    /* ---------------- Settings from the dashboard ---------------- */
    function refresh() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        supabaseClient.from('site_content').select('key,en').like('key', 'ui.%').then((res) => {
            if (res.error || !Array.isArray(res.data)) return;
            const next = Object.assign({}, DEF); res.data.forEach((r) => { if (r && r.key && r.en != null) next[r.key] = r.en; });
            const changed = JSON.stringify(next) !== JSON.stringify(cfg);
            try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { /* ignore */ }
            cfg = next; window.AmbrandUI.listeners.forEach((f) => f());
            if (changed) { applyHeroBg(); startReveal(); }
        }, () => {});
    }
    document.addEventListener('DOMContentLoaded', refresh);
    if (document.readyState !== 'loading') refresh();
})();

/* Hero wordmark: React Bits TechText (canvas, hover-reveal dashed outlines) */
(function () {
    const host = document.getElementById('techText');
    const wrap = document.getElementById('heroWordmark');
    if (!host || !wrap || typeof window.mountTechText !== 'function') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const fit = () => Math.max(60, Math.round(wrap.clientWidth / 5.35));
    const inst = window.mountTechText(host, {
        text: 'AMBRAND', fontFamily: "'Stara', 'Inter Tight', sans-serif", fontWeight: 800, fontSize: fit(),
        reveal: 'letter', dashLength: 4, dashGap: 2, specks: 15, intro: 'none', introDuration: 2,
        clickKick: true, guides: false, color: 'currentColor', accentColor: 'currentColor'
    });
    window.addEventListener('resize', () => inst.update({ fontSize: fit() }), { passive: true });
    requestAnimationFrame(() => wrap.classList.add('tt-on'));
})();
