/**
 * Packages page: pricing cards from the dashboard (Supabase `packages`, published only).
 * Features: one per line; a leading "-" marks a feature as not included.
 */
(function () {
    'use strict';
    const grid = document.getElementById('pkGrid');
    const emptyEl = document.getElementById('pkEmpty');
    if (!grid) return;
    const CACHE = 'ambrand-packages-v1';
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const safeUrl = (u) => (/^(https:\/\/|mailto:|tel:|index\.html#)\S+$/.test(u || '') ? u : 'index.html#contact');
    const T = { en: 'Get started', ar: 'ابدأ الآن' };
    const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    let rows = null;

    function render() {
        if (rows === null) return;
        const has = rows.length > 0;
        if (emptyEl) emptyEl.hidden = has;
        grid.hidden = !has;
        if (!has) { grid.innerHTML = ''; return; }
        grid.innerHTML = rows.map((p) => {
            const feats = pick(p.features, p.features_ar).split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
                const off = l.charAt(0) === '-';
                return '<li class="' + (off ? 'off' : 'on') + '">' + (off ? CROSS : CHECK) + '<span>' + esc(off ? l.replace(/^-\s*/, '') : l) + '</span></li>';
            }).join('');
            const badge = pick(p.badge, p.badge_ar);
            const note = pick(p.price_note, p.price_note_ar);
            const desc = pick(p.description, p.description_ar);
            return '<li class="pk-card' + (p.highlight ? ' is-hl' : '') + '">' +
                '<div class="pk-top"><h2 class="pk-name">' + esc(pick(p.name, p.name_ar)) + '</h2>' + (badge ? '<span class="pk-badge">' + esc(badge) + '</span>' : '') + '</div>' +
                (desc ? '<p class="pk-desc">' + esc(desc) + '</p>' : '') +
                (p.price ? '<div class="pk-price"><span class="pk-amount">' + esc(p.price) + '</span>' + (note ? '<span class="pk-note">' + esc(note) + '</span>' : '') + '</div>' : '') +
                (feats ? '<ul class="pk-list">' + feats + '</ul>' : '<ul class="pk-list" aria-hidden="true"></ul>') +
                '<a class="pk-btn" href="' + esc(safeUrl(p.cta_url)) + '">' + esc(pick(p.cta_label, p.cta_label_ar) || T[lang()]) + '</a></li>';
        }).join('');
    }

    try {
        const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (Array.isArray(c) && c.length) { rows = c; render(); }
    } catch (e) { /* ignore */ }

    function load() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { if (rows === null) { rows = []; render(); } return; }
        supabaseClient.from('packages')
            .select('name,name_ar,description,description_ar,price,price_note,price_note_ar,features,features_ar,cta_label,cta_label_ar,cta_url,highlight,badge,badge_ar')
            .eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
            .then((res) => {
                if (res.error || !Array.isArray(res.data)) { if (rows === null) { rows = []; render(); } return; }
                rows = res.data;
                try { localStorage.setItem(CACHE, JSON.stringify(rows)); } catch (e) { /* ignore */ }
                render();
            }, () => { if (rows === null) { rows = []; render(); } });
    }
    document.addEventListener('ambrand:langchange', render);
    document.addEventListener('DOMContentLoaded', load);
    if (document.readyState !== 'loading') load();
})();
