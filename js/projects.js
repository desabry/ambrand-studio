/**
 * Portfolio data + rendering for the public site.
 * The built-in list is shown by default. If Supabase is available and the
 * `projects` table has published projects, those replace the built-in list.
 */
(function () {
    'use strict';

    const IMG = (id, w, h) => `https://images.unsplash.com/${id}?auto=format&fit=crop&q=80&w=${w}&h=${h}`;

    // Dummy portfolio (Dec 2026): local placeholder visuals in images/work/<id>/. Replace with real case studies.
    const DEFAULT_PROJECTS = [
        {
            id: 'qahwa', category: 'branding', year: '2026',
            title: { en: 'Qahwa Coffee Roasters', ar: 'قهوة للتحميص' },
            client: { en: 'Qahwa Artisanal Coffee', ar: 'قهوة الحرفية' },
            services: { en: 'Brand Strategy, Visual Identity, Packaging Design, UI/UX Design', ar: 'استراتيجية العلامة، الهوية البصرية، تصميم التغليف، تصميم واجهات المستخدم' },
            challenge: {
                en: 'Qahwa needed a brand identity that bridged the gap between traditional Arabic coffee heritage and modern, third-wave coffee culture. They required a complete overhaul of their visual presence to appeal to a younger audience while keeping their core heritage values.',
                ar: 'احتاجت قهوة إلى هوية تجمع بين تراث القهوة العربية التقليدية وثقافة القهوة الحديثة. كانوا بحاجة إلى إعادة بناء كاملة لحضورهم البصري لجذب جمهور أصغر سناً مع الحفاظ على قيمهم الأصيلة.'
            },
            solution: {
                en: 'We developed a brand strategy built on a minimalist approach with deep, rich earth tones. By blending classic calligraphy with clean sans-serif typography, we created packaging and digital touchpoints that feel both timeless and contemporary.',
                ar: 'طورنا استراتيجية تعتمد على البساطة مع ألوان ترابية غنية. ومن خلال المزج بين الخط العربي الكلاسيكي والخطوط الحديثة، صممنا تغليفاً ونقاط تواصل رقمية تبدو خالدة ومعاصرة في آن واحد.'
            },
            cover: 'images/work/qahwa/cover.svg',
            gallery: ['images/work/qahwa/g1.svg', 'images/work/qahwa/g2.svg', 'images/work/qahwa/g3.svg']
        },
        {
            id: 'tech-solutions', category: 'logo', year: '2026',
            title: { en: 'Tech Solutions Digital Identity', ar: 'هوية تك سوليوشنز الرقمية' },
            client: { en: 'Tech Solutions Inc.', ar: 'تك سوليوشنز' },
            services: { en: 'Logo Design, Brand Guidelines', ar: 'تصميم الشعار، دليل الهوية' },
            challenge: { en: 'A growing technology company needed a mark that signals innovation and trust as it moves into digital transformation work.', ar: 'احتاجت شركة تقنية نامية إلى شعار يعبّر عن الابتكار والثقة مع توسعها في مجال التحول الرقمي.' },
            solution: { en: 'A modern logo and complete brand guidelines built on a precise geometric system that scales from app icons to large signage.', ar: 'شعار عصري ودليل هوية متكامل مبني على نظام هندسي دقيق يتدرج من أيقونات التطبيقات إلى اللافتات الكبيرة.' },
            cover: 'images/work/tech-solutions/cover.svg',
            gallery: ['images/work/tech-solutions/g1.svg', 'images/work/tech-solutions/g2.svg', 'images/work/tech-solutions/g3.svg']
        },
        {
            id: 'organic-beauty', category: 'packaging', year: '2026',
            title: { en: 'Organic Beauty Packaging', ar: 'تغليف أورجانك بيوتي' },
            client: { en: 'Natural Beauty Co.', ar: 'ناتشورال بيوتي' },
            services: { en: 'Packaging Design, Print Production', ar: 'تصميم التغليف، الإنتاج الطباعي' },
            challenge: { en: 'An organic skincare line wanted packaging that looks premium on the shelf while staying true to its sustainability promise.', ar: 'أرادت علامة عناية طبيعية تغليفاً فاخراً على الرفوف مع الالتزام بوعدها في الاستدامة.' },
            solution: { en: 'Eco-friendly packaging made from sustainable materials, with a calm palette and tactile finishes that tell the product story.', ar: 'تغليف صديق للبيئة من مواد مستدامة، بألوان هادئة وتشطيبات ملموسة تروي قصة المنتج.' },
            cover: 'images/work/organic-beauty/cover.svg',
            gallery: ['images/work/organic-beauty/g1.svg', 'images/work/organic-beauty/g2.svg', 'images/work/organic-beauty/g3.svg']
        },
        {
            id: 'fitness-pro', category: 'motion', year: '2026',
            title: { en: 'Fitness Pro Promo Video', ar: 'فيديو فيتنس برو الترويجي' },
            client: { en: 'Fitness Pro Gym', ar: 'فيتنس برو' },
            services: { en: 'Motion Graphics, Video Production', ar: 'موشن جرافيك، إنتاج الفيديو' },
            challenge: { en: 'A fitness chain launching new branches needed a high-energy campaign video for social and in-gym screens.', ar: 'احتاجت سلسلة صالات رياضية تفتتح فروعاً جديدة إلى فيديو حملة مليء بالطاقة للسوشيال ميديا والشاشات.' },
            solution: { en: 'A dynamic promotional video with bold kinetic typography and motion graphics cut for every platform.', ar: 'فيديو ترويجي ديناميكي بخطوط متحركة جريئة وموشن جرافيك مُعدّ لكل منصة.' },
            cover: 'images/work/fitness-pro/cover.svg',
            gallery: ['images/work/fitness-pro/g1.svg', 'images/work/fitness-pro/g2.svg', 'images/work/fitness-pro/g3.svg']
        },
        {
            id: 'luxury-hotels', category: 'website', year: '2026',
            title: { en: 'Luxury Hotels Booking Website', ar: 'موقع حجز لاكشري هوتيلز' },
            client: { en: 'Luxury Hotels Group', ar: 'مجموعة لاكشري هوتيلز' },
            services: { en: 'UX/UI Design, Web Development', ar: 'تصميم تجربة المستخدم، تطوير المواقع' },
            challenge: { en: 'A hotel group needed a booking experience as refined as their properties.', ar: 'احتاجت مجموعة فندقية إلى تجربة حجز راقية بمستوى فنادقها.' },
            solution: { en: 'A premium booking platform with a sophisticated, effortless user experience on every device.', ar: 'منصة حجز فاخرة بتجربة مستخدم أنيقة وسلسة على جميع الأجهزة.' },
            cover: 'images/work/luxury-hotels/cover.svg',
            gallery: ['images/work/luxury-hotels/g1.svg', 'images/work/luxury-hotels/g2.svg', 'images/work/luxury-hotels/g3.svg']
        },
        {
            id: '3d-product', category: '3d', year: '2026',
            title: { en: '3D Product Modeling', ar: 'نمذجة منتجات ثلاثية الأبعاد' },
            client: { en: 'Tech Gadgets Ltd.', ar: 'تك جادجتس' },
            services: { en: '3D Modeling, Rendering', ar: 'النمذجة ثلاثية الأبعاد، الإخراج' },
            challenge: { en: 'A product launch campaign needed visuals before the physical product was ready.', ar: 'احتاجت حملة إطلاق منتج إلى صور قبل جاهزية المنتج الفعلي.' },
            solution: { en: 'Photorealistic 3D models and renders used across the launch campaign.', ar: 'نماذج وصور ثلاثية الأبعاد واقعية استُخدمت في حملة الإطلاق بالكامل.' },
            cover: 'images/work/3d-product/cover.svg',
            gallery: ['images/work/3d-product/g1.svg', 'images/work/3d-product/g2.svg', 'images/work/3d-product/g3.svg']
        },
        {
            id: 'essentials', category: 'branding', year: '2026',
            title: { en: 'Essentials Brand Strategy', ar: 'استراتيجية علامة إسنشالز' },
            client: { en: 'Essentials Retail', ar: 'إسنشالز للتجزئة' },
            services: { en: 'Brand Strategy, Visual Identity', ar: 'استراتيجية العلامة، الهوية البصرية' },
            challenge: { en: 'A retail chain preparing to expand needed a clear, consistent brand across every store.', ar: 'احتاجت سلسلة متاجر تستعد للتوسع إلى علامة واضحة ومتسقة في جميع فروعها.' },
            solution: { en: 'A comprehensive brand strategy and visual identity system built for roll-out.', ar: 'استراتيجية علامة شاملة ونظام هوية بصرية جاهز للتطبيق في كل الفروع.' },
            cover: 'images/work/essentials/cover.svg',
            gallery: ['images/work/essentials/g1.svg', 'images/work/essentials/g2.svg', 'images/work/essentials/g3.svg']
        },
        {
            id: 'startup-hub', category: 'logo', year: '2026',
            title: { en: 'Start-Up Hub Logo', ar: 'شعار ستارت أب هب' },
            client: { en: 'Start-Up Hub', ar: 'ستارت أب هب' },
            services: { en: 'Logo Design, Identity', ar: 'تصميم الشعار، الهوية' },
            challenge: { en: 'A co-working space and incubator wanted a mark as energetic as its founders.', ar: 'أرادت مساحة عمل مشتركة وحاضنة أعمال شعاراً مليئاً بالحيوية مثل روادها.' },
            solution: { en: 'A dynamic, modular logo that adapts across programs and events.', ar: 'شعار ديناميكي مرن يتكيف مع البرامج والفعاليات المختلفة.' },
            cover: 'images/work/startup-hub/cover.svg',
            gallery: ['images/work/startup-hub/g1.svg', 'images/work/startup-hub/g2.svg', 'images/work/startup-hub/g3.svg']
        },
        {
            id: 'premium-fragrance', category: 'packaging', year: '2026',
            title: { en: 'Premium Fragrance Packaging', ar: 'تغليف عطور فاخرة' },
            client: { en: 'Luxury Scents', ar: 'لاكشري سنتس' },
            services: { en: 'Packaging Design', ar: 'تصميم التغليف' },
            challenge: { en: 'A new fragrance line needed packaging worthy of a luxury gift.', ar: 'احتاج خط عطور جديد إلى تغليف يليق بهدية فاخرة.' },
            solution: { en: 'Elegant packaging with gold foil details and a refined unboxing experience.', ar: 'تغليف أنيق بتفاصيل من رقائق الذهب وتجربة فتح علبة راقية.' },
            cover: 'images/work/premium-fragrance/cover.svg',
            gallery: ['images/work/premium-fragrance/g1.svg', 'images/work/premium-fragrance/g2.svg', 'images/work/premium-fragrance/g3.svg']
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

    let currentFilter = 'all';

    function renderGrid() {
        const grid = document.getElementById('projectGrid');
        if (!grid) return;
        const limit = parseInt(grid.getAttribute('data-limit'), 10) || Infinity;
        const list = projects.filter((p) => currentFilter === 'all' || p.category === currentFilter).slice(0, limit);
        grid.innerHTML = list.length
            ? list.map(grid.getAttribute('data-style') === 'stack' ? stackHTML : cardHTML).join('')
            : '<p class="grid-empty">' + esc(window.AmbrandI18n ? window.AmbrandI18n.t('work.empty') : 'No projects yet.') + '</p>';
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

    function render() { renderGrid(); renderDetails(); }

    async function loadFromSupabase() {
        if (typeof supabaseClient === 'undefined' || !supabaseClient) { dbLoaded = true; renderDetails(); return; }
        try {
            // RLS returns only published projects to visitors.
            const { data, error } = await supabaseClient
                .from('projects')
                .select('*')
                .eq('status', 'published')
                .order('sort_order', { ascending: true })
                .order('created_at', { ascending: false });
            dbLoaded = true;
            if (error || !data || !data.length) { renderDetails(); return; }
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
            if (!dbLoaded) { dbLoaded = true; renderDetails(); }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        bindFilters();
        render();
        loadFromSupabase();
    });
    document.addEventListener('ambrand:langchange', render);
})();
