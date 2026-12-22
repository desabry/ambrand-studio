/**
 * Page transition between pages of the site (curtain, stacked, fade, blinds, circle, split).
 * Clicking an internal link covers the screen, loads the next page and uncovers it.
 * Settings come from the dashboard (Appearance, ui.trans.*), cached in localStorage.
 */
(function () {
    'use strict';
    const KEY = 'ambrand-ui-v1', PENDING = 'ambrand-pt';
    const DEF = { 'ui.trans.on': '1', 'ui.trans.style': 'stacked', 'ui.trans.secs': '0.8', 'ui.trans.color': '#010101', 'ui.trans.accent': '#DA1F26', 'ui.trans.dir': 'up', 'ui.trans.text': '', 'ui.trans.textcolor': '#F1F1F2' };
    let cfg = Object.assign({}, DEF);
    try { const c = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.keys(DEF).forEach((k) => { if (c[k] != null) cfg[k] = c[k]; }); } catch (e) { /* ignore */ }
    const STYLES = ['curtain', 'stacked', 'fade', 'blinds', 'circle', 'split'];
    const EASE = 'cubic-bezier(0.76, 0, 0.24, 1)';
    const hex = (v, d) => (/^#[0-9A-Fa-f]{6}$/.test(v || '') ? v : d);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const conf = () => {
        const dir = ['up', 'down', 'left', 'right'].indexOf(cfg['ui.trans.dir']) >= 0 ? cfg['ui.trans.dir'] : 'up';
        const style = reduce ? 'fade' : (STYLES.indexOf(cfg['ui.trans.style']) >= 0 ? cfg['ui.trans.style'] : 'stacked');
        const secs = Math.min(2, Math.max(0.2, parseFloat(cfg['ui.trans.secs']) || 0.8));
        return { on: cfg['ui.trans.on'] !== '0', style, dir, ms: (reduce ? Math.min(secs, 0.25) : secs) * 1000, color: hex(cfg['ui.trans.color'], '#010101'), accent: hex(cfg['ui.trans.accent'], '#DA1F26'), text: String(cfg['ui.trans.text'] || '').slice(0, 30), textColor: hex(cfg['ui.trans.textcolor'], '#F1F1F2') };
    };
    const vert = (d) => d === 'up' || d === 'down';
    const enterFrom = (d) => (d === 'up' ? 'translateY(100%)' : d === 'down' ? 'translateY(-100%)' : d === 'left' ? 'translateX(100%)' : 'translateX(-100%)');
    const exitTo = (d) => (d === 'up' ? 'translateY(-100%)' : d === 'down' ? 'translateY(100%)' : d === 'left' ? 'translateX(-100%)' : 'translateX(100%)');
    const play = (el, frames, ms, delay, ease) => el.animate(frames, { duration: ms, delay: delay, easing: ease, fill: 'both' });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

    function build(c, x, y) {
        const root = document.createElement('div');
        root.setAttribute('aria-hidden', 'true');
        Object.assign(root.style, { position: 'fixed', inset: '0', zIndex: '2147483000', pointerEvents: 'all', overflow: 'hidden' });
        const layers = [];
        const mk = (css) => { const d = document.createElement('div'); Object.assign(d.style, { position: 'absolute', willChange: 'transform, opacity' }, css); root.appendChild(d); layers.push(d); return d; };
        const v = vert(c.dir);
        if (c.style === 'stacked') { mk({ inset: '0', background: c.accent }); mk({ inset: '0', background: c.color }); }
        else if (c.style === 'split') { if (v) { mk({ left: '0', right: '0', top: '0', height: '50.5%', background: c.color }); mk({ left: '0', right: '0', bottom: '0', height: '50.5%', background: c.color }); } else { mk({ top: '0', bottom: '0', left: '0', width: '50.5%', background: c.color }); mk({ top: '0', bottom: '0', right: '0', width: '50.5%', background: c.color }); } }
        else if (c.style === 'blinds') { const n = 6; for (let i = 0; i < n; i++) { const pos = (i * 100 / n) + '%', size = 'calc(' + (100 / n) + '% + 1px)'; mk(v ? { top: '0', bottom: '0', left: pos, width: size, background: c.color } : { left: '0', right: '0', top: pos, height: size, background: c.color }); } }
        else mk({ inset: '0', background: c.color });
        let label = null;
        if (c.text) { label = document.createElement('div'); Object.assign(label.style, { position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 24px', color: c.textColor, fontWeight: '700', fontSize: 'clamp(28px,6vw,72px)', letterSpacing: '-0.04em' }); label.textContent = c.text; root.appendChild(label); }
        document.body.appendChild(root);
        return { root, layers, label, c, x, y };
    }

    async function cover(o, ms) {
        const c = o.c, L = o.layers, a = [], v = vert(c.dir);
        if (c.style === 'curtain') a.push(play(L[0], [{ transform: enterFrom(c.dir) }, { transform: 'none' }], ms, 0, EASE));
        else if (c.style === 'stacked') { const st = ms * 0.18; L.forEach((l, i) => a.push(play(l, [{ transform: enterFrom(c.dir) }, { transform: 'none' }], ms - st, i * st, EASE))); }
        else if (c.style === 'fade') a.push(play(L[0], [{ opacity: 0 }, { opacity: 1 }], ms, 0, 'ease-in-out'));
        else if (c.style === 'circle') { const w = innerWidth, h = innerHeight, r = Math.ceil(Math.hypot(Math.max(o.x, w - o.x), Math.max(o.y, h - o.y))) + 2; a.push(play(o.root, [{ clipPath: 'circle(0px at ' + o.x + 'px ' + o.y + 'px)' }, { clipPath: 'circle(' + r + 'px at ' + o.x + 'px ' + o.y + 'px)' }], ms, 0, EASE)); }
        else if (c.style === 'split') { const p = v ? 'translateY(-100%)' : 'translateX(-100%)', q = v ? 'translateY(100%)' : 'translateX(100%)'; a.push(play(L[0], [{ transform: p }, { transform: 'none' }], ms, 0, EASE)); a.push(play(L[1], [{ transform: q }, { transform: 'none' }], ms, 0, EASE)); }
        else if (c.style === 'blinds') { const n = L.length, each = ms * 0.6, stag = n > 1 ? (ms - each) / (n - 1) : 0, prop = v ? 'scaleY' : 'scaleX', origin = c.dir === 'up' ? 'bottom' : c.dir === 'down' ? 'top' : c.dir === 'left' ? 'right' : 'left'; (c.dir === 'left' ? L.slice().reverse() : L).forEach((l, i) => { l.style.transformOrigin = origin; a.push(play(l, [{ transform: prop + '(0)' }, { transform: prop + '(1)' }], each, i * stag, EASE)); }); }
        if (o.label) a.push(play(o.label, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], ms * 0.55, ms * 0.45, 'cubic-bezier(.22,1,.36,1)'));
        await Promise.all(a.map((x) => x.finished.catch(() => undefined)));
    }

    async function reveal(o, ms) {
        const c = o.c, L = o.layers, a = [], v = vert(c.dir); let off = 0;
        if (o.label) { a.push(play(o.label, [{ opacity: 1 }, { opacity: 0 }], ms * 0.3, 0, 'ease-in')); off = ms * 0.15; }
        if (c.style === 'curtain') a.push(play(L[0], [{ transform: 'none' }, { transform: exitTo(c.dir) }], ms, off, EASE));
        else if (c.style === 'stacked') { const st = ms * 0.18; L.slice().reverse().forEach((l, i) => a.push(play(l, [{ transform: 'none' }, { transform: exitTo(c.dir) }], ms - st, off + i * st, EASE))); }
        else if (c.style === 'fade') a.push(play(L[0], [{ opacity: 1 }, { opacity: 0 }], ms, off, 'ease-in-out'));
        else if (c.style === 'circle') { const w = innerWidth, h = innerHeight, cx = Math.round(w / 2), cy = Math.round(h / 2), r = Math.ceil(Math.hypot(w, h) / 2) + 2; a.push(play(o.root, [{ clipPath: 'circle(' + r + 'px at ' + cx + 'px ' + cy + 'px)' }, { clipPath: 'circle(0px at ' + cx + 'px ' + cy + 'px)' }], ms, off, EASE)); }
        else if (c.style === 'split') { const p = v ? 'translateY(-100%)' : 'translateX(-100%)', q = v ? 'translateY(100%)' : 'translateX(100%)'; a.push(play(L[0], [{ transform: 'none' }, { transform: p }], ms, off, EASE)); a.push(play(L[1], [{ transform: 'none' }, { transform: q }], ms, off, EASE)); }
        else if (c.style === 'blinds') { const n = L.length, each = ms * 0.6, stag = n > 1 ? (ms - each) / (n - 1) : 0, prop = v ? 'scaleY' : 'scaleX', origin = c.dir === 'up' ? 'top' : c.dir === 'down' ? 'bottom' : c.dir === 'left' ? 'left' : 'right'; (c.dir === 'left' ? L.slice().reverse() : L).forEach((l, i) => { l.style.transformOrigin = origin; a.push(play(l, [{ transform: prop + '(1)' }, { transform: prop + '(0)' }], each, off + i * stag, EASE)); }); }
        await Promise.all(a.map((x) => x.finished.catch(() => undefined)));
    }

    let busy = false;
    async function arrive() {
        let p = null; try { p = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); sessionStorage.removeItem(PENDING); } catch (e) { /* ignore */ }
        const root = document.documentElement;
        if (!p || Date.now() - p.t > 8000) { root.classList.remove('pt-in'); return; }
        const c = Object.assign(conf(), { style: p.style || conf().style, dir: p.dir || conf().dir });
        busy = true;
        const o = build(c, innerWidth / 2, innerHeight / 2);
        try { await cover(o, 0); root.classList.remove('pt-in'); await frame(); await sleep(60); await reveal(o, c.ms); } finally { o.root.remove(); root.classList.remove('pt-in'); busy = false; }
    }

    function eligible(e, a) {
        if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
        const raw = a.getAttribute('href');
        if (!raw || raw.charAt(0) === '#' || a.hasAttribute('download') || a.hasAttribute('data-no-transition')) return false;
        if (a.target && a.target !== '_self') return false;
        if (/^(mailto:|tel:|sms:|javascript:)/i.test(raw)) return false;
        let u; try { u = new URL(a.href, location.href); } catch (x) { return false; }
        if (u.origin !== location.origin || /\/admin(\/|$)/.test(u.pathname)) return false;
        if (u.pathname === location.pathname && u.search === location.search) return false;
        return true;
    }
    document.addEventListener('click', async (e) => {
        const a = e.target.closest && e.target.closest('a[href]');
        const c = conf();
        if (!c.on || busy || !eligible(e, a)) return;
        e.preventDefault(); busy = true;
        const href = a.href, o = build(c, e.clientX, e.clientY);
        const go = () => { try { sessionStorage.setItem(PENDING, JSON.stringify({ t: Date.now(), style: c.style, dir: c.dir })); } catch (x) { /* ignore */ } location.assign(href); };
        setTimeout(go, c.ms + 1500); // safety net
        try { await cover(o, c.ms); } catch (x) { /* ignore */ }
        go();
    });
    window.addEventListener('pageshow', (ev) => { if (ev.persisted) { document.querySelectorAll('body > div[aria-hidden][style*="2147483000"]').forEach((n) => n.remove()); document.documentElement.classList.remove('pt-in'); busy = false; } });

    arrive();

    // site icon: uploaded in the dashboard (Appearance), falls back to the built-in icon
    function applyIcon() {
        let u = ''; try { u = (JSON.parse(localStorage.getItem(KEY) || '{}') || {})['ui.site.icon'] || ''; } catch (e) { /* ignore */ }
        if (!/^https:\/\/\S+$/.test(u)) return;
        document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="shortcut icon"]').forEach((l) => { l.href = u; l.removeAttribute('type'); });
    }
    applyIcon();
    document.addEventListener('DOMContentLoaded', () => { if (window.AmbrandUI && window.AmbrandUI.listeners) window.AmbrandUI.listeners.push(applyIcon); });

    // keep the cache fresh on pages that do not load effects.js
    function refresh() {
        if (window.AmbrandUI || typeof supabaseClient === 'undefined' || !supabaseClient) return;
        supabaseClient.from('site_content').select('key,en').like('key', 'ui.%').then((res) => {
            if (res.error || !Array.isArray(res.data)) return;
            let all = {}; try { all = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* ignore */ }
            Object.keys(all).forEach((k) => { if (/^ui\.(trans\.|site\.)/.test(k)) delete all[k]; });
            res.data.forEach((r) => { if (r && r.key && r.en != null) all[r.key] = r.en; });
            try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) { /* ignore */ }
            applyIcon();
        }, () => {});
    }
    document.addEventListener('DOMContentLoaded', refresh);
    if (document.readyState !== 'loading') refresh();
})();
