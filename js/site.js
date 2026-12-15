/**
 * Ambrand Studio — shared behaviour for the public pages.
 * Language switch (EN/AR), header, mobile menu, reveal-on-scroll,
 * counters, contact form, hero text effect and hidden dashboard entry.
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

    /* ---------------- Mobile menu ---------------- */
    const toggle = document.getElementById('menuToggle');
    const mobileMenu = document.getElementById('mobileMenu');
    function setMenu(open) {
        document.body.classList.toggle('menu-open', open);
        if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (mobileMenu) mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
    }
    if (toggle && mobileMenu) {
        toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
        mobileMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
        window.addEventListener('resize', () => { if (window.innerWidth > 960) setMenu(false); });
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

    /* ---------------- Hero text effect ---------------- */
    const heroWrap = document.getElementById('heroTitleWrap');
    if (heroWrap && typeof window.initTextPressure === 'function' && !reduceMotion) {
        try {
            window.initTextPressure('heroPressure', {
                text: "Let's Make WOW",
                fontFamily: 'Roboto Flex',
                fontUrl: '',
                flex: true,
                alpha: false,
                stroke: false,
                width: true,
                weight: true,
                italic: true,
                textColor: '#F5F3F0',
                minFontSize: 48,
                minWidth: 40,
                maxWidth: 110,
                minWeight: 300,
                maxWeight: 600
            });
            heroWrap.classList.add('is-enhanced');
        } catch (err) {
            console.warn('Hero effect unavailable', err);
        }
    }

    /* ---------------- Services tabs (home) ---------------- */
    const svcItems = document.querySelectorAll('[data-svc]');
    function showService(i) {
        svcItems.forEach((b) => {
            const on = b.getAttribute('data-svc') === String(i);
            b.classList.toggle('is-active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        document.querySelectorAll('[data-svc-panel]').forEach((p) => {
            const on = p.getAttribute('data-svc-panel') === String(i);
            p.hidden = !on;
            p.classList.toggle('is-active', on);
        });
    }
    svcItems.forEach((b) => {
        const i = b.getAttribute('data-svc');
        b.addEventListener('click', () => showService(i));
        b.addEventListener('mouseenter', () => { if (window.matchMedia('(hover: hover)').matches) showService(i); });
    });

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
    const goToLogin = () => { window.location.href = 'auth.html'; };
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
})();
