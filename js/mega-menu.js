/**
 * Mega menu for the public pages.
 * Desktop (1024px and up): category bar in the header; each category opens a panel with link columns and a feature card.
 * Smaller screens: the same categories as an accordion inside the side menu.
 * Loads after i18n.js and before site.js, so site.js translates it and wires the side menu.
 * Without this file every page keeps its plain side menu.
 */
(function () {
    'use strict';

    const header = document.getElementById('siteHeader');
    const drawer = document.getElementById('mobileMenu');
    if (!header || !drawer) return;

    const COVER = 'images/work/apex-construction/cover.jpg';
    const MENU = [
        {
            id: 'services', key: 'nav.services', pages: ['services'],
            cols: [
                { key: 'svc.b', href: 'services.html#branding', links: [['svc.b1', 'services.html#branding'], ['svc.b2', 'services.html#identity'], ['svc.b3', 'services.html#identity'], ['svc.b4', 'services.html#branding'], ['mq.2', 'services.html#packaging']] },
                { key: 'svc.d', href: 'services.html#web', links: [['svc.d1', 'services.html#web'], ['svc.d2', 'services.html#web'], ['svc.d3', 'services.html#web'], ['svc.d4', 'services.html#web']] },
                { key: 'svc.m', href: 'services.html#motion', links: [['svc.m1', 'services.html#motion'], ['svc.m2', 'services.html#motion'], ['svc.m3', 'services.html#motion']] }
            ],
            card: { red: true, href: 'index.html#contact', title: 'hero.title', text: 'mm.start.text', badge: 'nav.cta' }
        },
        {
            id: 'work', key: 'nav.work', pages: ['works', 'work-details', 'logo-gallery'],
            cols: [
                { key: 'wk.projects', href: 'works.html', live: 'projects', links: [['mm.allwork', 'works.html']] },
                { key: 'nav.logos', href: 'logo-gallery.html', live: 'logos', links: [['mm.alllogos', 'logo-gallery.html']] }
            ],
            card: { live: true, href: 'works.html', img: COVER, title: 'nav.work', text: 'idx.work', badge: 'mm.latest' }
        },
        {
            id: 'studio', key: 'mm.studio', pages: ['about', 'profile', 'reviews', 'faq'],
            cols: [
                { key: 'mm.know', href: 'about.html', links: [['nav.about', 'about.html'], ['nav.team', 'about.html#team'], ['nav.profile', 'profile.html']] },
                { key: 'mm.clients', href: 'reviews.html', links: [['nav.reviews', 'reviews.html'], ['nav.faq', 'faq.html'], ['nav.contact', 'index.html#contact']] }
            ],
            card: { href: 'about.html#team', img: 'images/brand/about-team.jpg', title: 'team.title', text: 'idx.team', badge: 'nav.team' }
        }
    ];

    const page = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '') || 'index';
    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const dict = window.AMBRAND_I18N || { en: {} };
    const tx = (key) => '<span data-i18n="' + key + '">' + esc((dict.en && dict.en[key]) || key) + '</span>';
    const ARROW = '<svg class="mm-arrow" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const CHEVRON = '<svg class="mm-chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const here = (href) => (href === page + '.html' ? ' aria-current="page"' : '');
    const link = (l) => '<li><a href="' + l[1] + '"' + here(l[1]) + '>' + tx(l[0]) + '</a></li>';

    function colHTML(col, i) {
        return '<div class="mm-col" style="--i:' + i + '">' +
            '<a class="mm-col-title" href="' + col.href + '">' + tx(col.key) + ARROW + '</a>' +
            '<ul' + (col.live ? ' data-mm-live="' + col.live + '"' : '') + '>' + col.links.map(link).join('') + '</ul></div>';
    }
    function cardHTML(c, i) {
        const media = c.red
            ? '<img class="mm-card-logo" src="images/brand/cases/ambrand-horizontal-light.svg" alt="" width="445" height="96">'
            : '<img class="mm-card-img" data-src="' + c.img + '" alt="">';
        return '<a class="mm-card' + (c.red ? ' mm-card--red' : '') + '" href="' + c.href + '" style="--i:' + i + '"' + (c.live ? ' data-mm-card' : '') + '>' + media +
            '<span class="mm-badge">' + tx(c.badge) + '</span>' +
            '<span class="mm-card-text"><strong>' + tx(c.title) + '</strong><span>' + tx(c.text) + '</span></span></a>';
    }

    /* ---------------- Desktop bar ---------------- */
    const bar = document.createElement('nav');
    bar.className = 'mm';
    bar.setAttribute('aria-label', 'Main');
    bar.innerHTML = '<ul class="mm-bar">' + MENU.map((m) =>
        '<li><button type="button" class="mm-top" id="mm-t-' + m.id + '" aria-expanded="false" aria-controls="mm-p-' + m.id + '"' + (m.pages.includes(page) ? ' data-here' : '') + '>' + tx(m.key) + CHEVRON + '</button></li>').join('') +
        '<li><a class="mm-top" href="packages.html"' + (page === 'packages' ? ' data-here aria-current="page"' : '') + '>' + tx('nav.packages') + '</a></li></ul>' +
        MENU.map((m) => '<div class="mm-panel" id="mm-p-' + m.id + '" role="group" aria-labelledby="mm-t-' + m.id + '" inert>' +
            '<div class="mm-links">' + m.cols.map(colHTML).join('') + '</div>' + cardHTML(m.card, m.cols.length) + '</div>').join('');
    const actions = header.querySelector('.ag-header-actions');
    header.insertBefore(bar, actions);

    const cta = document.createElement('a');
    cta.className = 'ag-tile ag-tile--text mm-cta';
    cta.href = 'index.html#contact';
    cta.innerHTML = tx('nav.cta');
    actions.appendChild(cta);

    /* ---------------- Side menu accordion ---------------- */
    const oldNav = drawer.querySelector('nav');
    const acc = document.createElement('div');
    acc.className = 'mm-acc';
    acc.setAttribute('role', 'navigation');
    acc.setAttribute('aria-label', 'Main');
    acc.innerHTML = '<a class="mm-acc-top" href="index.html"' + here('index.html') + '>' + tx('nav.home') + '</a>' +
        MENU.map((m) => '<div class="mm-acc-item"><button type="button" class="mm-acc-top" aria-expanded="false" aria-controls="mm-a-' + m.id + '"' + (m.pages.includes(page) ? ' data-here' : '') + '>' + tx(m.key) + CHEVRON + '</button>' +
            '<div class="mm-acc-body" id="mm-a-' + m.id + '" inert><div>' +
            m.cols.map((c) => '<p>' + tx(c.key) + '</p><ul' + (c.live === 'projects' ? ' data-mm-live="projects"' : '') + '>' + c.links.map(link).join('') + '</ul>').join('') +
            '</div></div></div>').join('') +
        '<a class="mm-acc-top" href="packages.html"' + here('packages.html') + '>' + tx('nav.packages') + '</a>' +
        '<a class="mm-acc-top" href="index.html#contact">' + tx('nav.contact') + '</a>';
    if (oldNav) oldNav.replaceWith(acc); else drawer.prepend(acc);
    document.documentElement.classList.add('mm-on');

    acc.addEventListener('click', (e) => {
        const btn = e.target.closest('button.mm-acc-top');
        if (!btn) return;
        const open = btn.getAttribute('aria-expanded') !== 'true';
        acc.querySelectorAll('button.mm-acc-top').forEach((b) => {
            const on = b === btn && open;
            b.setAttribute('aria-expanded', on ? 'true' : 'false');
            document.getElementById(b.getAttribute('aria-controls')).inert = !on;
        });
    });

    /* ---------------- Open and close ---------------- */
    const tops = [].slice.call(bar.querySelectorAll('button.mm-top'));
    const panelOf = (b) => document.getElementById(b.getAttribute('aria-controls'));
    let current = null, timer = 0, openedAt = 0;

    function show(btn) {
        clearTimeout(timer);
        if (btn === current) return;
        bar.classList.toggle('is-switching', !!(btn && current));
        tops.forEach((b) => {
            const on = b === btn, p = panelOf(b);
            b.setAttribute('aria-expanded', on ? 'true' : 'false');
            p.classList.toggle('is-open', on);
            p.inert = !on;
            if (on) p.querySelectorAll('img[data-src]').forEach((im) => { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); });
        });
        current = btn;
        openedAt = Date.now();
        if (btn) loadLive();
    }
    const later = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };

    tops.forEach((b) => {
        b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') later(() => show(b), current ? 60 : 90); });
        b.addEventListener('click', () => {
            // A click that lands just after hover opened the panel must not close it again.
            if (current === b && Date.now() - openedAt < 400) return;
            show(current === b ? null : b);
        });
        b.addEventListener('keydown', (e) => {
            if (e.key !== 'ArrowDown') return;
            e.preventDefault(); show(b);
            const first = panelOf(b).querySelector('a'); if (first) first.focus();
        });
    });
    bar.addEventListener('pointerenter', () => { if (current) clearTimeout(timer); });
    bar.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') later(() => show(null), 220); });
    bar.querySelector('a.mm-top').addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') later(() => show(null), 120); });
    bar.addEventListener('focusout', (e) => { if (current && e.relatedTarget && !bar.contains(e.relatedTarget)) show(null); });
    bar.addEventListener('click', (e) => { if (e.target.closest('a')) show(null); });
    document.addEventListener('pointerdown', (e) => { if (current && !bar.contains(e.target)) show(null); });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !current) return;
        const b = current, inside = panelOf(b).contains(document.activeElement);
        show(null);
        if (inside) b.focus();
    });
    let openY = 0;
    window.addEventListener('scroll', () => {
        if (!current) { openY = window.scrollY; return; }
        if (Math.abs(window.scrollY - openY) > 120) show(null);
    }, { passive: true });
    window.addEventListener('resize', () => { if (window.innerWidth < 1024) show(null); });

    /* ---------------- Published projects and logos ---------------- */
    const CACHE = 'ambrand-menu-v1';
    let live = null, asked = false;
    const isAr = () => document.documentElement.lang === 'ar';
    const pick = (row) => (isAr() && row.title_ar) || row.title || row.title_ar || '';
    const safe = (u) => (/^https:\/\//.test(u || '') ? u : '');

    function drawLive() {
        if (!live) return;
        const projects = live.projects || [], logos = live.logos || [];
        const url = (p) => 'work-details.html?id=' + encodeURIComponent(p.id);
        document.querySelectorAll('[data-mm-live="projects"]').forEach((ul) => {
            ul.querySelectorAll('.is-live').forEach((n) => n.remove());
            ul.insertAdjacentHTML('afterbegin', projects.slice(0, 4).map((p) => '<li class="is-live"><a href="' + esc(url(p)) + '">' + esc(pick(p)) + '</a></li>').join(''));
        });
        document.querySelectorAll('[data-mm-live="logos"]').forEach((ul) => {
            ul.querySelectorAll('.is-live').forEach((n) => n.remove());
            const tiles = logos.filter((l) => safe(l.image_url)).slice(0, 4);
            if (tiles.length) ul.insertAdjacentHTML('afterbegin', '<li class="mm-logos is-live">' + tiles.map((l) => '<a href="logo-gallery.html" aria-label="' + esc(pick(l)) + '"><img src="' + esc(l.image_url) + '" alt="" loading="lazy"></a>').join('') + '</li>');
        });
        const p = projects.find((x) => safe(x.cover_url)), card = bar.querySelector('[data-mm-card]');
        if (p && card) {
            card.href = url(p);
            const img = card.querySelector('img');
            if (img.hasAttribute('data-src')) img.setAttribute('data-src', p.cover_url);
            else if (img.getAttribute('src') !== p.cover_url) img.src = p.cover_url;
            const title = card.querySelector('strong');
            title.textContent = pick(p);
        }
    }
    function loadLive() {
        if (asked) return;
        asked = true;
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        Promise.all([
            supabaseClient.from('projects').select('id,title,title_ar,cover_url,featured').eq('status', 'published').order('sort_order', { ascending: true }).order('created_at', { ascending: false }),
            supabaseClient.from('logo_items').select('title,title_ar,image_url').eq('published', true).eq('kind', 'new').order('sort_order', { ascending: true }).limit(4)
        ]).then((res) => {
            if (res[0].error || res[1].error) return;
            const all = res[0].data || [];
            live = { projects: all.filter((p) => p.featured).concat(all.filter((p) => !p.featured)).slice(0, 4), logos: res[1].data || [] };
            try { sessionStorage.setItem(CACHE, JSON.stringify(live)); } catch (e) { /* ignore */ }
            drawLive();
        }, () => { /* keep the fixed links */ });
    }
    try { live = JSON.parse(sessionStorage.getItem(CACHE) || 'null'); } catch (e) { /* ignore */ }
    drawLive();
    document.addEventListener('ambrand:langchange', drawLive);
    // Ready before the first hover, without competing with the page itself.
    window.addEventListener('load', () => setTimeout(loadLive, 1200));
})();
