/**
 * Home FAQ. Published questions come from the dashboard (Supabase `faqs`).
 * Until the first one is published, the built-in questions in the HTML stay.
 */
(function () {
    'use strict';
    const host = document.querySelector('#faq .ag-faq');
    if (!host) return;
    const CACHE = 'ambrand-faq-v1';
    const fallback = host.innerHTML;
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    let rows = null;

    function render() {
        if (!rows || !rows.length) { if (host.dataset.db) { host.innerHTML = fallback; delete host.dataset.db; if (window.AmbrandI18n) window.AmbrandI18n.applyLanguage(window.AmbrandI18n.currentLang(), false); } return; }
        const open = host.querySelector('details[open]');
        const openIdx = open ? [].indexOf.call(host.children, open) : 0;
        host.dataset.db = '1';
        host.innerHTML = rows.map((r, i) =>
            '<details' + (i === openIdx ? ' open' : '') + '><summary><span>' + esc(pick(r.question, r.question_ar)) +
            '</span><i class="ag-plus" aria-hidden="true"></i></summary><p><span>' + esc(pick(r.answer, r.answer_ar)) + '</span></p></details>'
        ).join('');
    }

    try {
        const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (Array.isArray(cached) && cached.length) { rows = cached; render(); }
    } catch (e) { /* ignore */ }

    function load() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        supabaseClient.from('faqs').select('question,question_ar,answer,answer_ar')
            .eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
            .then((res) => {
                if (res.error || !Array.isArray(res.data)) return;
                rows = res.data;
                try { localStorage.setItem(CACHE, JSON.stringify(rows)); } catch (e) { /* ignore */ }
                render();
            }, () => {});
    }
    document.addEventListener('ambrand:langchange', () => { if (host.dataset.db) render(); });
    document.addEventListener('DOMContentLoaded', load);
    if (document.readyState !== 'loading') load();
})();
