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
    if (header) header.addEventListener('focusin', () => header.classList.remove('is-hidden'));

    /* ---------------- Mobile menu ---------------- */
    const toggle = document.getElementById('menuToggle');
    const mobileMenu = document.getElementById('mobileMenu');
    function setMenu(open) {
        const wasOpen = document.body.classList.contains('menu-open');
        document.body.classList.toggle('menu-open', open);
        if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (mobileMenu) mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
        if (open && !wasOpen && mobileMenu) {
            const first = mobileMenu.querySelector('a');
            if (first) setTimeout(() => first.focus(), 50);
        } else if (!open && wasOpen && toggle && mobileMenu && mobileMenu.contains(document.activeElement)) {
            toggle.focus();
        }
    }
    if (toggle && mobileMenu) {
        toggle.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
        mobileMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
        document.addEventListener('keydown', (e) => {
            if (!document.body.classList.contains('menu-open')) return;
            if (e.key === 'Escape') { setMenu(false); toggle.focus(); return; }
            if (e.key !== 'Tab') return;
            const items = [toggle].concat(Array.from(mobileMenu.querySelectorAll('a')));
            const idx = items.indexOf(document.activeElement);
            if (e.shiftKey && idx <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
            else if (!e.shiftKey && idx === items.length - 1) { e.preventDefault(); items[0].focus(); }
        });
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
                textColor: '#F1F1F2',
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
            // 1) Server: saves the lead and emails it to the studio
            try {
                const res = await fetch('/api/contact', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                sent = res.ok;
            } catch (err) {
                console.warn('Contact API unavailable:', err);
            }
            // 2) Dashboard inbox (Supabase `messages` table), when available
            try {
                if (typeof supabaseClient !== 'undefined' && supabaseClient) {
                    const { error } = await supabaseClient.from('messages').insert(payload);
                    if (!error) sent = true;
                    else console.warn('Supabase insert failed:', error.message);
                }
            } catch (err) {
                console.warn('Supabase unavailable:', err);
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
