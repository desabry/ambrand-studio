const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');
const validator = require('validator');
const nodemailer = require('nodemailer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: true, limit: '50kb' }));

// Only expose public asset folders. Serving the whole project root used to
// leak server.js, package.json, SQL schemas, the PHP backend and Site.7z.
const staticOpts = { maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0 };
app.use('/css', express.static(path.join(ROOT, 'css'), staticOpts));
app.use('/js', express.static(path.join(ROOT, 'js'), staticOpts));
app.use('/images', express.static(path.join(ROOT, 'images'), staticOpts));
// GSAP (installed with npm) for the static pages: <script src="/vendor/gsap/gsap.min.js"></script>
app.use('/vendor/gsap', express.static(path.join(ROOT, 'node_modules', 'gsap', 'dist'), staticOpts));

// Public pages: clean URL and .html URL both work
const pages = {
    '/': 'index.html',
    '/works': 'works.html',
    '/work-details': 'work-details.html',
    '/about': 'about.html',
    '/community': 'community.html',
    '/logo-gallery': 'logo-gallery.html',
    '/auth': 'auth.html',
    '/dashboard': 'dashboard.html'
};

Object.entries(pages).forEach(([route, file]) => {
    const send = (req, res) => res.sendFile(path.join(ROOT, file));
    app.get(route, send);
    if (route !== '/') app.get(`/${file}`, send);
});
app.get('/index.html', (req, res) => res.sendFile(path.join(ROOT, 'index.html')));

// Sections that live on the home page (these pages never existed as files)
const sectionRedirects = { services: 'services', contact: 'contact', clients: 'clients' };
Object.entries(sectionRedirects).forEach(([name, anchor]) => {
    app.get([`/${name}`, `/${name}.html`], (req, res) => res.redirect(301, `/#${anchor}`));
});

// ---------- Leads: every contact message is saved to data/leads.jsonl,
// and emailed to LEADS_TO when SMTP settings are present in .env ----------
const LEADS_FILE = path.join(ROOT, 'data', 'leads.jsonl');
const mailer = process.env.SMTP_HOST
    ? nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    })
    : null;

function saveLead(lead) {
    fs.mkdirSync(path.dirname(LEADS_FILE), { recursive: true });
    fs.appendFileSync(LEADS_FILE, JSON.stringify(lead) + '\n');
}

async function emailLead(lead) {
    if (!mailer || !process.env.LEADS_TO) return false;
    await mailer.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: process.env.LEADS_TO,
        replyTo: lead.email,
        subject: `New website enquiry from ${lead.name}${lead.subject ? ': ' + lead.subject : ''}`,
        text: [
            `Name: ${lead.name}`,
            `Email: ${lead.email}`,
            lead.phone ? `Phone: ${lead.phone}` : '',
            lead.subject ? `Subject: ${lead.subject}` : '',
            '',
            lead.message,
            '',
            `Received: ${lead.receivedAt}`
        ].filter((l) => l !== '').join('\n')
    });
    return true;
}

// Contact form
app.post('/api/contact', async (req, res) => {
    const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const name = clean(req.body.name, 120);
    const email = clean(req.body.email, 200);
    const phone = clean(req.body.phone, 40);
    const subject = clean(req.body.subject || req.body.service, 200);
    const message = clean(req.body.message, 5000);

    if (!name || !email || !message) {
        return res.status(400).json({ success: false, error: 'Missing required fields' });
    }
    if (!validator.isEmail(email)) {
        return res.status(400).json({ success: false, error: 'Invalid email format' });
    }

    const lead = { name, email, phone, subject, message, receivedAt: new Date().toISOString() };
    try {
        saveLead(lead);
    } catch (err) {
        console.error('Could not save lead:', err);
        return res.status(500).json({ success: false, error: 'Could not save message' });
    }
    let emailed = false;
    try {
        emailed = await emailLead(lead);
    } catch (err) {
        console.error('Lead saved but email notification failed:', err.message);
    }
    console.log(`New lead from ${email} (saved${emailed ? ', emailed' : ''})`);
    return res.status(200).json({ success: true, message: 'Success' });
});

// Newsletter
app.post('/api/newsletter', (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    if (!email) {
        return res.status(400).json({ success: false, message: 'Email is required' });
    }
    if (!validator.isEmail(email)) {
        return res.status(400).json({ success: false, message: 'Invalid email address' });
    }
    console.log('New newsletter subscription:', { email, timestamp: new Date() });
    return res.json({ success: true, message: 'Subscribed successfully' });
});

// 404
app.use((req, res) => {
    res.status(404).sendFile(path.join(ROOT, '404.html'));
});

app.listen(PORT, () => {
    console.log(`Ambrand Studio server is running on http://localhost:${PORT}`);
});
