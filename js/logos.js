/**
 * Logo gallery: "New" = Bento mosaic (js/bento.js) with a popup viewer, "Redesign" = before/after compare sliders.
 * Items come from the dashboard (Supabase `logo_items`, published only). Until something is
 * published, the page shows Ambrand's own logo set and its own old-to-new redesign.
 */
(function () {
    'use strict';
    const bento = document.getElementById('lgBento');
    const compare = document.getElementById('lgCompare');
    if (!bento || !compare) return;
    const CACHE = 'ambrand-logos-v1';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const okUrl = (u) => (/^https:\/\/\S+$/.test(u || '') || /^images\/[\w./-]+$/.test(u || '') ? u : '');
    const okBg = (c) => (/^#[0-9A-Fa-f]{6}$/.test(c || '') ? c : '');
    const T = {
        en: { before: 'Before', after: 'After', close: 'Close', prev: 'Previous', next: 'Next', drag: 'Drag to compare before and after', slider: 'Before and after comparison' },
        ar: { before: 'قبل', after: 'بعد', close: 'إغلاق', prev: 'السابق', next: 'التالي', drag: 'اسحب للمقارنة بين قبل وبعد', slider: 'مقارنة قبل وبعد' }
    };
    const t = (k) => T[lang()][k];

    const OWN_NEW = [
        { title: 'Ambrand, horizontal', category: 'Ambrand Studio', image_url: 'images/brand/cases/ambrand-horizontal-red.svg', bg: '#F1F1F2' },
        { title: 'Ambrand, stacked', category: 'Ambrand Studio', image_url: 'images/brand/cases/ambrand-stacked-red.svg', bg: '#F1F1F2' },
        { title: 'Ambrand, horizontal', category: 'Ambrand Studio', image_url: 'images/brand/cases/ambrand-horizontal-light.svg', bg: '#DA1F26' },
        { title: 'Ambrand, stacked', category: 'Ambrand Studio', image_url: 'images/brand/cases/ambrand-stacked-light.svg', bg: '#DA1F26' }
    ];
    const OWN_RE = [{ title: 'Ambrand Studio', title_ar: 'أمبراند ستوديو', category: 'Our own rebrand', category_ar: 'إعادة تصميم هويتنا', before_url: 'images/logo-01.png', image_url: 'images/brand/cases/ambrand-horizontal-red.svg', bg: '#F1F1F2' }];

    let data = null; // {news, redesigns}

    /* ---------------- New: Bento + popup ---------------- */
    let news = [];
    // Dark tiles get a light name chip, light tiles a black one
    const isDark = (c) => { const h = okBg(c); if (!h) return false; const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 < 140; };
    function renderNew() {
        const list = data.news.length ? data.news : OWN_NEW;
        news = list;
        const areas = window.AmbrandBento.areas(list.length);
        bento.innerHTML = list.map((it, i) =>
            '<li style="' + areas[i] + '"><button type="button" class="lg-item' + (isDark(it.bg) ? ' is-dark' : '') + '" data-i="' + i + '" style="--lg-bg:' + (okBg(it.bg) || '#FFFFFF') + '" aria-label="' + esc(pick(it.title, it.title_ar)) + '">' +
            '<img crossorigin="anonymous" src="' + esc(okUrl(it.image_url)) + '" alt="" loading="lazy" decoding="async">' +
            '<span class="lg-cap"><b>' + esc(pick(it.title, it.title_ar)) + '</b>' + (pick(it.category, it.category_ar) ? '<i>' + esc(pick(it.category, it.category_ar)) + '</i>' : '') + '</span></button></li>'
        ).join('');
        [].forEach.call(bento.querySelectorAll('.lg-item img'), watch);
    }

    /* Uploaded files are often square artboards with wide margins and their own background.
       Read each image once: where the logo itself sits, and which colour surrounds it, so the
       tile takes the artwork's colour and the logo fills it instead of floating in a small box. */
    const looks = {}; // url -> {bg, w, h, x, y, ar} | {photo: true} | {}
    function read(img) {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        if (!iw || !ih) return {};
        const k = 240 / Math.max(iw, ih), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        let px;
        try { cx.drawImage(img, 0, 0, w, h); px = cx.getImageData(0, 0, w, h).data; } catch (e) { return {}; }
        const at = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; };
        const far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
        const m = Math.min(2, w - 1, h - 1);
        const corners = [at(m, m), at(w - 1 - m, m), at(m, h - 1 - m), at(w - 1 - m, h - 1 - m)];
        const solid = corners.every((c) => c[3] > 250);
        if (solid && corners.some((c) => far(c, corners[0]) > 24)) return { photo: true };
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const c = at(x, y);
            if (solid ? far(c, corners[0]) > 60 : c[3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return {};
        const hex = (c) => '#' + c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
        return { bg: solid ? hex(corners[0]) : '', w: (x1 - x0 + 1) / w, h: (y1 - y0 + 1) / h, x: (x0 + x1 + 1) / 2 / w, y: (y0 + y1 + 1) / 2 / h, ar: ih / iw };
    }
    function fit(img) {
        const it = news[+img.closest('.lg-item').dataset.i], tile = img.closest('.lg-item');
        const look = looks[it.image_url] || (looks[it.image_url] = read(img));
        if (look.bg) { tile.style.setProperty('--lg-bg', look.bg); tile.classList.toggle('is-dark', isDark(look.bg)); }
        if (look.photo) tile.classList.add('is-photo');
        else if (look.w) {
            tile.classList.add('is-fit');
            img.style.setProperty('--fw', look.w); img.style.setProperty('--fh', look.h * look.ar);
            img.style.setProperty('--fx', look.x * 100 + '%'); img.style.setProperty('--fy', look.y * 100 + '%');
        }
        tile.classList.add('is-ready');
    }
    function watch(img) {
        const done = () => { if (img.isConnected) fit(img); };
        img.addEventListener('load', done);
        // a host that refuses cross-origin reads still shows its image, just without the fitting
        img.addEventListener('error', () => { if (img.hasAttribute('crossorigin')) img.removeAttribute('crossorigin'); else img.closest('.lg-item').classList.add('is-ready'); });
        if (img.complete && img.naturalWidth) done();
    }

    let pop = null, popIdx = 0, lastBtn = null;
    function buildPop() {
        pop = document.createElement('div');
        pop.className = 'lg-pop'; pop.hidden = true;
        pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
        pop.innerHTML = '<div class="lg-pop-back" data-close></div><figure class="lg-pop-fig"><img alt=""><figcaption></figcaption></figure>' +
            '<button type="button" class="lg-pop-btn lg-pop-close" data-close></button><button type="button" class="lg-pop-btn lg-pop-prev"></button><button type="button" class="lg-pop-btn lg-pop-next"></button>';
        document.body.appendChild(pop);
        pop.addEventListener('click', (e) => {
            if (e.target.closest('[data-close]')) closePop();
            else if (e.target.closest('.lg-pop-prev')) step(-1);
            else if (e.target.closest('.lg-pop-next')) step(1);
        });
        document.addEventListener('keydown', (e) => {
            if (!pop || pop.hidden) return;
            if (e.key === 'Escape') closePop();
            else if (e.key === 'ArrowLeft') step(lang() === 'ar' ? 1 : -1);
            else if (e.key === 'ArrowRight') step(lang() === 'ar' ? -1 : 1);
            else if (e.key === 'Tab') { const f = [].slice.call(pop.querySelectorAll('button')); const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); }
        });
    }
    function fillPop() {
        const it = news[popIdx]; if (!it) return;
        const fig = pop.querySelector('.lg-pop-fig'), img = fig.querySelector('img');
        fig.style.setProperty('--lg-bg', (looks[it.image_url] || {}).bg || okBg(it.bg) || '#FFFFFF');
        // artwork with its own background or a photo fills the frame edge to edge
        const look = looks[it.image_url] || {};
        fig.classList.toggle('is-full', !!(look.bg || look.photo));
        img.src = okUrl(it.image_url);
        fig.querySelector('figcaption').innerHTML = '<b>' + esc(pick(it.title, it.title_ar)) + '</b>' + (pick(it.category, it.category_ar) ? ' <i>' + esc(pick(it.category, it.category_ar)) + '</i>' : '');
        pop.setAttribute('aria-label', pick(it.title, it.title_ar));
        pop.querySelector('.lg-pop-close').setAttribute('aria-label', t('close')); pop.querySelector('.lg-pop-close').textContent = '×';
        pop.querySelector('.lg-pop-prev').setAttribute('aria-label', t('prev')); pop.querySelector('.lg-pop-prev').textContent = '←';
        pop.querySelector('.lg-pop-next').setAttribute('aria-label', t('next')); pop.querySelector('.lg-pop-next').textContent = '→';
        const one = news.length < 2; pop.querySelector('.lg-pop-prev').hidden = one; pop.querySelector('.lg-pop-next').hidden = one;
    }
    function openPop(i, btn) {
        if (!pop) buildPop();
        popIdx = i; lastBtn = btn; fillPop();
        pop.hidden = false; document.documentElement.classList.add('lg-lock');
        const fig = pop.querySelector('.lg-pop-fig');
        requestAnimationFrame(() => {
            pop.classList.add('is-open');
            // pop out from the tile it came from
            const src = btn && btn.getBoundingClientRect(), dst = fig.getBoundingClientRect();
            if (!reduce && src && fig.animate && dst.width) {
                const dx = src.left + src.width / 2 - (dst.left + dst.width / 2), dy = src.top + src.height / 2 - (dst.top + dst.height / 2);
                fig.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + Math.min(src.width / dst.width, src.height / dst.height) + ')', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.2,1)' });
            }
            pop.querySelector('.lg-pop-close').focus();
        });
    }
    function step(d) { popIdx = (popIdx + d + news.length) % news.length; fillPop(); }
    function closePop() {
        if (!pop || pop.hidden) return;
        pop.classList.remove('is-open'); pop.hidden = true; document.documentElement.classList.remove('lg-lock');
        if (lastBtn && document.contains(lastBtn)) lastBtn.focus();
    }
    bento.addEventListener('click', (e) => { const b = e.target.closest('.lg-item'); if (b) openPop(+b.dataset.i, b); });

    /* ---------------- Redesign: before/after compare ---------------- */
    function renderRe() {
        const list = data.redesigns.length ? data.redesigns : OWN_RE;
        compare.innerHTML = list.map((it, i) =>
            '<li class="lg-cmp-card"><div class="lg-cmp" data-pos="50" style="--lg-bg:' + (okBg(it.bg) || '#FFFFFF') + '" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-label="' + esc(t('slider') + ': ' + pick(it.title, it.title_ar)) + '" aria-description="' + esc(t('drag')) + '">' +
            '<img class="lg-cmp-after" src="' + esc(okUrl(it.image_url)) + '" alt="" draggable="false" loading="lazy">' +
            '<div class="lg-cmp-before"><img src="' + esc(okUrl(it.before_url)) + '" alt="" draggable="false" loading="lazy"></div>' +
            '<span class="lg-cmp-tag lg-cmp-tag--b">' + esc(t('before')) + '</span><span class="lg-cmp-tag lg-cmp-tag--a">' + esc(t('after')) + '</span>' +
            '<span class="lg-cmp-line"><span class="lg-cmp-knob" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/></svg></span></span></div>' +
            '<p class="lg-cmp-cap"><b>' + esc(pick(it.title, it.title_ar)) + '</b>' + (pick(it.category, it.category_ar) ? '<i>' + esc(pick(it.category, it.category_ar)) + '</i>' : '') + '</p></li>'
        ).join('');
        [].forEach.call(compare.querySelectorAll('.lg-cmp'), setupCompare);
    }

    function setupCompare(el) {
        const rtl = () => document.documentElement.dir === 'rtl';
        let pos = 50, dragging = false, vel = 0, lastX = 0, raf = 0;
        const knob = el.querySelector('.lg-cmp-knob');
        function apply(p) {
            pos = Math.max(0, Math.min(100, p));
            // "before" is always the left side in LTR; in RTL the sides swap so Before stays at the reading start
            el.style.setProperty('--p', pos + '%');
            el.setAttribute('aria-valuenow', Math.round(pos));
        }
        function fromEvent(e) { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * 100; return rtl() ? 100 - x : x; }
        function squash() { cancelAnimationFrame(raf); const k = Math.min(Math.abs(vel) / 40, 0.45); knob.style.transform = 'translate(-50%,-50%) scale(' + (1 + k * 0.5) + ',' + (1 - k * 0.35) + ')'; vel *= 0.8; if (dragging || Math.abs(vel) > 0.5) raf = requestAnimationFrame(squash); else knob.style.transform = ''; }
        el.addEventListener('pointerdown', (e) => { dragging = true; el.setPointerCapture(e.pointerId); el.classList.add('is-drag'); lastX = e.clientX; apply(fromEvent(e)); squash(); e.preventDefault(); });
        el.addEventListener('pointermove', (e) => { if (!dragging) return; vel = e.clientX - lastX; lastX = e.clientX; apply(fromEvent(e)); });
        const end = () => { dragging = false; el.classList.remove('is-drag'); };
        el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
        el.addEventListener('keydown', (e) => {
            const d = { ArrowLeft: rtl() ? 5 : -5, ArrowRight: rtl() ? -5 : 5, ArrowUp: 5, ArrowDown: -5 }[e.key];
            if (d) { apply(pos + d); e.preventDefault(); }
            else if (e.key === 'Home') { apply(0); e.preventDefault(); } else if (e.key === 'End') { apply(100); e.preventDefault(); }
        });
        apply(50);
        // one gentle sweep when it scrolls into view
        if (!reduce && 'IntersectionObserver' in window) {
            const io = new IntersectionObserver((en) => {
                if (!en[0].isIntersecting) return; io.disconnect();
                const t0 = performance.now(); (function tick(now) {
                    if (dragging) return; const k = Math.min((now - t0) / 1600, 1);
                    apply(50 + Math.sin(k * Math.PI * 2) * 28 * (1 - k * 0.3)); if (k < 1) requestAnimationFrame(tick); else apply(50);
                })(t0);
            }, { threshold: 0.6 }); io.observe(el);
        }
    }

    /* ---------------- Tabs ---------------- */
    const tabs = [].slice.call(document.querySelectorAll('.lg-tabs [role=tab]'));
    function select(name) {
        tabs.forEach((b) => { const on = b.dataset.tab === name; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
        document.getElementById('lgPanelNew').hidden = name !== 'new';
        document.getElementById('lgPanelRe').hidden = name !== 'redesign';
        if (history.replaceState) history.replaceState(null, '', name === 'redesign' ? '#redesign' : location.pathname + location.search);
    }
    tabs.forEach((b, i) => {
        b.addEventListener('click', () => select(b.dataset.tab));
        b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = tabs[(i + 1) % tabs.length]; n.focus(); select(n.dataset.tab); e.preventDefault(); } });
    });
    if (location.hash === '#redesign') select('redesign');

    /* ---------------- Data ---------------- */
    function split(rows) { return { news: rows.filter((r) => r.kind === 'new'), redesigns: rows.filter((r) => r.kind === 'redesign' && r.before_url) }; }
    function draw() { if (!data) return; renderNew(); renderRe(); if (pop && !pop.hidden) fillPop(); }
    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (Array.isArray(c) && c.length) { data = split(c); draw(); } } catch (e) { /* ignore */ }
    function load() {
        const fallback = () => { if (!data) { data = split([]); draw(); } };
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { fallback(); return; }
        supabaseClient.from('logo_items').select('kind,title,title_ar,category,category_ar,image_url,before_url,bg')
            .eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
            .then((res) => {
                if (res.error || !Array.isArray(res.data)) { fallback(); return; }
                data = split(res.data);
                try { localStorage.setItem(CACHE, JSON.stringify(res.data)); } catch (e) { /* ignore */ }
                draw();
            }, fallback);
    }
    document.addEventListener('ambrand:langchange', draw);
    document.addEventListener('DOMContentLoaded', load);
    if (document.readyState !== 'loading') load();
})();
