/*
 * Home page motion layer (needs GSAP + ScrollTrigger; Lenis optional).
 *  - Smooth, inertial scrolling (Lenis) kept in sync with ScrollTrigger
 *  - Featured-work cards open from a mask while their image settles (parallax)
 *  - Magnetic buttons
 *  - A "View" cursor over project cards (mouse/trackpad only)
 * Everything is skipped under prefers-reduced-motion.
 */
(function () {
    'use strict';
    if (!window.gsap || !window.ScrollTrigger) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.registerPlugin(ScrollTrigger);

    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    var isAr = function () { return document.documentElement.lang === 'ar'; };

    /* ---------- 1. Smooth scrolling ---------- */
    var lenis = null;
    if (window.Lenis) {
        lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, anchors: { offset: -84 } });
        document.documentElement.classList.add('has-lenis');
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
        gsap.ticker.lagSmoothing(0);
        window.AmbrandLenis = lenis;

        // "Back to top" goes through Lenis too (runs before the default handler).
        document.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('[data-to-top]');
            if (!a) return;
            e.preventDefault(); e.stopPropagation();
            lenis.scrollTo(0, { duration: 1.6 });
        }, true);

        // Pause while the mobile menu (or any modal) locks the page.
        new MutationObserver(function () {
            var locked = getComputedStyle(document.body).overflow === 'hidden';
            locked ? lenis.stop() : lenis.start();
        }).observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    }

    /* ---------- 2. Featured-work cards ---------- */
    function initCard(card) {
        if (card.__motion) return;
        card.__motion = true;
        var img = card.querySelector('img');
        var meta = card.querySelector('.kwork-meta');

        gsap.fromTo(card,
            { clipPath: 'inset(14% 8% 14% 8% round 28px)' },
            {
                clipPath: 'inset(0% 0% 0% 0% round 16px)', ease: 'none',
                scrollTrigger: { trigger: card, start: 'top bottom', end: 'top 45%', scrub: 0.6 }
            });
        if (meta) {
            gsap.fromTo(meta, { y: 40, opacity: 0 }, {
                y: 0, opacity: 1, ease: 'none',
                scrollTrigger: { trigger: card, start: 'top 85%', end: 'top 50%', scrub: 0.6 }
            });
        }
        if (img) {
            gsap.fromTo(img, { scale: 1.25, yPercent: -6 }, {
                scale: 1.08, yPercent: 6, ease: 'none',
                scrollTrigger: { trigger: card, start: 'top bottom', end: 'bottom top', scrub: true }
            });
        }
    }
    function initCards() {
        document.querySelectorAll('#projectGrid .kwork').forEach(initCard);
        ScrollTrigger.refresh();
    }
    var grid = document.getElementById('projectGrid');
    if (grid) {
        new MutationObserver(function () { requestAnimationFrame(initCards); })
            .observe(grid, { childList: true });
        initCards();
    }

    /* ---------- 3 & 4. Pointer effects (desktop only) ---------- */
    if (!finePointer) return;

    // Magnetic buttons: the button leans toward the cursor, its icon a bit more.
    document.querySelectorAll('.kbtn').forEach(function (btn) {
        var ico = btn.querySelector('.kbtn-ico');
        var bx = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3.out' });
        var by = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3.out' });
        var ix = ico && gsap.quickTo(ico, 'x', { duration: 0.5, ease: 'power3.out' });
        var iy = ico && gsap.quickTo(ico, 'y', { duration: 0.5, ease: 'power3.out' });
        btn.addEventListener('pointermove', function (e) {
            var r = btn.getBoundingClientRect();
            var dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
            bx(dx * 0.25); by(dy * 0.35);
            if (ico) { ix(dx * 0.15); iy(dy * 0.2); }
        });
        btn.addEventListener('pointerleave', function () {
            gsap.to(btn, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
            if (ico) gsap.to(ico, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' });
        });
    });

    // "View" cursor over project cards.
    var cur = document.createElement('div');
    cur.className = 'kcursor';
    cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<span></span>';
    document.body.appendChild(cur);
    var label = cur.firstChild;
    gsap.set(cur, { xPercent: -50, yPercent: -50, scale: 0 });
    var cx = gsap.quickTo(cur, 'x', { duration: 0.45, ease: 'power3.out' });
    var cy = gsap.quickTo(cur, 'y', { duration: 0.45, ease: 'power3.out' });
    var shown = false;

    window.addEventListener('pointermove', function (e) {
        cx(e.clientX); cy(e.clientY);
        var over = e.target.closest && e.target.closest('.kwork');
        if (over && !shown) {
            shown = true;
            label.textContent = isAr() ? 'شوف' : 'View';
            gsap.to(cur, { scale: 1, duration: 0.5, ease: 'back.out(2)' });
        } else if (!over && shown) {
            shown = false;
            gsap.to(cur, { scale: 0, duration: 0.3, ease: 'power2.in' });
        }
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', function () {
        shown = false; gsap.to(cur, { scale: 0, duration: 0.3 });
    });
})();
