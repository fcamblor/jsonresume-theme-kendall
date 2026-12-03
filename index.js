var fs = require('fs');
var _ = require('lodash');
var gravatar = require('gravatar');
var Mustache = require('mustache');
var { marked } = require('marked');
var QRCode = require('qrcode');
var pdfAssets = require('./lib/pdf-assets');

marked.setOptions({ breaks: true, gfm: true });

var INTERACTIVE_URL = 'https://fcamblor.github.io/resume.html';
var NOW = new Date();
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Nature of an entry ("type" field in resume.json); labelled in entry meta and drawn distinctly on the timeline.
var TYPE_LABELS = {
    'self-employed': 'Self-employed',
    'volunteer': 'Volunteer',
    'product': 'Own SaaS product',
    'selfware': 'Selfware',
    'training': 'Training'
};
var TIMELINE_LEGEND = [
    { type: 'employee', label: 'Employee' },
    { type: 'self-employed', label: 'Self-employed' },
    { type: 'mission', label: 'Client project' },
    { type: 'product', label: 'Own product' },
    { type: 'training', label: 'Training' },
    { type: 'volunteer', label: 'Volunteer & community' }
];

// Number of highlights kept visible before the "more" disclosure.
var KEY_HIGHLIGHTS = 3;

// Entries trimmed from every PDF export (both variants).
var PDF_FILTERS = {
    workHide: ['ViteMaDose', 'BDX I/O Conference'],
    workHideHighlights: ['DevXWeb (SASU)'],
    workHideSummary: ['4SH'],
    workHideDescAndHighlights: ['SQLI'],
    volunteerHideHighlights: ['BDX I/O Association', 'Devoxx France'],
    projectsHideDescAndHighlights: ['ViteMaDose', 'Cinatis', 'Training Materials Designer and Trainer at 4SH Learning']
};

// Extra trimming for the condensed (2 pages) PDF.
var CONDENSED = {
    projectsHide: ['ViteMaDose', 'Training Materials Designer and Trainer at 4SH Learning', 'Cinatis', 'Marguerite Mobile'],
    workHideSummary: ['4SH'],
    // Oldest employer, least relevant for AI roles: its room keeps project entries whole.
    workHide: ['SQLI'],
    publicationsMax: 0,
    // Highlights kept per project, by index in its non-dated highlights, chosen for
    // relevance to AI engineering roles (ATS keywords + impact), not by position.
    // Projects missing here keep their first highlight only.
    projectHighlights: {
        'AI Factory @ Dentalsoft': [0, 1, 2, 4],
        'Jarvis @ Ecomicro': [2, 3, 4],
        'AI-Powered Developer Experience Program @ Betclic': [0, 2, 3],
        'AI PoC @ BeCLM': [0, 1, 2],
        'Tornade': [0, 2],
        // Ownership already stated by the DevXWeb employment summary.
        'Voxxrin 3': [],
        'CHEP Carrier Management Suite': []
    },
    // Projects whose keyword chips stay visible (they carry ATS keywords).
    projectKeywords: ['AI Factory @ Dentalsoft', 'Jarvis @ Ecomicro', 'AI-Powered Developer Experience Program @ Betclic', 'AI PoC @ BeCLM'],
    // Only the most recent project keeps its description.
    projectLeads: ['AI Factory @ Dentalsoft']
};

function md(text) {
    if (!text) return text;
    return marked(text).replace(/<\/?p>/g, '').trim();
}

// Inline SVG QR code (synchronous, no quiet zone: the layout adds its own spacing).
function qrSvg(text) {
    var m = QRCode.create(text, { errorCorrectionLevel: 'L' }).modules;
    var d = '';
    for (var r = 0; r < m.size; r++) {
        for (var c = 0; c < m.size; c++) {
            if (m.get(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
        }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + m.size + ' ' + m.size +
        '" shape-rendering="crispEdges" aria-hidden="true"><path d="' + d + '"/></svg>';
}

function slug(text) {
    return String(text).toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function parseDate(str) {
    if (!str) return null;
    var p = str.split('-');
    return { y: +p[0], m: p[1] ? +p[1] - 1 : 0, d: p[2] ? +p[2] : 1 };
}

function fmtMonth(dt) {
    return dt ? MONTHS[dt.m] + ' ' + dt.y : 'Present';
}

function toYearFloat(dt) {
    var d = dt || { y: NOW.getFullYear(), m: NOW.getMonth(), d: NOW.getDate() };
    return d.y + d.m / 12 + (d.d - 1) / 365;
}

function duration(start, end) {
    if (!start) return '';
    var e = end || { y: NOW.getFullYear(), m: NOW.getMonth() };
    var months = (e.y - start.y) * 12 + (e.m - start.m);
    if (months < 1) months = 1;
    if (months < 12) return months + ' mo';
    var years = Math.round(months / 6) / 2;
    return (years % 1 === 0 ? years : years.toFixed(1)) + ' yr' + (years >= 2 ? 's' : '');
}

function period(entry, startKey, endKey) {
    var start = parseDate(entry[startKey || 'startDate']);
    var end = parseDate(entry[endKey || 'endDate']);
    return {
        start: start,
        end: end,
        startLabel: start ? fmtMonth(start) : '',
        endLabel: end ? fmtMonth(end) : 'Present',
        isCurrent: !end,
        duration: duration(start, end),
        sortKey: entry[startKey || 'startDate'] || ''
    };
}

// Splits raw highlights into: key metrics, a dated log ("2016: ..."),
// and skill lines ("Hard skills: a, b") rendered as chips.
function classifyHighlights(highlights) {
    var plain = [];
    var log = [];
    var skillGroups = [];
    (highlights || []).forEach(function (h) {
        if (!h) return;
        var dated = /^(\d{4}):\s*(.*)$/.exec(h);
        var skills = /^(Hard|Soft) skills:\s*(.*)$/i.exec(h);
        if (dated) {
            log.push({ year: dated[1], html: md(dated[2]) });
        } else if (skills) {
            skillGroups.push({
                label: skills[1] + ' skills',
                items: skills[2].split(/,\s*/).filter(Boolean)
            });
        } else {
            plain.push(md(h));
        }
    });
    return {
        key: plain.slice(0, KEY_HIGHLIGHTS),
        extra: plain.slice(KEY_HIGHLIGHTS),
        log: log,
        skillGroups: skillGroups
    };
}

function buildEntry(raw, opts) {
    var p = period(raw);
    var hl = classifyHighlights(raw.highlights);
    var entry = {
        id: opts.prefix + '-' + slug(raw.name || raw.organization),
        type: raw.type || opts.defaultType,
        typeLabel: TYPE_LABELS[raw.type] || null,
        name: raw.name || raw.organization,
        shortName: raw.shortName || raw.name || raw.organization,
        role: opts.role,
        entity: raw.entity,
        url: raw.url,
        urlLabel: raw.url ? raw.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : null,
        lead: md(raw.description || raw.summary),
        period: p,
        keywords: raw.keywords || [],
        hasKeywords: !!(raw.keywords && raw.keywords.length),
        key: hl.key,
        extra: hl.extra,
        log: hl.log,
        hasLog: hl.log.length > 0,
        skillGroups: hl.skillGroups,
        moreCount: hl.extra.length + hl.log.length + hl.skillGroups.length
    };
    entry.hasKey = entry.key.length > 0;
    entry.hasMore = entry.moreCount > 0;
    entry.isLong = (raw.highlights || []).length > 7;
    return entry;
}

function hideHighlights(entry) {
    entry.key = [];
    entry.hasKey = false;
    hideMore(entry);
}

function hideMore(entry) {
    entry.extra = [];
    entry.log = [];
    entry.hasLog = false;
    entry.skillGroups = [];
    entry.moreCount = 0;
    entry.hasMore = false;
}

function profileText(p, isPdf) {
    // PDF: bare URLs, which ATS parsers detect (a lone username is not linked to its network).
    if (isPdf) return p.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    if (p.username) return p.network.toLowerCase() === 'twitter' ? '@' + p.username : p.username;
    return p.url;
}

function itemsHtml(items) {
    return (items || []).map(function (item) {
        return {
            html: md(item.text),
            subitems: (item.subitems || []).map(md),
            hasSubitems: !!(item.subitems && item.subitems.length)
        };
    });
}

// PDF layout for ATS parsers: each employer is followed by the projects run for it, so a
// parser attaches titles and dates to the right company. Employers are ordered by their most
// recent project (the current AI work comes first). Projects with no employer are listed apart.
function groupByEmployer(work, missions) {
    var attached = {};
    var groups = work.map(function (w) {
        var shortName = w.rawName.replace(/\s*\(.*\)\s*$/, '');
        var own = missions.filter(function (m) {
            var owner = m.employer || m.entity;
            return owner === w.rawName || owner === shortName || m.rawName === w.rawName;
        });
        own.forEach(function (m) { attached[m.id] = true; });
        var latest = _.max(own.map(function (m) { return m.period.sortKey; }).concat([w.period.sortKey]));
        return { employer: w, projects: own, hasProjects: own.length > 0, latest: latest };
    });
    groups = _.sortBy(groups, 'latest').reverse();
    var others = missions.filter(function (m) { return !attached[m.id]; });
    return { groups: groups, others: others };
}

async function render(resume) {
    var target = process.env.RESUME_TARGET === 'pdf' ? 'pdf' : 'html';
    var variant = target === 'pdf' && process.env.RESUME_PDF_VARIANT === 'condensed' ? 'condensed' : 'full';
    var isPdf = target === 'pdf';
    var isCondensed = variant === 'condensed';

    var basics = resume.basics || {};
    var extras = (resume.meta && resume.meta.extras) || {};

    // ----- Missions (projects) -----
    var missions = _.sortBy(resume.projects || [], function (p) { return p.startDate || ''; }).reverse()
        .map(function (p) {
            var e = buildEntry(p, { prefix: 'mission', defaultType: 'mission', role: (p.roles || []).join(', ') });
            e.rawName = p.name;
            e.employer = p.employer;
            return e;
        });

    // ----- Employment (work) -----
    // Volunteer "work" entries are not employment: they are already covered by
    // their project (ViteMaDose) or community (BDX I/O Association) counterpart.
    var employment = (resume.work || []).filter(function (w) { return w.type !== 'volunteer'; });
    var work = _.sortBy(employment, function (w) { return w.startDate || ''; }).reverse()
        .map(function (w) {
            var e = buildEntry(w, { prefix: 'work', defaultType: 'employee', role: w.position });
            e.rawName = w.name;
            // Missions run for this employer: matching entity, or same name.
            var shortName = w.name.replace(/\s*\(.*\)\s*$/, '');
            e.missions = missions.filter(function (m) {
                return m.entity === w.name || m.entity === shortName || m.rawName === w.name;
            }).map(function (m) { return { id: m.id, name: m.name }; });
            e.hasMissions = e.missions.length > 0;
            return e;
        });

    // ----- Community (volunteer) -----
    var community = _.sortBy(resume.volunteer || [], function (v) { return v.startDate || ''; }).reverse()
        .map(function (v) {
            var e = buildEntry(v, { prefix: 'community', defaultType: 'volunteer', role: v.position });
            e.rawName = v.organization;
            e.url = null;
            return e;
        });

    // ----- PDF trimming -----
    if (isPdf) {
        work = work.filter(function (w) { return PDF_FILTERS.workHide.indexOf(w.rawName) === -1; });
        // Per-entry skill chips duplicate the Skills section.
        [].concat(work, missions).forEach(function (e) {
            e.moreCount -= e.skillGroups.length;
            e.skillGroups = [];
            e.hasMore = e.moreCount > 0;
        });
        work.forEach(function (w) {
            if (PDF_FILTERS.workHideSummary.indexOf(w.rawName) !== -1) w.lead = null;
            if (PDF_FILTERS.workHideHighlights.indexOf(w.rawName) !== -1) hideHighlights(w);
            if (PDF_FILTERS.workHideDescAndHighlights.indexOf(w.rawName) !== -1) {
                hideHighlights(w);
                w.lead = null;
            }
        });
        community.forEach(function (v) {
            if (PDF_FILTERS.volunteerHideHighlights.indexOf(v.rawName) !== -1) hideHighlights(v);
        });
        missions.forEach(function (m) {
            if (PDF_FILTERS.projectsHideDescAndHighlights.indexOf(m.rawName) !== -1) {
                hideHighlights(m);
                m.lead = null;
            }
        });
    }
    if (isCondensed) {
        missions = missions.filter(function (m) { return CONDENSED.projectsHide.indexOf(m.rawName) === -1; });
        missions.forEach(function (m) {
            var all = m.key.concat(m.extra);
            var picks = CONDENSED.projectHighlights[m.rawName] || [0];
            hideMore(m);
            m.key = picks.map(function (i) { return all[i]; }).filter(Boolean);
            m.hasKey = m.key.length > 0;
            if (CONDENSED.projectLeads.indexOf(m.rawName) === -1) m.lead = null;
            if (CONDENSED.projectKeywords.indexOf(m.rawName) === -1) { m.keywords = []; m.hasKeywords = false; }
        });
        work = work.filter(function (w) { return CONDENSED.workHide.indexOf(w.rawName) === -1; });
        work.forEach(function (w) {
            hideHighlights(w);
            if (CONDENSED.workHideSummary.indexOf(w.rawName) !== -1) w.lead = null;
        });
        community.forEach(function (c) { hideHighlights(c); c.lead = null; });
    }
    // Employer links only point to missions still rendered.
    var renderedMissionIds = missions.map(function (m) { return m.id; });
    work.forEach(function (w) {
        w.missions = w.missions.filter(function (m) { return renderedMissionIds.indexOf(m.id) !== -1; });
        w.hasMissions = w.missions.length > 0;
    });

    // ----- Career timeline (Gantt) -----
    var allDated = [].concat(resume.work || [], resume.projects || [], resume.volunteer || []);
    var minYear = _.min(allDated.map(function (x) { return parseDate(x.startDate); }).filter(Boolean).map(function (d) { return d.y; }));
    var maxYear = NOW.getFullYear() + 1;
    var span = maxYear - minYear;
    function bar(entry, kind) {
        var start = toYearFloat(entry.period.start);
        var end = toYearFloat(entry.period.end);
        return {
            id: entry.id,
            label: entry.shortName,
            kind: kind,
            type: entry.type,
            left: ((start - minYear) / span * 100).toFixed(2),
            width: Math.max(1.6, (end - start) / span * 100).toFixed(2),
            isCurrent: entry.period.isCurrent,
            dates: entry.period.startLabel + ' - ' + entry.period.endLabel,
            duration: entry.period.duration,
            fullName: entry.name,
            role: entry.role,
            entity: entry.entity,
            typeName: (_.find(TIMELINE_LEGEND, { type: entry.type === 'selfware' ? 'product' : entry.type }) || {}).label,
            popEnd: (start - minYear) / span > 0.55
        };
    }
    var timelineGroups = [
        { label: 'Employment', rows: work.map(function (w) { return bar(w, 'work'); }) },
        { label: 'Projects & products', rows: missions.map(function (m) { return bar(m, 'mission'); }) },
        { label: 'Community', rows: community.map(function (c) { return bar(c, 'community'); }) }
    ].filter(function (g) { return g.rows.length; });
    var ticks = [];
    for (var y = Math.ceil(minYear / 2) * 2; y <= maxYear; y += 2) {
        ticks.push({ year: y, left: ((y - minYear) / span * 100).toFixed(2) });
    }

    // ----- Publications -----
    var publications = _.sortBy(resume.publications || [], 'releaseDate').reverse().map(function (p) {
        var d = parseDate(p.releaseDate);
        return {
            name: p.name.replace(/\s*\(Fr\S*ric Camblor\)\s*$/, ''),
            publisher: p.publisher,
            url: p.url,
            qr: isPdf && p.url ? qrSvg(p.url) : null,
            dateLabel: d ? MONTHS[d.m] + ' ' + d.y : '',
            year: d ? d.y : '',
            summary: isCondensed ? null : md(p.summary),
            kind: /youtube|slides/.test(p.url || '') ? 'Talk' : 'Article'
        };
    });
    if (isCondensed) publications = publications.slice(0, CONDENSED.publicationsMax);

    // ----- Skills grouped by level -----
    var levels = [];
    (resume.skills || []).forEach(function (s) {
        var level = s.level || '';
        var group = _.find(levels, { level: level });
        if (!group) {
            group = { level: level, skills: [] };
            levels.push(group);
        }
        group.skills.push({ name: s.name, keywords: s.keywords || [] });
    });

    // ----- Side facts -----
    var education = (resume.education || []).map(function (e) {
        var start = parseDate(e.startDate);
        var end = parseDate(e.endDate);
        var years = [start && start.y, end && end.y].filter(Boolean);
        return {
            institution: e.institution,
            studyType: e.studyType,
            area: e.area,
            years: years.length ? Math.max.apply(null, years) : ''
        };
    });
    var certificates = (resume.certificates || []).map(function (c) {
        var d = parseDate(c.date);
        return { name: c.name, issuer: c.issuer, url: c.url, dateLabel: d ? MONTHS[d.m] + ' ' + d.y : '' };
    });

    var experience = isPdf ? groupByEmployer(work, missions) : null;
    if (experience) {
        // Projects follow their employer on paper: no "Projects:" link line needed.
        work.forEach(function (w) { w.hasMissions = false; });
        experience.groups.forEach(function (g) { g.projects.forEach(function (m) { m.isSub = true; }); });
    }
    // Keyword chips carry a separator so text extractors don't merge multi-word tags.
    [].concat(missions, work, community).forEach(function (e) {
        e.keywordList = e.keywords.map(function (k, i) { return { name: k, last: i === e.keywords.length - 1 }; });
    });
    var timelineImage = isPdf && !isCondensed
        ? await pdfAssets.timelinePng({ groups: timelineGroups, ticks: ticks, legend: TIMELINE_LEGEND }, 688)
        : null;
    var headline = (basics.label || '').split('·')[0].trim();

    var location = basics.location || {};
    var view = {
        isPdf: isPdf,
        isHtml: !isPdf,
        isCondensed: isCondensed,
        variantClass: isPdf ? 'is-pdf is-' + variant : 'is-screen',
        interactiveUrl: INTERACTIVE_URL,
        // Invisible text for ATS/LLM parsers, PDF only, opt-in via meta.extras.atsNote.
        atsNote: isPdf ? (extras.atsNote || null) : null,
        webQr: isPdf ? qrSvg(INTERACTIVE_URL) : null,
        // Full PDF: Skills before Talks, so the talks grid fills the last page in one piece.
        skillsFirst: isPdf && !isCondensed,
        interactiveUrlLabel: INTERACTIVE_URL.replace(/^https?:\/\//, ''),
        name: basics.name,
        label: basics.label,
        // PDF title (Chrome copies <title> into the PDF metadata) and web tab title.
        docTitle: isPdf ? basics.name + ' - ' + headline + ' - Resume' : basics.name + ' · Resume',
        keywordsMeta: (resume.skills || []).map(function (s) { return (s.keywords || []).join(', '); }).join(', '),
        jsonLd: isPdf ? null : JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Person',
            name: basics.name,
            jobTitle: headline,
            email: basics.email ? 'mailto:' + basics.email : undefined,
            url: INTERACTIVE_URL,
            address: { '@type': 'PostalAddress', addressLocality: (basics.location || {}).city, addressCountry: (basics.location || {}).countryCode },
            sameAs: (basics.profiles || []).map(function (p) { return p.url; }),
            knowsAbout: _.flatten((resume.skills || []).map(function (s) { return s.keywords || []; }))
        }).replace(/</g, '\\u003c'),
        pdfFontCss: isPdf ? pdfAssets.fontFaceCss() : null,
        experience: experience,
        // Full PDF: education fills page 1 under the timeline, Experience opens page 2.
        educationEarly: isPdf && !isCondensed,
        educationLate: isCondensed,
        hasOtherProjects: !!(experience && experience.others.length),
        timelineImage: timelineImage,
        lead: md(basics.summary),
        photo: basics.image || (basics.email ? gravatar.url(basics.email, { s: '200', r: 'pg', d: 'mm' }) : null),
        email: basics.email,
        phone: basics.phone,
        phoneHref: basics.phone ? basics.phone.replace(/[^\d+]/g, '') : null,
        url: basics.url,
        locationLine: [location.city, location.region ? location.region.replace(/^\(.*?\)\s*/, '') : null].filter(Boolean).join(', '),
        locationNote: (location.region && /^\((.*?)\)/.exec(location.region) || [])[1],
        profiles: (basics.profiles || []).map(function (p) {
            return { network: p.network === 'Twitter' ? 'X' : p.network, url: p.url, text: profileText(p, isPdf) };
        }),
        lookingFor: itemsHtml(extras.looking_for && extras.looking_for.items),
        offering: itemsHtml(extras.offering && extras.offering.items),
        missions: missions,
        work: work,
        community: community,
        hasCommunity: community.length > 0,
        timeline: { groups: timelineGroups, ticks: ticks, legend: TIMELINE_LEGEND },
        publications: publications,
        hasPublications: publications.length > 0,
        skillLevels: levels,
        education: education,
        certificates: certificates,
        hasCertificates: certificates.length > 0,
        languages: resume.languages || [],
        interests: (resume.interests || []).map(function (i) { return i.name; }),
        hasInterests: !!(resume.interests && resume.interests.length),
        css: fs.readFileSync(__dirname + '/style.css', 'utf-8'),
        printcss: fs.readFileSync(__dirname + '/print.css', 'utf-8'),
        js: isPdf ? '' : fs.readFileSync(__dirname + '/resume.client.js', 'utf-8')
    };
    view.interestsLine = view.interests.join(', ');

    var template = fs.readFileSync(__dirname + '/resume.template', 'utf8');
    var out = Mustache.render(template, view, {
        skills: fs.readFileSync(__dirname + '/skills.template', 'utf8'),
        entry: fs.readFileSync(__dirname + '/entry.template', 'utf8'),
        education: fs.readFileSync(__dirname + '/education.template', 'utf8')
    });
    return isPdf ? out : openLinksInNewTab(out);
}

// Web version: every outgoing link opens in a new tab. In-page anchors, mailto: and tel: are left alone.
function openLinksInNewTab(html) {
    return html.replace(/<a\b([^>]*)>/g, function (tag, attrs) {
        var href = /\bhref="([^"]*)"/.exec(attrs);
        if (!href || /^(#|mailto:|tel:)/.test(href[1]) || /\btarget=/.test(attrs)) return tag;
        return '<a' + attrs + ' target="_blank" rel="noopener">';
    });
}

module.exports = {
    render: render,
    pdfRenderOptions: {
        mediaType: 'print',
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        // No footer: Chrome writes a Puppeteer footer before the page content, so text extractors
        // read it as the first line of the resume, and a CSS fixed footer overlaps the content of
        // the following pages. The web link already sits in the masthead.
        displayHeaderFooter: false
    }
};
