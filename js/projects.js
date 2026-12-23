/**
 * Portfolio data + rendering for the public site.
 * The built-in list is shown by default. If Supabase is available and the
 * `projects` table has published projects, those replace the built-in list.
 */
(function () {
    'use strict';

    const IMG = (id, w, h) => `https://images.unsplash.com/${id}?auto=format&fit=crop&q=80&w=${w}&h=${h}`;

    // Shown only when the database can't be reached. Real work only, no placeholders.
    const DEFAULT_PROJECTS = [
        {
            id: 'apex-construction', category: 'branding', year: '2026',
            title: 'Apex Construction',
            client: 'Apex Construction',
            services: 'Logo design, Visual identity, Stationery, Brand guidelines',
            challenge: 'Logo, visual identity and stationery system for Apex Construction, with a full brand guidelines document.',
            solution: '',
            cover: 'images/work/apex-construction/cover.jpg',
            gallery: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'].map((g) => 'images/work/apex-construction/' + g + '.jpg')
        }
    ];

    // Map free-text categories (e.g. from the dashboard) to filter keys
    function normalizeCategory(cat) {
        const c = String(cat || '').toLowerCase();
        if (c.includes('logo')) return 'logo';
        if (c.includes('pack')) return 'packaging';
        if (c.includes('motion') || c.includes('video')) return 'motion';
        if (c.includes('web') || c.includes('ui')) return 'website';
        if (c.includes('3d')) return '3d';
        return 'branding';
    }

    let projects = DEFAULT_PROJECTS.slice();
    let dbLoaded = false;

    const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
    const pick = (v) => (v && typeof v === 'object' ? (v[lang()] || v.en || '') : (v || ''));
    const coverUrl = (p, w, h) => (/^https?:|^\/|^images\//.test(p.cover) ? p.cover : IMG(p.cover, w, h));
    const catLabel = (key) => (window.AmbrandI18n ? window.AmbrandI18n.t('cat.' + key) : key);
    const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const initials = (s) => String(s).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();


    // Studio North-style card: square image, uppercase title, category line, year on the right
    function projectHTML(p) {
        const title = pick(p.title);
        return '<a class="sn-project reveal is-visible" href="' + esc(p.url || ('work-details.html?id=' + encodeURIComponent(p.id))) + '" data-category="' + esc(p.category) + '">' +
            '<div class="sn-project-media">' +
            '<span class="sn-project-ph" aria-hidden="true">' + esc(initials(title)) + '</span>' +
            '<img src="' + esc(coverUrl(p, 1400, 1400)) + '" alt="' + esc(title) + '" loading="lazy" width="1400" height="1400" onerror="this.remove()">' +
            '</div>' +
            '<div class="sn-project-meta"><div><h3>' + esc(title) + '</h3>' +
            '<span class="sn-project-cat">' + esc(catLabel(p.category)) + '</span></div>' +
            (p.year ? '<span class="sn-project-year">' + esc(p.year) + '</span>' : '') + '</div>' +
            '</a>';
    }
    const cardHTML = projectHTML;
    const tr = (k, fb) => (window.AmbrandI18n ? window.AmbrandI18n.t(k) : fb);

    // Agentic-style stacked card: full-width rounded panel, details left, cover right
    function stackHTML(p) {
        const title = pick(p.title);
        const href = esc(p.url || ('work-details.html?id=' + encodeURIComponent(p.id)));
        const row = (k, fb, v) => v ? '<div><dt>' + esc(tr(k, fb)) + '</dt><dd>' + esc(v) + '</dd></div>' : '';
        return '<article class="ag-work" data-category="' + esc(p.category) + '">' +
            '<div class="ag-work-info">' +
            '<span class="ag-label">' + esc(tr('ag.work', 'Work')) + '</span>' +
            '<h3 class="ag-work-title">' + esc(title) + '</h3>' +
            '<a class="ag-work-link" href="' + href + '">' + esc(tr('ag.view', 'View project')) + '</a>' +
            '<dl class="ag-work-meta">' + row('pd.category', 'Category', catLabel(p.category)) + row('pd.client', 'Client', pick(p.client)) + row('pd.year', 'Year', p.year) + '</dl>' +
            '</div>' +
            '<a class="ag-work-media" href="' + href + '" tabindex="-1" aria-hidden="true">' +
            '<img src="' + esc(coverUrl(p, 1400, 1000)) + '" alt="" loading="lazy" width="1400" height="1000" onerror="this.remove()">' +
            '</a>' +
            '</article>';
    }

    // Home page card: image, client name and one line
    function explorersHTML(p) {
        const title = pick(p.title);
        return '<a class="fx-card" href="' + esc(p.url || ('work-details.html?id=' + encodeURIComponent(p.id))) + '">' +
            '<span class="fx-card-media"><img src="' + esc(coverUrl(p, 1600, 1400)) + '" alt="" loading="lazy" onerror="this.remove()"></span>' +
            '<h3>' + esc(title) + '</h3>' +
            '<p>' + esc([catLabel(p.category), p.year].filter(Boolean).join(lang() === 'ar' ? '، ' : ', ')) + '</p>' +
            '</a>';
    }

    let currentFilter = 'all';

    function renderGrid() {
        const grid = document.getElementById('projectGrid');
        if (!grid || !dbLoaded) return; // wait for the published list, so projects don't swap after they appear
        const limit = parseInt(grid.getAttribute('data-limit'), 10) || Infinity;
        const list = projects.filter((p) => currentFilter === 'all' || p.category === currentFilter).slice(0, limit);
        grid.innerHTML = list.length
            ? list.map({ stack: stackHTML, explorers: explorersHTML }[grid.getAttribute('data-style')] || cardHTML).join('')
            : '<p class="grid-empty">' + esc(window.AmbrandI18n ? window.AmbrandI18n.t('work.empty') : 'No projects yet.') + '</p>';
    }

    // Hide filters that have no published project, and the whole row when only one category is left.
    function syncFilters() {
        const used = new Set(projects.map((p) => p.category));
        document.querySelectorAll('.filter-btn').forEach((b) => {
            const f = b.getAttribute('data-filter');
            b.hidden = f !== 'all' && !used.has(f);
        });
        document.querySelectorAll('.filters').forEach((el) => { el.hidden = used.size < 2; });
    }

    function bindFilters() {
        document.querySelectorAll('.filter-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                currentFilter = btn.getAttribute('data-filter');
                document.querySelectorAll('.filter-btn').forEach((b) => {
                    const on = b === btn;
                    b.classList.toggle('is-active', on);
                    b.setAttribute('aria-pressed', on ? 'true' : 'false');
                });
                renderGrid();
            });
        });
    }

    // Behance-style project page blocks (dashboard > Projects > Project page).
    const safeImg = (u) => (/^https:\/\//.test(u || '') || /^images\//.test(u || '')) ? u : '';
    function videoEmbed(u) {
        u = String(u || '').trim();
        let m = u.match(/^https:\/\/(?:www\.)?youtube\.com\/watch\?(?:[^#]*&)?v=([\w-]{11})/) || u.match(/^https:\/\/youtu\.be\/([\w-]{11})/);
        if (m) return 'https://www.youtube.com/embed/' + m[1];
        m = u.match(/^https:\/\/(?:www\.)?vimeo\.com\/(\d+)/);
        return m ? 'https://player.vimeo.com/video/' + m[1] : '';
    }
    function renderBlocks(blocks) {
        const ar = document.documentElement.lang === 'ar';
        return blocks.map((b) => {
            if (!b || typeof b !== 'object') return '';
            if (b.type === 'image' && safeImg(b.url)) return '<figure class="pb pb-img"><img src="' + esc(safeImg(b.url)) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></figure>';
            if (b.type === 'grid' && Array.isArray(b.urls)) {
                const cols = b.cols === 2 ? 2 : 3;
                return '<div class="pb pb-grid" style="--cols:' + cols + '">' + b.urls.filter(safeImg).map((u) => '<img src="' + esc(safeImg(u)) + '" alt="" loading="lazy" onerror="this.remove()">').join('') + '</div>';
            }
            if (b.type === 'text') {
                const h = (ar && b.heading_ar) || b.heading || '', t = (ar && b.body_ar) || b.body || '';
                if (!h && !t) return '';
                return '<div class="pb pb-text">' + (h ? '<h3>' + esc(h) + '</h3>' : '') + (t ? '<p>' + esc(t) + '</p>' : '') + '</div>';
            }
            if (b.type === 'video' && videoEmbed(b.url)) return '<div class="pb pb-video"><iframe src="' + esc(videoEmbed(b.url)) + '" title="Video" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
            if (b.type === 'button') {
                const l = (ar && b.label_ar) || b.label || '';
                if (!l || !/^https:\/\/\S+$/.test(b.url || '')) return '';
                return '<div class="pb pb-btn"><a class="btn btn-primary" href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l) + '</a></div>';
            }
            return '';
        }).join('');
    }

    function renderDetails() {
        const root = document.querySelector('[data-p="title"]');
        if (!root) return;
        const id = new URLSearchParams(location.search).get('id');
        let idx = projects.findIndex((p) => String(p.id) === id);
        // A dashboard project (uuid) arrives a moment later from Supabase; don't flash another project first.
        if (idx < 0 && /^[0-9a-f-]{36}$/i.test(id || '') && !dbLoaded) return;
        if (idx < 0) idx = 0;
        const p = projects[idx];
        const next = projects[(idx + 1) % projects.length];
        const set = (key, val) => document.querySelectorAll('[data-p="' + key + '"]').forEach((el) => { el.textContent = val; });

        set('title', pick(p.title));
        set('category', catLabel(p.category));
        set('client', pick(p.client));
        set('services', pick(p.services) || catLabel(p.category));
        set('year', p.year || '');
        set('challenge', pick(p.challenge));
        set('solution', pick(p.solution));
        document.querySelectorAll('[data-p="solution"], [data-p="challenge"]').forEach((el) => {
            if (el.parentNode) el.parentNode.style.display = el.textContent.trim() ? '' : 'none';
        });
        set('nextTitle', pick(next.title));
        document.title = pick(p.title) + ' — Ambrand Studio';

        const cover = document.querySelector('[data-p="cover"]');
        if (cover) { cover.src = coverUrl(p, 1920, 960); cover.alt = pick(p.title); cover.onerror = () => cover.remove(); }

        const tags = document.querySelector('[data-p="tags"]');
        if (tags) {
            tags.innerHTML = String(pick(p.services)).split(/[,،]\s*/).filter(Boolean)
                .map((s) => '<span class="chip">' + esc(s) + '</span>').join('');
        }

        const gallery = document.querySelector('[data-p="gallery"]');
        if (gallery) {
            const blocks = Array.isArray(p.blocks) ? p.blocks : [];
            const section = gallery.parentNode;
            if (blocks.length) {
                gallery.className = 'container project-blocks';
                gallery.innerHTML = renderBlocks(blocks);
                const bg = p.pageBg || '';
                section.style.background = bg;
                section.style.color = bg && bg !== '#F1F1F2' ? '#fff' : '';
                section.style.padding = bg ? '64px 0' : '0 0 40px';
                section.style.display = '';
            } else {
                gallery.className = 'container project-gallery';
                section.style.background = ''; section.style.color = ''; section.style.padding = '';
                section.style.paddingTop = '0';
                const shapes = ['wide', 'tall', 'tall', 'wide'];
                const imgs = (p.gallery || []).length ? p.gallery : [];
                gallery.innerHTML = imgs.map((g, i) => {
                    const shape = shapes[i % shapes.length];
                    const url = /^https?:|^\/|^images\//.test(g) ? g : IMG(g, shape === 'wide' ? 1600 : 800, shape === 'wide' ? 800 : 1000);
                    return '<figure class="' + shape + ' reveal is-visible"><img src="' + esc(url) + '" alt="" loading="lazy" onerror="this.parentNode.remove()"></figure>';
                }).join('');
                section.style.display = imgs.length ? '' : 'none';
            }
        }

        const nextLink = document.querySelector('[data-p="next"]');
        if (nextLink) nextLink.href = 'work-details.html?id=' + encodeURIComponent(next.id);
    }

    function render() { if (dbLoaded) syncFilters(); renderGrid(); renderDetails(); }

    async function loadFromSupabase() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { dbLoaded = true; render(); return; }
        try {
            // RLS returns only published projects to visitors.
            const { data, error } = await supabaseClient
                .from('projects')
                .select('*')
                .eq('status', 'published')
                .order('sort_order', { ascending: true })
                .order('created_at', { ascending: false });
            dbLoaded = true;
            if (error || !data || !data.length) { render(); return; }
            const both = (en, ar) => (ar ? { en: en || ar, ar: ar } : (en || ''));
            const list = data.map((p) => ({
                id: p.id,
                featured: !!p.featured,
                category: normalizeCategory(p.category),
                year: p.year || (p.date ? String(p.date).slice(0, 4) : ''),
                title: both(p.title, p.title_ar),
                client: both(p.client, p.client_ar),
                services: both(p.services || (p.tags || []).join(', '), p.services_ar),
                challenge: both(p.challenge || p.description || '', p.challenge_ar),
                solution: both(p.solution || '', p.solution_ar),
                cover: p.cover_url || '',
                gallery: Array.isArray(p.gallery) ? p.gallery : [],
                blocks: Array.isArray(p.blocks) ? p.blocks : [],
                pageBg: /^#[0-9A-Fa-f]{6}$/.test(p.page_bg || '') ? p.page_bg : '',
                url: p.project_url && /^https?:/i.test(p.project_url) ? p.project_url : ''
            }));
            // Featured projects lead (the home page shows the first few).
            projects = list.filter((p) => p.featured).concat(list.filter((p) => !p.featured));
            render();
        } catch (err) {
            console.warn('Could not load projects from Supabase; showing built-in portfolio.', err);
        } finally {
            if (!dbLoaded) { dbLoaded = true; render(); }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        bindFilters();
        render();
        loadFromSupabase();
    });
    document.addEventListener('ambrand:langchange', render);
})();
