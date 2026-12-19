/**
 * Our Team: badges hanging on lanyards. Drag to swing, click (or the flip button) to read the back.
 * Members come from the dashboard (Supabase `team_members`, published only).
 */
(function () {
    'use strict';
    const rail = document.getElementById('teamRail');
    if (!rail) return;
    const emptyEl = document.getElementById('teamEmpty');
    const CACHE = 'ambrand-team-v1';
    const PALETTE = ['#DA1F26', '#010101', '#545759', '#BD1E24', '#A5A4A7', '#971C1F'];
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const t = (k) => (window.AmbrandI18n ? window.AmbrandI18n.t(k) : k);
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pick = (en, ar) => (lang() === 'ar' && ar ? ar : en || ar || '');
    const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rows = null;
    let anims = [];

    function textColor(hex) {
        const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
        return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#010101' : '#FFFFFF';
    }

    function render() {
        anims.forEach((a) => a.stop()); anims = [];
        if (rows === null) return;
        if (!rows.length) { rail.innerHTML = ''; if (emptyEl) emptyEl.hidden = false; return; }
        if (emptyEl) emptyEl.hidden = true;
        rail.innerHTML = rows.map((m, i) => {
            const accent = /^#[0-9A-Fa-f]{6}$/.test(m.accent || '') ? m.accent : PALETTE[i % PALETTE.length];
            const name = pick(m.name, m.name_ar), role = pick(m.role, m.role_ar), loc = pick(m.location, m.location_ar), bio = pick(m.bio, m.bio_ar);
            const photo = /^https:\/\//.test(m.photo_url || '') ? m.photo_url : '';
            const no = String(i + 1).padStart(3, '0');
            return '<li class="tm" style="--accent:' + accent + ';--on:' + textColor(accent) + '">' +
                '<div class="tm-swing"><span class="tm-ring" aria-hidden="true"></span>' +
                '<div class="tm-strap" aria-hidden="true"><span>' + esc((t('team.access') + ' · ').repeat(6)) + '</span></div>' +
                '<div class="tm-card" tabindex="0" role="group" aria-label="' + esc(name) + '">' +
                '<div class="tm-face tm-front">' +
                '<div class="tm-band"><span>' + esc(t('team.access')) + '</span><span dir="ltr">NO. ' + no + '</span></div>' +
                '<div class="tm-photo">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy" draggable="false">' : '<span>' + esc(initials(name)) + '</span>') + '</div>' +
                '<h2 class="tm-name">' + esc(name) + '</h2>' + (role ? '<p class="tm-role">' + esc(role) + '</p>' : '') +
                (loc ? '<span class="tm-loc">' + esc(loc) + '</span>' : '') +
                '<i class="tm-barcode" aria-hidden="true"></i>' +
                '<button type="button" class="tm-flip" data-flip aria-label="' + esc(t('team.flip')) + '"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"/><path d="M16 16h5v5"/></svg></button>' +
                '</div>' +
                '<div class="tm-face tm-back" aria-hidden="true">' +
                '<p class="tm-about">' + esc(t('team.about')) + '</p><h2 class="tm-name">' + esc(name) + '</h2>' +
                (bio ? '<p class="tm-bio">' + esc(bio) + '</p>' : '') +
                '<button type="button" class="tm-flip" data-flip aria-label="' + esc(t('team.flipback')) + '" tabindex="-1"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-15-6.7L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"/><path d="M16 16h5v5"/></svg></button>' +
                '</div></div></div></li>';
        }).join('');
        rail.querySelectorAll('.tm-swing').forEach((el, i) => anims.push(swing(el, i)));
    }

    /* Pendulum: pivot at the top of the strap. Drag sets the angle, release lets it swing back. */
    function swing(el, seed) {
        const card = el.querySelector('.tm-card');
        let angle = 0, vel = 0, drag = false, moved = false, raf = 0, last = 0, t0 = 0, stopped = false;
        const MAX = 38;
        const set = () => { el.style.transform = 'rotate(' + angle.toFixed(2) + 'deg)'; };
        function tick(now) {
            if (stopped) return;
            const dt = Math.min(0.032, (now - (last || now)) / 1000); last = now;
            if (!drag) {
                const breeze = reduce ? 0 : Math.sin((now / 1000) * 0.9 + seed * 1.7) * 0.25;
                const acc = -90 * (angle - breeze) - 4.2 * vel;
                vel += acc * dt; angle += vel * dt;
                if (Math.abs(angle) < 0.02 && Math.abs(vel) < 0.05 && reduce) { angle = 0; vel = 0; }
            }
            set();
            raf = requestAnimationFrame(tick);
        }
        function pointerAngle(e) {
            const r = el.getBoundingClientRect();
            const px = r.left + r.width / 2, py = r.top; // approximate pivot (rotation changes it little)
            const a = Math.atan2(e.clientX - px, Math.max(40, e.clientY - py)) * 180 / Math.PI;
            return Math.max(-MAX, Math.min(MAX, a));
        }
        let sx = 0, sy = 0;
        card.addEventListener('pointerdown', (e) => {
            if (e.target.closest('[data-flip]')) return;
            drag = true; moved = false; sx = e.clientX; sy = e.clientY; vel = 0;
            card.setPointerCapture(e.pointerId); card.classList.add('is-drag');
        });
        card.addEventListener('pointermove', (e) => {
            if (!drag) return;
            if (Math.hypot(e.clientX - sx, e.clientY - sy) > 6) moved = true;
            if (moved) { const na = pointerAngle(e); vel = (na - angle) * 20; angle = na; }
        });
        const end = (e) => {
            if (!drag) return;
            drag = false; card.classList.remove('is-drag');
            if (!moved) flip(); else vel = Math.max(-260, Math.min(260, vel));
        };
        card.addEventListener('pointerup', end);
        card.addEventListener('pointercancel', () => { drag = false; card.classList.remove('is-drag'); });
        function flip() {
            const on = card.classList.toggle('is-flipped');
            const f = card.querySelector('.tm-front'), b = card.querySelector('.tm-back');
            f.setAttribute('aria-hidden', on ? 'true' : 'false'); b.setAttribute('aria-hidden', on ? 'false' : 'true');
            f.querySelector('[data-flip]').tabIndex = on ? -1 : 0; b.querySelector('[data-flip]').tabIndex = on ? 0 : -1;
            if (!reduce) vel += (seed % 2 ? 40 : -40);
        }
        card.querySelectorAll('[data-flip]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); flip(); }));
        card.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); flip(); } });
        // entrance: drop in with a swing the first time it is seen
        if (!reduce) { angle = seed % 2 ? 14 : -14; }
        raf = requestAnimationFrame(tick);
        return { stop() { stopped = true; cancelAnimationFrame(raf); } };
    }

    try {
        const cached = JSON.parse(localStorage.getItem(CACHE) || 'null');
        if (Array.isArray(cached) && cached.length) { rows = cached; render(); }
    } catch (e) { /* ignore */ }

    function load() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { if (rows === null) { rows = []; render(); } return; }
        supabaseClient.from('team_members')
            .select('name,name_ar,role,role_ar,location,location_ar,bio,bio_ar,photo_url,accent')
            .eq('published', true).order('sort_order', { ascending: true }).order('created_at', { ascending: true })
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
