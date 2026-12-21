/**
 * Fake 3D depth parallax (vanilla port of the Framer "Fake3d" component).
 * A photo (or video) plus a grey depth map; near areas move more than far ones as the cursor / finger moves.
 * With no depth map, brightness is used as depth (bright = near), which gives a softer effect.
 * window.mountFake3d(container, opts) -> { destroy() } or null when WebGL is unavailable.
 */
(function () {
    'use strict';
    const VS = 'attribute vec2 aPosition;varying vec2 vUv;void main(){vUv=aPosition*0.5+0.5;vUv.y=1.0-vUv.y;gl_Position=vec4(aPosition,0.0,1.0);}';
    const FS = [
        'precision mediump float;',
        'uniform sampler2D originalTexture;uniform sampler2D depthTexture;',
        'uniform vec2 uMouse;uniform vec2 uThreshold;uniform vec4 uCover;',
        'uniform float uMirror;uniform float uDepthInvert;uniform float uIntro;uniform float uLuma;',
        'varying vec2 vUv;',
        'vec2 mapUv(vec2 v){if(uMirror<0.5)return v;vec2 m=mod(v,2.0);return mix(m,2.0-m,step(1.0,m));}',
        'void main(){',
        ' vec2 baseUv=uCover.xy+vUv*uCover.zw;',
        ' float depth;',
        ' if(uLuma>0.5){depth=dot(texture2D(originalTexture,mapUv(baseUv)).rgb,vec3(0.299,0.587,0.114));}',
        ' else{depth=texture2D(depthTexture,mapUv(baseUv)).r;}',
        ' if(uDepthInvert>0.5)depth=1.0-depth;',
        ' vec2 offset=vec2((depth-0.5)*uMouse.x/uThreshold.x,(depth-0.5)*uMouse.y/uThreshold.y);',
        ' gl_FragColor=texture2D(originalTexture,mapUv(baseUv+offset*uIntro));',
        '}'
    ].join('\n');
    const isVid = (u) => /\.(mp4|webm|mov)(\?|#|$)/i.test(u || '');
    const ease = (t) => 1 - Math.pow(1 - t, 3);

    function shader(gl, type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    function texture(gl) {
        const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        return t;
    }
    function loadImage(url) { return new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
    function loadVideo(url) {
        return new Promise((res) => {
            const v = document.createElement('video'); let done = false;
            v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
            v.onloadeddata = () => { if (!done) { done = true; res(v); } }; v.onerror = () => { done = true; res(null); };
            v.src = url;
        });
    }
    function fit(w, h, iw, ih) { // "cover"
        const ca = w / h, ia = iw / ih;
        if (ca > ia) { const s = ia / ca; return [0, (1 - s) * 0.5, 1, s]; }
        const s = ca / ia; return [(1 - s) * 0.5, 0, s, 1];
    }

    window.mountFake3d = function (container, o) {
        const canvas = document.createElement('canvas');
        canvas.style.cssText = 'display:block;position:absolute;inset:0;width:100%;height:100%;opacity:0';
        canvas.setAttribute('aria-hidden', 'true');
        const gl = canvas.getContext('webgl', { alpha: false, antialias: true });
        if (!gl) return null;
        const vs = shader(gl, gl.VERTEX_SHADER, VS), fs = shader(gl, gl.FRAGMENT_SHADER, FS);
        if (!vs || !fs) return null;
        const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        container.appendChild(canvas);
        const U = {}; ['uMouse', 'uThreshold', 'uCover', 'uMirror', 'uDepthInvert', 'uIntro', 'uLuma', 'originalTexture', 'depthTexture'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
        const pos = gl.getAttribLocation(prog, 'aPosition');
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const strength = Math.min(2, Math.max(0, (parseFloat(o.strength) || 50) / 100));
        let tex = { o: null, d: null, ov: null, dv: null }, size = { w: 1, h: 1 }, raf = 0, alive = true, inView = true, ready = false;
        const cur = { x: 0, y: 0, lx: 0, ly: 0 };
        let last = performance.now(), start = last;

        function frame(t) {
            raf = 0; if (!alive || !ready || !inView) return;
            if (tex.ov) { gl.bindTexture(gl.TEXTURE_2D, tex.o); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex.ov); } catch (e) { /* ignore */ } }
            if (tex.dv) { gl.bindTexture(gl.TEXTURE_2D, tex.d); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex.dv); } catch (e) { /* ignore */ } }
            const dt = Math.min((t - last) / 1000, 0.05); last = t;
            const ip = reduce ? 1 : Math.min(1, (t - start) / 1400), ie = ease(ip), el = (t - start) / 1000;
            const tx = cur.x * strength * ie, ty = -cur.y * strength * ie;
            cur.lx += (tx - cur.lx) * 5 * dt; cur.ly += (ty - cur.ly) * 5 * dt;
            const w = container.clientWidth || 1, h = container.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
            const cw = Math.max(1, Math.floor(w * dpr)), ch = Math.max(1, Math.floor(h * dpr));
            if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
            canvas.style.opacity = String(ie); canvas.style.transform = 'scale(' + (1 + (1 - ie) * 0.06) + ')';
            gl.viewport(0, 0, cw, ch); gl.useProgram(prog);
            const c = fit(w, h, size.w, size.h);
            gl.uniform2f(U.uMouse, cur.lx + Math.sin(el * 3.2) * (1 - ie) * 0.18, cur.ly + Math.cos(el * 2.6) * (1 - ie) * 0.12);
            gl.uniform2f(U.uThreshold, 20, 35); gl.uniform4f(U.uCover, c[0], c[1], c[2], c[3]);
            gl.uniform1f(U.uMirror, 1); gl.uniform1f(U.uDepthInvert, o.invert ? 1 : 0); gl.uniform1f(U.uIntro, ie); gl.uniform1f(U.uLuma, o.depth ? 0 : 1);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.o); gl.uniform1i(U.originalTexture, 0);
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.d || tex.o); gl.uniform1i(U.depthTexture, 1);
            gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(pos); gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            raf = requestAnimationFrame(frame);
        }
        function kick() { if (!raf && alive && ready && inView) { last = performance.now(); raf = requestAnimationFrame(frame); } }

        (async function setup() {
            const video = isVid(o.src);
            tex.o = texture(gl);
            if (video) {
                const v = await loadVideo(o.src); if (!alive) return; if (!v) { o.onError && o.onError(); return; }
                tex.ov = v; size = { w: v.videoWidth || 1, h: v.videoHeight || 1 };
                if (o.depth && isVid(o.depth)) { const dv = await loadVideo(o.depth); if (!alive) return; if (dv) { tex.dv = dv; tex.d = texture(gl); } else o.depth = ''; }
                else if (o.depth) { const di = await loadImage(o.depth); if (!alive) return; if (di) { tex.d = texture(gl); gl.bindTexture(gl.TEXTURE_2D, tex.d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, di); } else o.depth = ''; }
                if (!reduce) { v.play().catch(() => {}); if (tex.dv) tex.dv.play().catch(() => {}); }
            } else {
                const im = await loadImage(o.src); if (!alive) return; if (!im) { o.onError && o.onError(); return; }
                gl.bindTexture(gl.TEXTURE_2D, tex.o); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); size = { w: im.naturalWidth, h: im.naturalHeight };
                if (o.depth) { const di = await loadImage(o.depth); if (!alive) return; if (di) { tex.d = texture(gl); gl.bindTexture(gl.TEXTURE_2D, tex.d); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, di); } else o.depth = ''; }
            }
            ready = true; start = performance.now(); kick();
        })();

        const hostRect = () => (o.listen || container).getBoundingClientRect();
        const move = (x, y) => { const r = hostRect(); if (!r.width || !r.height) return; cur.x = (x - r.left) / r.width - 0.5; cur.y = (y - r.top) / r.height - 0.5; kick(); };
        const onMove = (e) => move(e.clientX, e.clientY), onTouch = (e) => { const t = e.touches[0]; if (t) move(t.clientX, t.clientY); };
        const reset = () => { cur.x = 0; cur.y = 0; kick(); };
        const host = o.listen || container;
        if (!reduce) { host.addEventListener('mousemove', onMove); host.addEventListener('mouseleave', reset); host.addEventListener('touchmove', onTouch, { passive: true }); host.addEventListener('touchend', reset); }
        const io = new IntersectionObserver((es) => { inView = es[0].isIntersecting; if (inView) { kick(); if (tex.ov && !reduce) tex.ov.play().catch(() => {}); if (tex.dv && !reduce) tex.dv.play().catch(() => {}); } else { if (tex.ov) tex.ov.pause(); if (tex.dv) tex.dv.pause(); } }, { threshold: 0.05 });
        io.observe(container);

        return {
            destroy() {
                alive = false; cancelAnimationFrame(raf); io.disconnect();
                host.removeEventListener('mousemove', onMove); host.removeEventListener('mouseleave', reset); host.removeEventListener('touchmove', onTouch); host.removeEventListener('touchend', reset);
                [tex.ov, tex.dv].forEach((v) => { if (v) { v.pause(); v.removeAttribute('src'); v.load(); } });
                canvas.remove();
            }
        };
    };
})();
