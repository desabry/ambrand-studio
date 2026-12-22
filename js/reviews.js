/**
 * Client reviews on the home page: a spread of cards.
 * Published reviews come from the dashboard (Supabase `testimonials`).
 * Until the first one is published, a short "coming soon" line is shown.
 */
(function () {
    'use strict';
    const host = document.getElementById('reviewsSpread');
    if (!host) return;

    const CACHE = 'ambrand-reviews-v1';
    const TILT = [-5, 3, -2, 4, -3, 2];
    const EMPTY = { en: 'Client reviews are coming soon.', ar: 'آراء عملائنا قريباً.' };
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

    let rows = null; // null = still loading, [] = none published

    function items() {
        return rows.map((r) => ({
            name: pick(r.client_name, r.client_name_ar),
            role: [pick(r.role, r.role_ar), pick(r.company, r.company_ar)].filter(Boolean).join(', '),
            quote: pick(r.review, r.review_ar),
            photo: /^https:\/\//.test(r.photo_url || '') ? r.photo_url : ''
        })).filter((i) => i.name && i.quote);
    }

    function render() {
        if (rows === null) return;
        const list = items();
        if (!list.length) { host.innerHTML = '<p class="grid-empty">' + esc(EMPTY[lang()]) + '</p>'; return; }
        host.innerHTML = list.map((it, i) =>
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
