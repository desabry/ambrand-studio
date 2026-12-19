/**
 * Client reviews on the home page: a spread of cards.
 * Published reviews come from the dashboard (Supabase `testimonials`).
 * Until the first one is published, the three sample quotes in i18n.js are shown.
 */
(function () {
    'use strict';
    const host = document.getElementById('reviewsSpread');
    if (!host) return;

    const CACHE = 'ambrand-reviews-v1';
    const TILT = [-5, 3, -2, 4, -3, 2];
    const SAMPLE = [
        { name: 'Sarah Johnson', role: 'rev.1r', quote: 'rev.1' },
        { name: 'Michael Brown', role: 'rev.2r', quote: 'rev.2' },
        { name: 'Emma Wilson', role: 'rev.3r', quote: 'rev.3' }
    ];
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const t = (k) => (window.AmbrandI18n ? window.AmbrandI18n.t(k) : k);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

    let rows = null; // null = still loading, [] = none published

    function items() {
        if (rows && rows.length) {
            return rows.map((r) => ({
                name: pick(r.client_name, r.client_name_ar),
                role: [pick(r.role, r.role_ar), pick(r.company, r.company_ar)].filter(Boolean).join(', '),
                quote: pick(r.review, r.review_ar),
                photo: /^https:\/\//.test(r.photo_url || '') ? r.photo_url : ''
            })).filter((i) => i.name && i.quote);
        }
        return SAMPLE.map((s) => ({ name: s.name, role: t(s.role), quote: t(s.quote), photo: '' }));
    }

    function render() {
        if (rows === null) return;
        host.innerHTML = items().map((it, i) =>
            '<article class="ag-rev" tabindex="0" style="--tilt:' + TILT[i % TILT.length] + 'deg">' +
            '<div class="ag-rev-top">' +
            (it.photo
                ? '<img class="ag-rev-photo" src="' + esc(it.photo) + '" alt="" loading="lazy" width="52" height="52" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ag-rev-photo\',textContent:\'' + esc(initials(it.name)) + '\'}))">'
                : '<span class="ag-rev-photo" aria-hidden="true">' + esc(initials(it.name)) + '</span>') +
            '<span class="ag-rev-mark" aria-hidden="true">&ldquo;</span></div>' +
            '<blockquote>' + esc(it.quote) + '</blockquote>' +
            '<div class="ag-rev-who"><strong>' + esc(it.name) + '</strong>' + (it.role ? '<span>' + esc(it.role) + '</span>' : '') + '</div>' +
            '</article>'
        ).join('');
    }

    try {
        const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (Array.isArray(cached)) { rows = cached; render(); }
    } catch (e) { /* ignore */ }

    function load() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { if (rows === null) { rows = []; render(); } return; }
        supabaseClient.from('testimonials')
            .select('client_name,client_name_ar,role,role_ar,company,company_ar,review,review_ar,photo_url')
            .eq('published', true)
            .order('sort_order', { ascending: true })
            .order('created_at', { ascending: false })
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
