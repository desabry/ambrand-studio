/**
 * Our Team: a space-themed carousel. Members come from the dashboard
 * (Supabase `team_members`, published only). A cursor glides to the active
 * card and shows the person's bio. Drag, swipe, arrow keys, Prev/Next, Replay.
 */
(function () {
    'use strict';
    const stage = document.getElementById('teamStage');
    const rail = document.getElementById('teamRail');
    if (!stage || !rail) return;
    const emptyEl = document.getElementById('teamEmpty');
    const controls = document.getElementById('teamControls');
    const prevB = document.getElementById('teamPrev'), nextB = document.getElementById('teamNext'), replayB = document.getElementById('teamReplay');
    const cursor = document.getElementById('teamCursor'), chip = document.getElementById('teamChip'), bubble = document.getElementById('teamBubble');
    const live = document.getElementById('teamLive');
    const section = stage.closest('.tm-section');
    const CACHE = 'ambrand-team-v2';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

    let rows = null, items = [], active = 0, timer = 0, inView = true, userStopped = false;

    /* ---------------- Carousel ---------------- */
    function view(m) {
        return {
            name: pick(m.name, m.name_ar), role: pick(m.role, m.role_ar), loc: pick(m.location, m.location_ar), bio: pick(m.bio, m.bio_ar),
            photo: /^https:\/\//.test(m.photo_url || '') ? m.photo_url : ''
        };
    }

    function build() {
        stopAuto();
        if (rows === null) return;
        const has = rows.length > 0;
        if (emptyEl) emptyEl.hidden = has;
        stage.hidden = !has; controls.hidden = !has;
        if (!has) { rail.innerHTML = ''; items = []; return; }
        if (active > rows.length - 1) active = 0;
        rail.innerHTML = rows.map((m, i) => {
            const v = view(m);
            return '<li class="tm" data-i="' + i + '" aria-label="' + esc(v.name) + '">' +
                '<div class="tm-photo">' + (v.photo ? '<img src="' + esc(v.photo) + '" alt="" loading="lazy" draggable="false">' : '<span aria-hidden="true">' + esc(initials(v.name)) + '</span>') + '</div>' +
                '<div class="tm-meta"><h2 class="tm-name">' + esc(v.name) + '</h2>' + (v.role ? '<span class="tm-role">' + esc(v.role) + '</span>' : '') + '</div>' +
                (v.loc ? '<span class="tm-loc">' + esc(v.loc) + '</span>' : '') + '</li>';
        }).join('');
        items = [].slice.call(rail.children);
        layout(false);
    }

    function layout(announce) {
        const W = stage.clientWidth, narrow = W < 700;
        const step = narrow ? Math.min(150, W * 0.42) : Math.min(262, W / 5.1);
        const reach = narrow ? 1 : 2;
        stage.style.setProperty('--step', step + 'px');
        items.forEach((el, i) => {
            const o = i - active, a = Math.abs(o);
            el.style.setProperty('--o', o);
            el.style.setProperty('--s', a === 0 ? 1.12 : Math.max(0.7, 1 - a * 0.13));
            el.style.setProperty('--op', a > reach ? 0 : a === 0 ? 1 : 0.9 - a * 0.22);
            el.style.setProperty('--z', 10 - a);
            el.classList.toggle('is-active', a === 0);
            el.classList.toggle('is-hidden', a > reach);
            el.setAttribute('aria-current', a === 0 ? 'true' : 'false');
        });
        prevB.disabled = active <= 0; nextB.disabled = active >= items.length - 1;
        placeCursor(announce);
    }

    function placeCursor(announce) {
        if (!rows || !rows[active]) return;
        const v = view(rows[active]);
        const W = stage.clientWidth, H = stage.clientHeight;
        const card = items[active], cw = card ? card.offsetWidth * 1.12 : 230;
        const x = W / 2 + cw * 0.36, y = H / 2 - 10;
        const bw = bubble.offsetWidth || 220;
        const cx = Math.round(x);
        cursor.classList.remove('is-left');
        cursor.style.transform = 'translate(' + cx + 'px,' + Math.round(y) + 'px)';
        // keep the bubble inside the stage
        const bx = Math.max(8, Math.min(cx + 22, W - 8 - bw)) - cx;
        bubble.style.left = bx + 'px';
        chip.style.left = Math.max(20, Math.min(20, W - cx - 60)) + 'px';
        chip.textContent = v.name.split(/\s+/)[0];
        bubble.textContent = v.bio || v.role || '';
        bubble.classList.toggle('has-text', !!(v.bio || v.role));
        cursor.classList.add('is-on');
        if (announce) live.textContent = [v.name, v.role, v.bio].filter(Boolean).join('. ');
    }

    function go(i, user) {
        if (!items.length) return;
        const n = Math.max(0, Math.min(items.length - 1, i));
        if (user) { userStopped = true; stopAuto(); }
        if (n === active) { layout(false); return; }
        active = n; layout(true);
    }

    function startAuto() {
        stopAuto();
        if (reduce || userStopped || !inView || items.length < 2) return;
        timer = setInterval(() => {
            if (active >= items.length - 1) { stopAuto(); return; }
            active += 1; layout(false);
        }, 4200);
    }
    function stopAuto() { if (timer) { clearInterval(timer); timer = 0; } }

    prevB.addEventListener('click', () => go(active - 1, true));
    nextB.addEventListener('click', () => go(active + 1, true));
    replayB.addEventListener('click', () => { userStopped = false; active = 0; layout(true); setTimeout(startAuto, 1600); });
    stage.addEventListener('keydown', (e) => {
        const rtl = document.documentElement.dir === 'rtl';
        if (e.key === 'ArrowRight') { e.preventDefault(); go(active + (rtl ? -1 : 1), true); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active + (rtl ? 1 : -1), true); }
        else if (e.key === 'Home') { e.preventDefault(); go(0, true); }
        else if (e.key === 'End') { e.preventDefault(); go(items.length - 1, true); }
    });

    /* drag / swipe / click-to-focus */
    let sx = 0, sy = 0, down = false, moved = false;
    stage.addEventListener('pointerdown', (e) => { down = true; moved = false; sx = e.clientX; sy = e.clientY; });
    stage.addEventListener('pointermove', (e) => {
        if (!down) return;
        if (Math.abs(e.clientX - sx) > 8) { moved = true; stage.classList.add('is-drag'); }
    });
    function release(e) {
        if (!down) return;
        down = false; stage.classList.remove('is-drag');
        const dx = e.clientX - sx;
        const rtl = document.documentElement.dir === 'rtl';
        if (moved && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - sy)) go(active + ((dx < 0) !== rtl ? 1 : -1), true);
        else if (!moved) { const li = e.target.closest && e.target.closest('.tm'); if (li) go(+li.getAttribute('data-i'), true); }
    }
    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', () => { down = false; stage.classList.remove('is-drag'); });
    stage.addEventListener('dragstart', (e) => e.preventDefault());
    window.addEventListener('resize', () => layout(false));

    if ('IntersectionObserver' in window) {
        new IntersectionObserver((en) => { inView = en[0].isIntersecting; if (inView) startAuto(); else stopAuto(); }, { threshold: 0.15 }).observe(section);
    }

    /* ---------------- Star field ---------------- */
    const cv = document.getElementById('teamStars');
    if (cv && cv.getContext) {
        const ctx = cv.getContext('2d');
        let w = 0, h = 0, dpr = 1, stars = [], shoot = null, nextShoot = 0, px = 0, py = 0, tx = 0, ty = 0, raf = 0, last = 0, visible = true;
        function size() {
            dpr = Math.min(2, window.devicePixelRatio || 1);
            w = section.clientWidth; h = section.clientHeight;
            cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const n = Math.min(260, Math.round(w * h / 5500));
            stars = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, z: 0.2 + Math.random() * 0.8, r: Math.random() * 1.2 + 0.3, p: Math.random() * 6.28, red: Math.random() < 0.08 }));
            if (reduce) frame(0);
        }
        function frame(now) {
            const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
            px += (tx - px) * 0.05; py += (ty - py) * 0.05;
            ctx.clearRect(0, 0, w, h);
            for (const s of stars) {
                if (!reduce) { s.x -= s.z * 9 * dt; if (s.x < -2) s.x = w + 2; }
                const a = reduce ? 0.7 * s.z : (0.45 + 0.55 * Math.sin(now / 900 * s.z + s.p)) * s.z;
                ctx.globalAlpha = Math.max(0.08, a);
                ctx.fillStyle = s.red ? '#F0454B' : '#F1F1F2';
                ctx.beginPath(); ctx.arc(s.x + px * s.z * 16, s.y + py * s.z * 16, s.r * (0.6 + s.z * 0.6), 0, 6.283); ctx.fill();
            }
            ctx.globalAlpha = 1;
            if (!reduce) {
                if (!shoot && now > nextShoot) { shoot = { x: Math.random() * w * 0.7 + w * 0.2, y: Math.random() * h * 0.35, t: 0 }; nextShoot = now + 5000 + Math.random() * 6000; }
                if (shoot) {
                    shoot.t += dt; const k = shoot.t / 0.9, x = shoot.x + k * 340, y = shoot.y + k * 170;
                    const g = ctx.createLinearGradient(x, y, x - 120, y - 60); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
                    ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 120, y - 60); ctx.stroke();
                    if (k >= 1) shoot = null;
                }
                if (visible) raf = requestAnimationFrame(frame);
            }
        }
        section.addEventListener('pointermove', (e) => { const r = section.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5; });
        if ('IntersectionObserver' in window && !reduce) {
            new IntersectionObserver((en) => { visible = en[0].isIntersecting; cancelAnimationFrame(raf); if (visible) { last = performance.now(); raf = requestAnimationFrame(frame); } }, { threshold: 0 }).observe(section);
        }
        size(); window.addEventListener('resize', size);
        if (!reduce) { nextShoot = 2500; raf = requestAnimationFrame(frame); }
    }

    /* ---------------- Data ---------------- */
    try {
        const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (Array.isArray(cached) && cached.length) { rows = cached; build(); startAuto(); }
    } catch (e) { /* ignore */ }

    function load() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { if (rows === null) { rows = []; build(); } return; }
        supabaseClient.from('team_members')
            .select('name,name_ar,role,role_ar,location,location_ar,bio,bio_ar,photo_url')
            .eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
            .then((res) => {
                if (res.error || !Array.isArray(res.data)) { if (rows === null) { rows = []; build(); } return; }
                rows = res.data;
                try { localStorage.setItem(CACHE, JSON.stringify(rows)); } catch (e) { /* ignore */ }
                build(); startAuto();
            }, () => { if (rows === null) { rows = []; build(); } });
    }
    document.addEventListener('ambrand:langchange', () => { build(); });
    document.addEventListener('DOMContentLoaded', load);
    if (document.readyState !== 'loading') load();
})();
