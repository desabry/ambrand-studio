/**
 * Company profile as a flip-through magazine. Pages are images made in the dashboard
 * (Supabase `company_profile`, published only). Uses StPageFlip (MIT, js/vendor).
 */
(function () {
    'use strict';
    const stage = document.getElementById('pfStage'), book = document.getElementById('pfBook');
    if (!stage || !book) return;
    const emptyEl = document.getElementById('pfEmpty'), titleEl = document.getElementById('pfTitle');
    const prev = document.getElementById('pfPrev'), next = document.getElementById('pfNext'), count = document.getElementById('pfCount'), dl = document.getElementById('pfDl');
    const CACHE = 'ambrand-profile-v1';
    const okUrl = (u) => (/^https:\/\/\S+$/.test(u || '') ? u : '');
    let flip = null, shown = '', pages = [], lastRow = null, lastW = 0, lastH = 0;

    function updateCount() {
        if (!flip) return;
        const i = flip.getCurrentPageIndex() + 1, n = flip.getPageCount();
        count.textContent = i + ' / ' + n;
        prev.disabled = i <= 1; next.disabled = i >= n;
    }

    function build(row) {
        lastRow = row;
        const urls = (row && Array.isArray(row.pages) ? row.pages : []).map(okUrl).filter(Boolean);
        const has = urls.length > 0;
        emptyEl.hidden = has; stage.hidden = !has;
        if (!has) return;
        if (row.title) titleEl.removeAttribute('data-i18n'), (titleEl.textContent = row.title);
        const pdf = okUrl(row.pdf_url); dl.hidden = !pdf; if (pdf) dl.href = pdf;
        const key = urls.join('|'); if (key === shown) return; shown = key; pages = urls;
        if (flip) { try { flip.destroy(); } catch (e) { /* ignore */ } flip = null; book.innerHTML = ''; }
        const probe = new Image();
        probe.onload = () => {
            const ratio = probe.naturalHeight / probe.naturalWidth || 1.414;
            const availW = Math.max(240, Math.floor(stage.clientWidth - 24)), availH = Math.max(300, Math.floor(book.clientHeight));
            const single = availW < 700 || ratio < 1; /* phones and landscape (16:9) pages: one page at a time */
            let H = Math.min(availH, Math.floor((single ? availW : availW / 2) * ratio));
            let W = Math.floor(H / ratio);
            flip = new St.PageFlip(book, { width: W, height: H, size: 'fixed', showCover: true, maxShadowOpacity: 0.45, mobileScrollSupport: false, usePortrait: true, flippingTime: 800 });
            lastW = window.innerWidth; lastH = window.innerHeight;
            flip.loadFromImages(pages);
            flip.on('flip', updateCount); flip.on('init', updateCount);
            updateCount();
        };
        probe.onerror = () => { emptyEl.hidden = false; stage.hidden = true; };
        probe.src = urls[0];
    }

    let rz = 0;
    window.addEventListener('resize', () => {
        clearTimeout(rz);
        rz = setTimeout(() => { if (lastRow && flip && (Math.abs(window.innerWidth - lastW) > 40 || Math.abs(window.innerHeight - lastH) > 40)) { shown = ''; build(lastRow); } }, 300);
    });
    prev.addEventListener('click', () => flip && flip.flipPrev());
    next.addEventListener('click', () => flip && flip.flipNext());
    document.addEventListener('keydown', (e) => {
        if (!flip || /input|textarea|select/i.test((e.target.tagName || ''))) return;
        if (e.key === 'ArrowLeft') flip.flipPrev(); else if (e.key === 'ArrowRight') flip.flipNext();
    });

    try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && c.pages) build(c); } catch (e) { /* ignore */ }
    function load() {
        const none = () => { if (!shown) build(null); };
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { none(); return; }
        supabaseClient.from('company_profile').select('title,pdf_url,pages').eq('published', true).order('updated_at', { ascending: false }).limit(1)
            .then((res) => {
                if (res.error || !Array.isArray(res.data)) { none(); return; }
                const row = res.data[0] || null;
                try { if (row) localStorage.setItem(CACHE, JSON.stringify(row)); else localStorage.removeItem(CACHE); } catch (e) { /* ignore */ }
                if (!row) { shown = ''; build(null); } else build(row);
            }, none);
    }
    document.addEventListener('DOMContentLoaded', load);
    if (document.readyState !== 'loading') load();
})();
