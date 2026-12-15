/*
 * ScrollFloat: vanilla JS port of the React Bits "Scroll Float" text animation.
 * Needs GSAP + ScrollTrigger loaded before this file.
 *
 * Usage: add data-scroll-float to the element that holds the text, e.g.
 *   <h2 class="kbig"><span data-i18n="kw.title" data-scroll-float>Featured work</span></h2>
 * Any option can be overridden per element: data-distance="80", data-stagger="0.05", ...
 * Arabic text is split by words (splitting joined letters breaks their shapes).
 * The text is re-split after a language switch (ambrand:langchange).
 */
(function () {
    'use strict';
    if (!window.gsap || !window.ScrollTrigger) return;

    var DEFAULTS = {
        splitBy: 'chars',              // 'chars' | 'words'
        direction: 'up',               // 'up' | 'down'
        order: 'start',                // 'start' | 'end' | 'center' | 'random'
        fromColor: 'currentColor',
        animationDuration: 1,
        ease: 'back.inOut(2)',
        scrollStart: 'center bottom+=50%',
        scrollEnd: 'bottom bottom-=40%',
        stagger: 0.03,
        distance: 120,                 // yPercent offset at the start
        stretch: 2.3,                  // scaleY at the start
        smoothing: 0.6,                // seconds of scrub lag: gives the motion inertia
        blur: 14                       // px of blur at the start (0 = off)
    };
    var NUM = ['animationDuration', 'stagger', 'distance', 'stretch', 'smoothing', 'blur'];
    var ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function readOptions(el) {
        var o = Object.assign({}, DEFAULTS);
        var d = el.dataset;
        Object.keys(DEFAULTS).forEach(function (k) {
            if (d[k] === undefined || d[k] === '') return;
            o[k] = NUM.indexOf(k) > -1 ? parseFloat(d[k]) : d[k];
        });
        return o;
    }

    function split(el, splitBy) {
        var text = el.textContent.trim();
        if (ARABIC.test(text)) splitBy = 'words';
        el.textContent = '';

        var sr = document.createElement('span');
        sr.className = 'scroll-float-sr';
        sr.textContent = text;

        var wrap = document.createElement('span');
        wrap.className = 'scroll-float-text';
        wrap.setAttribute('aria-hidden', 'true');

        var units = [];
        text.split(/\s+/).forEach(function (word, i, all) {
            var w = document.createElement('span');
            w.className = 'scroll-float-word';
            if (splitBy === 'words') {
                w.classList.add('scroll-float-char');
                w.textContent = word;
                units.push(w);
            } else {
                Array.from(word).forEach(function (ch) {
                    var c = document.createElement('span');
                    c.className = 'scroll-float-char';
                    c.textContent = ch;
                    w.appendChild(c);
                    units.push(c);
                });
            }
            wrap.appendChild(w);
            if (i < all.length - 1) wrap.appendChild(document.createTextNode(' '));
        });

        el.appendChild(sr);
        el.appendChild(wrap);
        return units;
    }

    function destroy(el) {
        if (!el.__scrollFloat) return;
        el.__scrollFloat.scrollTrigger && el.__scrollFloat.scrollTrigger.kill();
        el.__scrollFloat.kill();
        el.__scrollFloat = null;
    }

    function init(el) {
        destroy(el);
        if (reduced) return null;          // leave the text static
        var o = readOptions(el);
        var units = split(el, o.splitBy);
        el.classList.add('is-scroll-float');

        var sign = o.direction === 'down' ? -1 : 1;
        var heading = el.closest('h1,h2,h3') || el;
        var from = {
            opacity: 0,
            yPercent: o.distance * sign,
            scaleY: o.stretch,
            scaleX: 0.7,
            transformOrigin: o.direction === 'down' ? '50% 100%' : '50% 0%'
        };
        var to = {
            opacity: 1, yPercent: 0, scaleY: 1, scaleX: 1,
            duration: o.animationDuration,
            ease: o.ease,
            stagger: { each: o.stagger, from: o.order }
        };
        if (o.blur > 0) { from.filter = 'blur(' + o.blur + 'px)'; to.filter = 'blur(0px)'; }
        if (o.fromColor && o.fromColor !== 'currentColor') {
            from.color = o.fromColor;
            to.color = getComputedStyle(el).color;
        }

        var tl = gsap.timeline({
            scrollTrigger: {
                trigger: heading,
                start: o.scrollStart,
                end: o.scrollEnd,
                scrub: o.smoothing > 0 ? o.smoothing : true
            }
        });
        tl.fromTo(units, from, to, 0);

        // The brand dot lands last, with a little bounce.
        var dot = heading.querySelector('.kdot');
        if (dot) {
            tl.fromTo(dot,
                { scale: 0, rotate: -90, opacity: 0, transformOrigin: '50% 70%' },
                { scale: 1, rotate: 0, opacity: 1, duration: 0.6, ease: 'back.out(3)' },
                '>-0.25');
        }
        // Clear the blur filter once done so text stays crisp.
        tl.eventCallback('onComplete', function () { gsap.set(units, { clearProps: 'filter' }); });

        el.__scrollFloat = tl;
        return tl;
    }

    /* ---- Section labels: mono "decode" effect when they enter ---- */
    var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/—_#*+';
    function scramble(el) {
        var final = el.textContent;
        if (ARABIC.test(final)) {              // Arabic: a clean fade-up instead
            gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' });
            return;
        }
        var state = { p: 0 };
        gsap.to(state, {
            p: 1, duration: Math.min(1.4, 0.35 + final.length * 0.03), ease: 'none',
            onUpdate: function () {
                var n = Math.floor(state.p * final.length), out = final.slice(0, n);
                for (var i = n; i < final.length; i++) {
                    out += final[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0];
                }
                el.textContent = out;
            },
            onComplete: function () { el.textContent = final; }
        });
    }
    var labelTriggers = [];
    function initLabels() {
        labelTriggers.forEach(function (t) { t.kill(); });
        labelTriggers = [];
        if (reduced) return;
        document.querySelectorAll('[data-scroll-float]').forEach(function (el) {
            var section = el.closest('section');
            var label = section && section.querySelector('.klabel [data-i18n]');
            if (!label) return;
            labelTriggers.push(ScrollTrigger.create({
                trigger: label, start: 'top 88%', once: true,
                onEnter: function () { scramble(label); }
            }));
        });
    }

    function initAll(root) {
        (root || document).querySelectorAll('[data-scroll-float]').forEach(init);
        initLabels();
        ScrollTrigger.refresh();
    }

    gsap.registerPlugin(ScrollTrigger);
    window.ScrollFloat = { init: init, initAll: initAll, destroy: destroy, defaults: DEFAULTS };

    // Language switch rewrites textContent, so split the new text again.
    document.addEventListener('ambrand:langchange', function () { initAll(); });

    // Wait for web fonts so ScrollTrigger measures the final layout.
    function start() {
        (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { initAll(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
