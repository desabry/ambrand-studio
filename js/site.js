/**
 * Ambrand Studio — shared behaviour for the public pages.
 * Language switch (EN/AR), header, mobile menu, reveal-on-scroll,
 * counters, reviews slider, contact form and hidden dashboard entry.
 */
(function () {
    'use strict';

    const root = document.documentElement;
    const STORAGE_KEY = 'ambrand-lang';
    const dict = window.AMBRAND_I18N || { en: {}, ar: {} };

    /* ---------------- i18n ---------------- */
    function currentLang() { return root.lang === 'ar' ? 'ar' : 'en'; }
    function t(key) {
        const lang = currentLang();
        return (dict[lang] && dict[lang][key]) || (dict.en && dict.en[key]) || key;
    }

    function applyLanguage(lang, persist) {
        root.lang = lang;
        root.dir = lang === 'ar' ? 'rtl' : 'ltr';
        document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
        document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
        document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph'))); });
        document.querySelectorAll('[data-lang-label]').forEach((el) => {
            // Show the language you can switch TO
            el.hidden = el.getAttribute('data-lang-label') === lang;
        });
        if (persist) { try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* ignore */ } }
        document.dispatchEvent(new CustomEvent('ambrand:langchange', { detail: { lang } }));
    }

    window.AmbrandI18n = { t, applyLanguage, currentLang };

    document.querySelectorAll('[data-lang-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => applyLanguage(currentLang() === 'ar' ? 'en' : 'ar', true));
    });
    if (currentLang() === 'ar') applyLanguage('ar', false);

    /* ---------------- Editable texts (dashboard > Pages) ----------------
       Texts saved in the dashboard override the defaults in i18n.js.
       The last copy is cached so repeat visits show them without a flash. */
    (function () {
        const CACHE = 'ambrand-content-v1';
        const base = { en: Object.assign({}, dict.en), ar: Object.assign({}, dict.ar) };
        function apply(rows) {
            dict.en = Object.assign({}, base.en);
            dict.ar = Object.assign({}, base.ar);
            rows.forEach((r) => {
                if (r && r.key && r.en) dict.en[r.key] = r.en;
                if (r && r.key && r.ar) dict.ar[r.key] = r.ar;
            });
            applyLanguage(currentLang(), false);
            applyLinks(rows);
            applyContact(rows);
        }
        // Contact details (dashboard > Settings): replace email and phone numbers everywhere.
        function applyContact(rows) {
            const v = {};
            rows.forEach((r) => { if (r && /^contact\./.test(r.key)) v[r.key.slice(8)] = (r.en || '').trim(); });
            document.querySelectorAll('[data-contact]').forEach((a) => {
                const k = a.getAttribute('data-contact'), x = v[k];
                if (!x) return;
                if (k === 'email' && /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(x)) { a.href = 'mailto:' + x; a.textContent = x; }
                else if (/^phone[12]$/.test(k) && /^\+?[0-9 ()-]{6,24}$/.test(x)) { a.href = 'tel:' + x.replace(/[^+0-9]/g, ''); a.textContent = x; }
            });
        }
        // Social links (dashboard > Settings): shown only once a link is set.
        function applyLinks(rows) {
            const url = {};
            rows.forEach((r) => { if (r && /^link\./.test(r.key) && /^https:\/\/\S+$/.test(r.en || '')) url[r.key.slice(5)] = r.en; });
            document.querySelectorAll('a[data-social]').forEach((a) => {
                const u = url[a.getAttribute('data-social')];
                if (u) { a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.hidden = false; } else { a.hidden = true; }
            });
            document.querySelectorAll('nav[aria-label="Social"]').forEach((n) => { n.hidden = !n.querySelector('a[data-social]:not([hidden])'); });
        }
        try {
            const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
            if (Array.isArray(cached) && cached.length) apply(cached);
        } catch (e) { /* ignore */ }
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        supabaseClient.from('site_content').select('key,en,ar').then((res) => {
            if (res.error || !Array.isArray(res.data)) return;
            try { localStorage.setItem(CACHE, JSON.stringify(res.data)); } catch (e) { /* ignore */ }
            apply(res.data);
        }, () => {});
    })();

    /* ---------------- Header ---------------- */
    const header = document.getElementById('siteHeader');
    let lastY = window.scrollY;
    function onScroll() {
        const y = window.scrollY;
        if (header) {
            header.classList.toggle('is-scrolled', y > 24);
            const menuOpen = document.body.classList.contains('menu-open');
            header.classList.toggle('is-hidden', !menuOpen && y > 400 && y > lastY + 4);
            if (y < lastY - 4) header.classList.remove('is-hidden');
        }
        lastY = y;
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---------------- Logo colour ----------------
       The logo has no tile behind it, so it follows the brand pairs:
       red on light surfaces, light grey on red or black ones. */
    const logoImg = document.querySelector('.ag-tile--brand img');
    if (logoImg) {
        const redSrc = logoImg.getAttribute('src');
        const lightSrc = redSrc.replace('-red.svg', '-light.svg');
        new Image().src = lightSrc; // ready before the first swap
        const onDark = () => {
            const r = logoImg.getBoundingClientRect();
            const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            for (const el of stack) {
                if (header.contains(el)) continue;
                if (el.closest('.hero-dark, .hero-red')) return true;
                const c = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
                if (c.length < 3 || (c.length > 3 && c[3] < 0.5)) continue;
                return (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255 < 0.5;
            }
            return false;
        };
        let queued = false;
        const update = () => {
            queued = false;
            const want = onDark() ? lightSrc : redSrc;
            if (logoImg.getAttribute('src') !== want) logoImg.setAttribute('src', want);
        };
        const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
        window.AmbrandLogo = queue;
        window.addEventListener('scroll', queue, { passive: true });
        window.addEventListener('resize', queue);
        window.addEventListener('load', queue);
        document.addEventListener('ambrand:langchange', queue);
        document.addEventListener('transitionend', (e) => {
            if (e.target === header || (e.target.closest && e.target.closest('.ag-menu, .ag-tile--brand, #main'))) queue();
        });
        queue();
    }

    /* ---------------- Mobile menu ---------------- */
    const toggle = document.getElementById('menuToggle');
    const mobileMenu = document.getElementById('mobileMenu');
    function setMenu(open) {
        document.body.classList.toggle('menu-open', open);
        if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (mobileMenu) { mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true'); if ('inert' in mobileMenu) mobileMenu.inert = !open; }
    }
    if (toggle && mobileMenu) {
        toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
        mobileMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
        const mainEl = document.getElementById('main');
        if (mainEl) mainEl.addEventListener('click', (e) => { if (document.body.classList.contains('menu-open')) { e.preventDefault(); setMenu(false); } });
        document.querySelectorAll('.site-footer').forEach((f) => f.addEventListener('click', (e) => { if (document.body.classList.contains('menu-open')) { e.preventDefault(); setMenu(false); } }));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
        window.addEventListener('resize', () => { if (window.innerWidth > 960) setMenu(false); });
    }

    /* ---------------- Work tabs (Projects / Logo Gallery) ---------------- */
    const wkTabs = [].slice.call(document.querySelectorAll('.wk-tabs [data-wk]'));
    if (wkTabs.length) {
        const showWk = (key, push) => {
            wkTabs.forEach((b) => { const on = b.getAttribute('data-wk') === key; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
            const pp = document.getElementById('wkPanelProjects'), pl = document.getElementById('wkPanelLogos');
            if (pp) pp.hidden = key !== 'projects';
            if (pl) pl.hidden = key !== 'logos';
            if (push && window.history && history.replaceState) history.replaceState(null, '', key === 'logos' ? '#logos' : location.pathname + location.search);
        };
        wkTabs.forEach((b) => b.addEventListener('click', () => showWk(b.getAttribute('data-wk'), true)));
        showWk(location.hash === '#logos' ? 'logos' : 'projects', false);
        window.addEventListener('hashchange', () => showWk(location.hash === '#logos' ? 'logos' : 'projects', false));
    }

    /* ---------------- Back to top ---------------- */
    document.querySelectorAll('[data-to-top]').forEach((a) => a.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }));

    /* ---------------- Reveal on scroll ---------------- */
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if ('IntersectionObserver' in window && !reduceMotion) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
        document.querySelectorAll('.reveal:not(.is-visible)').forEach((el) => io.observe(el));
    } else {
        document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-visible'));
    }

    /* ---------------- Counters ---------------- */
    const counters = document.querySelectorAll('[data-count]');
    if (counters.length && 'IntersectionObserver' in window && !reduceMotion) {
        const cio = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                cio.unobserve(el);
                const target = parseInt(el.getAttribute('data-count'), 10) || 0;
                const start = performance.now();
                const dur = 1400;
                const step = (now) => {
                    const p = Math.min(1, (now - start) / dur);
                    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
                    if (p < 1) requestAnimationFrame(step);
                };
                requestAnimationFrame(step);
            });
        }, { threshold: 0.6 });
        counters.forEach((el) => { el.textContent = '0'; cio.observe(el); });
    }

    /* ---------------- Avatars: fall back to initials ---------------- */
    document.querySelectorAll('.avatar img').forEach((img) => {
        const fallback = () => {
            const wrap = img.parentNode;
            if (wrap) wrap.textContent = wrap.getAttribute('data-initials') || '';
        };
        if (img.complete && img.naturalWidth === 0) fallback();
        else img.addEventListener('error', fallback);
    });

    /* ---------------- Year ---------------- */
    document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });

    /* ---------------- Testimonials slider (home) ---------------- */
    const quotes = document.querySelectorAll('[data-quote]');
    if (quotes.length) {
        let qi = 0;
        const count = document.querySelector('[data-quote-count]');
        const pad = (n) => String(n).padStart(2, '0');
        const showQuote = (n) => {
            qi = (n + quotes.length) % quotes.length;
            quotes.forEach((q, k) => { q.hidden = k !== qi; q.classList.toggle('is-active', k === qi); });
            if (count) count.textContent = pad(qi + 1) + ' / ' + pad(quotes.length);
        };
        const prev = document.querySelector('[data-quote-prev]');
        const next = document.querySelector('[data-quote-next]');
        if (prev) prev.addEventListener('click', () => showQuote(qi - 1));
        if (next) next.addEventListener('click', () => showQuote(qi + 1));
        showQuote(0);
    }

    /* ---------------- Contact form ---------------- */
    const form = document.getElementById('contactForm');
    if (form) {
        const status = form.querySelector('.form-status');
        const btn = form.querySelector('button[type="submit"]');
        const btnLabel = btn ? btn.querySelector('[data-i18n]') : null;
        const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

        function setError(input, msgKey) {
            const field = input.closest('.field');
            if (!field) return;
            field.classList.toggle('has-error', !!msgKey);
            const err = field.querySelector('.field-error');
            if (err) err.textContent = msgKey ? t(msgKey) : '';
            input.setAttribute('aria-invalid', msgKey ? 'true' : 'false');
        }
        function validate() {
            let ok = true;
            form.querySelectorAll('[required]').forEach((input) => {
                const v = input.value.trim();
                let key = '';
                if (!v) key = 'f.req';
                else if (input.type === 'email' && !isEmail(v)) key = 'f.bademail';
                setError(input, key);
                if (key && ok) { ok = false; input.focus(); }
            });
            return ok;
        }
        function showStatus(kind, key) {
            if (!status) return;
            status.className = 'form-status is-visible ' + (kind === 'ok' ? 'is-success' : 'is-error');
            status.textContent = t(key);
        }
        form.querySelectorAll('[required]').forEach((input) => {
            input.addEventListener('input', () => { if (input.closest('.has-error')) setError(input, ''); });
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (status) status.className = 'form-status';
            if (!validate()) return;
            if (form.website && form.website.value) return; // spam honeypot

            const payload = {
                name: form.name.value.trim(),
                email: form.email.value.trim(),
                phone: form.phone.value.trim() || null,
                subject: form.subject.value.trim(),
                message: form.message.value.trim()
            };

            btn.disabled = true;
            if (btnLabel) btnLabel.textContent = t('f.sending');

            let sent = false;
            try {
                // Messages go to the dashboard inbox (Supabase) when available…
                if (typeof dbSendMessage === 'function' && typeof supabaseClient !== 'undefined' && supabaseClient) {
                    const r = await dbSendMessage(payload);
                    sent = !!(r && r.success);
                } else if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                    const { error } = await supabaseClient.from('messages').insert(payload);
                    sent = !error;
                }
                // …otherwise (or if that fails) fall back to the Express API
                if (!sent) {
                    const res = await fetch('/api/contact', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                    sent = res.ok;
                }
            } catch (err) {
                console.error('Contact form error:', err);
            }

            btn.disabled = false;
            if (btnLabel) btnLabel.textContent = t('f.send');
            if (sent) {
                form.reset();
                showStatus('ok', 'f.ok');
            } else {
                showStatus('err', 'f.fail');
            }
        });
    }

    /* ---------------- Hidden dashboard entry ----------------
       Triple-click the footer logo, or press Ctrl+Shift+A. */
    const goToLogin = () => { window.location.href = 'https://systemambrand.site.je/'; };
    const footerLogo = document.getElementById('footerLogo');
    if (footerLogo) {
        footerLogo.addEventListener('click', (e) => { if (e.detail === 3) goToLogin(); });
    }
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && (e.key === 'A' || e.key === 'a')) {
            e.preventDefault();
            goToLogin();
        }
    });

    /* ---------------- Visit counting (first-party, no cookies) ----------------
       Sends the page path to Supabase; the database stores a daily hashed
       visitor id, never the IP. Skipped on local and preview hosts. */
    (function trackView() {
        const host = location.hostname;
        if (!/^https?:$/.test(location.protocol) || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host) || host.endsWith('claude.ai') || host.endsWith('claudeusercontent.com')) return;
        if (typeof supabaseClient === 'undefined' || !supabaseClient) return;
        let path = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '') || '/';
        const project = /work-details/.test(location.pathname) ? new URLSearchParams(location.search).get('id') : null;
        let ref = document.referrer || null;
        try { if (ref && new URL(ref).hostname === host) ref = null; } catch (e) { ref = null; }
        supabaseClient.rpc('track_view', {
            p_path: path.slice(0, 300),
            p_project: project ? project.slice(0, 100) : null,
            p_referrer: ref,
            p_lang: document.documentElement.lang === 'ar' ? 'ar' : 'en'
        }).then(() => {}, () => {});
    })();
})();
