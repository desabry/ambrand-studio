/**
 * Sketch board on the home page: pen, eraser, line, rectangle, circle, colours, stroke width,
 * grid, undo/redo/clear and PNG export. Strokes are kept on the visitor's own device only.
 * It can be switched off from the dashboard (Appearance).
 */
(function () {
    'use strict';
    const sec = document.getElementById('sketch');
    const cv = document.getElementById('sketchCanvas');
    if (!sec || !cv) return;
    const ctx = cv.getContext('2d');
    const wrap = cv.parentElement;
    const SAVE = 'ambrand-sketch-v1';
    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const L = {
        en: { pen: 'Pen', eraser: 'Eraser', line: 'Line', rect: 'Rectangle', circle: 'Circle', color: 'Colour', width: 'Stroke width', grid: 'Grid', undo: 'Undo', redo: 'Redo', clear: 'Clear', save: 'Download PNG', send: 'Send us your sketch' },
        ar: { pen: 'قلم', eraser: 'ممحاة', line: 'خط', rect: 'مستطيل', circle: 'دائرة', color: 'اللون', width: 'سمك الخط', grid: 'شبكة', undo: 'تراجع', redo: 'إعادة', clear: 'مسح', save: 'تحميل PNG', send: 'ابعتلنا الاسكتش' }
    };
    const t = (k) => L[lang()][k];
    const COLORS = ['#010101', '#DA1F26', '#545759', '#A5A4A7', '#FFFFFF'];
    const state = { tool: 'pen', color: '#010101', width: 6, grid: false };
    let strokes = [], redo = [], cur = null, W = 0, H = 0, dpr = 1;
    try { const s = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (s && Array.isArray(s.strokes)) strokes = s.strokes.slice(0, 600); } catch (e) { /* ignore */ }

    function applyOn() {
        const ui = window.AmbrandUI;
        const off = ui && ui.get('ui.draw.on') === '0';
        sec.hidden = !!off;
        document.querySelectorAll('[data-sketch-link]').forEach((a) => { a.hidden = !!off; });
    }
    applyOn();
    if (window.AmbrandUI) window.AmbrandUI.listeners.push(applyOn);

    /* ---- UI ---- */
    const tools = [
        { id: 'pen', d: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z' },
        { id: 'eraser', d: 'M20 20H8l-4.5-4.5a2 2 0 010-2.8L13 3.2a2 2 0 012.8 0L21 8.4a2 2 0 010 2.8L11 21M8 20l-4.5-4.5' },
        { id: 'line', d: 'M5 19L19 5' },
        { id: 'rect', d: 'M4 6h16v12H4z' },
        { id: 'circle', d: 'M12 3a9 9 0 100 18 9 9 0 000-18z' }
    ];
    const bar = document.getElementById('sketchBar');
    const icon = (d) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
    function buildBar() {
        bar.innerHTML =
            '<div class="sk-group" role="group" aria-label="Tools">' + tools.map((x) => '<button type="button" class="sk-btn" data-tool="' + x.id + '" aria-pressed="' + (state.tool === x.id) + '" title="' + t(x.id) + '" aria-label="' + t(x.id) + '">' + icon(x.d) + '</button>').join('') + '</div>' +
            '<div class="sk-group" role="group" aria-label="' + t('color') + '">' + COLORS.map((c) => '<button type="button" class="sk-sw" data-color="' + c + '" style="--c:' + c + '" aria-pressed="' + (state.color.toLowerCase() === c.toLowerCase()) + '" aria-label="' + t('color') + ' ' + c + '"></button>').join('') + '<input type="color" class="sk-pick" id="skPick" value="' + state.color + '" aria-label="' + t('color') + '"></div>' +
            '<label class="sk-range"><span>' + t('width') + '</span><input type="range" id="skW" min="1" max="40" value="' + state.width + '"></label>' +
            '<div class="sk-group"><button type="button" class="sk-btn" id="skGrid" aria-pressed="' + state.grid + '" title="' + t('grid') + '" aria-label="' + t('grid') + '">' + icon('M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16') + '</button>' +
            '<button type="button" class="sk-btn" id="skUndo" title="' + t('undo') + '" aria-label="' + t('undo') + '">' + icon('M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3') + '</button>' +
            '<button type="button" class="sk-btn" id="skRedo" title="' + t('redo') + '" aria-label="' + t('redo') + '">' + icon('M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3') + '</button>' +
            '<button type="button" class="sk-btn" id="skClear" title="' + t('clear') + '" aria-label="' + t('clear') + '">' + icon('M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3') + '</button></div>' +
            '<div class="sk-group sk-end"><button type="button" class="sk-cta" id="skSave">' + t('save') + '</button><a class="sk-link" href="index.html#contact">' + t('send') + '</a></div>';
        sync();
    }
    function sync() { document.getElementById('skUndo').disabled = !strokes.length; document.getElementById('skRedo').disabled = !redo.length; document.getElementById('skClear').disabled = !strokes.length; }

    bar.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.tool) { state.tool = b.dataset.tool; bar.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', x === b)); }
        else if (b.dataset.color) { state.color = b.dataset.color; bar.querySelectorAll('[data-color]').forEach((x) => x.setAttribute('aria-pressed', x === b)); document.getElementById('skPick').value = state.color; if (state.tool === 'eraser') setTool('pen'); }
        else if (b.id === 'skGrid') { state.grid = !state.grid; b.setAttribute('aria-pressed', state.grid); wrap.classList.toggle('has-grid', state.grid); }
        else if (b.id === 'skUndo') undo(); else if (b.id === 'skRedo') redoIt(); else if (b.id === 'skClear') clearAll(); else if (b.id === 'skSave') save();
    });
    bar.addEventListener('input', (e) => {
        if (e.target.id === 'skW') state.width = +e.target.value;
        else if (e.target.id === 'skPick') { state.color = e.target.value; bar.querySelectorAll('[data-color]').forEach((x) => x.setAttribute('aria-pressed', false)); if (state.tool === 'eraser') setTool('pen'); }
    });
    function setTool(id) { state.tool = id; bar.querySelectorAll('[data-tool]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.tool === id)); }

    /* ---- Canvas ---- */
    function size() {
        const r = wrap.getBoundingClientRect(); dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = Math.round(r.width); H = Math.round(r.height);
        cv.width = W * dpr; cv.height = H * dpr; render();
    }
    function paint(c, s, w, h) {
        c.save(); c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = s.w;
        c.strokeStyle = s.c; c.globalCompositeOperation = s.t === 'eraser' ? 'destination-out' : 'source-over';
        const P = s.p, k = (n) => n * (w || W), j = (n) => n * (h || H);
        c.beginPath();
        if (s.t === 'pen' || s.t === 'eraser') {
            if (P.length === 1) { c.fillStyle = s.t === 'eraser' ? '#000' : s.c; c.arc(k(P[0][0]), j(P[0][1]), s.w / 2, 0, 7); c.fill(); }
            else { c.moveTo(k(P[0][0]), j(P[0][1])); for (let i = 1; i < P.length; i++) { const m = [(P[i - 1][0] + P[i][0]) / 2, (P[i - 1][1] + P[i][1]) / 2]; c.quadraticCurveTo(k(P[i - 1][0]), j(P[i - 1][1]), k(m[0]), j(m[1])); } c.lineTo(k(P[P.length - 1][0]), j(P[P.length - 1][1])); c.stroke(); }
        } else {
            const a = P[0], b = P[P.length - 1];
            if (s.t === 'line') { c.moveTo(k(a[0]), j(a[1])); c.lineTo(k(b[0]), j(b[1])); }
            else if (s.t === 'rect') c.rect(k(Math.min(a[0], b[0])), j(Math.min(a[1], b[1])), k(Math.abs(b[0] - a[0])), j(Math.abs(b[1] - a[1])));
            else if (s.t === 'circle') { const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; c.ellipse(k(cx), j(cy), Math.abs(k(b[0] - a[0])) / 2, Math.abs(j(b[1] - a[1])) / 2, 0, 0, Math.PI * 2); }
            c.stroke();
        }
        c.restore();
    }
    function render() {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
        strokes.forEach((s) => paint(ctx, s)); if (cur) paint(ctx, cur);
    }
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    cv.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; cv.setPointerCapture(e.pointerId); e.preventDefault();
        cur = { t: state.tool, c: state.color, w: state.tool === 'eraser' ? state.width * 3 : state.width, p: [pt(e)] }; render();
    });
    cv.addEventListener('pointermove', (e) => {
        if (!cur) return; const p = pt(e);
        if (cur.t === 'pen' || cur.t === 'eraser') cur.p.push(p); else cur.p = [cur.p[0], p];
        render();
    });
    const end = () => { if (!cur) return; strokes.push(cur); cur = null; redo = []; persist(); render(); sync(); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    function persist() { try { const s = JSON.stringify({ strokes: strokes }); if (s.length < 400000) localStorage.setItem(SAVE, s); } catch (e) { /* ignore */ } }
    function undo() { if (!strokes.length) return; redo.push(strokes.pop()); persist(); render(); sync(); }
    function redoIt() { if (!redo.length) return; strokes.push(redo.pop()); persist(); render(); sync(); }
    function clearAll() { if (!strokes.length) return; strokes = []; redo = []; persist(); render(); sync(); }
    cv.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? redoIt() : undo(); e.preventDefault(); }
        else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { redoIt(); e.preventDefault(); }
    });
    function save() {
        const w = 1600, h = Math.round(1600 * H / W), out = document.createElement('canvas'); out.width = w; out.height = h;
        const c = out.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
        if (state.grid) { c.strokeStyle = 'rgba(1,1,1,.09)'; c.lineWidth = 1; for (let x = 0; x <= w; x += 40) { c.beginPath(); c.moveTo(x + .5, 0); c.lineTo(x + .5, h); c.stroke(); } for (let y = 0; y <= h; y += 40) { c.beginPath(); c.moveTo(0, y + .5); c.lineTo(w, y + .5); c.stroke(); } }
        const layer = document.createElement('canvas'); layer.width = w; layer.height = h; const lc = layer.getContext('2d');
        const scale = w / W; strokes.forEach((s) => paint(lc, Object.assign({}, s, { w: s.w * scale }), w, h)); c.drawImage(layer, 0, 0);
        out.toBlob((b) => { if (!b) return; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'ambrand-sketch.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png');
    }

    buildBar(); size();
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(wrap); else window.addEventListener('resize', size);
    document.addEventListener('ambrand:langchange', buildBar);
})();
