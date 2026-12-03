// PDF-only assets: static fonts and the timeline image.
//
// Why static fonts: the Google Fonts CSS serves variable fonts (wght/opsz axes), which the
// Chrome used by resume-cli embeds as Type 3 fonts without real space characters. Text
// extractors (ATS parsers, `pdftotext -raw`) then read "LeadAIEngineer". Fontsource ships one
// static file per weight, which Chrome embeds as TrueType with proper spaces.
var fs = require('fs');
var path = require('path');
var wawoff2 = require('wawoff2');
var { Resvg } = require('@resvg/resvg-js');

var FONTS = [
    { pkg: 'figtree', family: 'Figtree', files: ['400', '500', '600', '700', '400-italic'] },
    { pkg: 'source-serif-4', family: 'Source Serif 4', files: ['400', '600', '400-italic'] }
];

function pkgDir(pkg) {
    return path.dirname(require.resolve('@fontsource/' + pkg + '/package.json'));
}

// @font-face rules with every font file inlined (the PDF page is loaded from a data: URL).
function fontFaceCss() {
    return FONTS.map(function (f) {
        var dir = pkgDir(f.pkg);
        return f.files.map(function (name) {
            var css = fs.readFileSync(path.join(dir, name + '.css'), 'utf8');
            return css
                // Keep the woff2 source only.
                .replace(/,\s*url\([^)]*\.woff\) format\('woff'\)/g, '')
                .replace(/url\(\.\/files\/([^)]+\.woff2)\)/g, function (m, file) {
                    var b64 = fs.readFileSync(path.join(dir, 'files', file)).toString('base64');
                    return 'url(data:font/woff2;base64,' + b64 + ')';
                })
                .replace(/font-display: swap;/g, 'font-display: block;');
        }).join('\n');
    }).join('\n');
}

// TrueType buffers (latin subset) for the SVG rasterizer, which does not read woff2.
var ttfCache = null;
async function ttfFonts() {
    if (ttfCache) return ttfCache;
    var files = [
        ['figtree', 'figtree-latin-400-normal.woff2'],
        ['figtree', 'figtree-latin-600-normal.woff2'],
        ['source-serif-4', 'source-serif-4-latin-600-normal.woff2']
    ];
    ttfCache = await Promise.all(files.map(async function (f) {
        var woff2 = fs.readFileSync(path.join(pkgDir(f[0]), 'files', f[1]));
        return Buffer.from(await wawoff2.decompress(woff2));
    }));
    return ttfCache;
}

var COLORS = {
    ink: '#15181e', ink2: '#3a3f4a', muted: '#646a76', rule: '#dfe1dc',
    accent: '#0d6a60', training: '#9fc7c0', community: '#8a7a52', paper: '#ffffff'
};

function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Bar look per entry type, mirroring style.css (filled vs outlined, color).
function barStyle(type) {
    switch (type) {
        case 'self-employed': return { fill: COLORS.paper, stroke: COLORS.ink };
        case 'mission': return { fill: COLORS.accent };
        case 'product':
        case 'selfware': return { fill: COLORS.paper, stroke: COLORS.accent };
        case 'training': return { fill: COLORS.training };
        case 'volunteer': return { fill: COLORS.community };
        default: return { fill: COLORS.ink };
    }
}

function rect(x, y, w, h, st) {
    var sw = st.stroke ? 1.2 : 0;
    return '<rect x="' + (x + sw / 2).toFixed(1) + '" y="' + (y + sw / 2).toFixed(1) + '" width="' +
        Math.max(1, w - sw).toFixed(1) + '" height="' + (h - sw).toFixed(1) + '" rx="1.6" fill="' + st.fill + '"' +
        (st.stroke ? ' stroke="' + st.stroke + '" stroke-width="' + sw + '"' : '') + '/>';
}

// Timeline drawn as SVG (CSS px), then rasterized to PNG: on paper it reads like the web
// Gantt, but its labels no longer leak into the PDF text layer as an undated list of names.
function timelineSvg(timeline, width) {
    var labelW = 172, durW = 40, trackX = labelW + durW, trackW = width - trackX - 4;
    var rowH = 10.5, groupGap = 4, groupLabelH = 11, top = 14;
    var out = [];
    var y = top;
    timeline.groups.forEach(function (g, gi) {
        if (gi) y += groupGap;
        out.push('<text x="0" y="' + (y + 8.5) + '" class="g">' + esc(g.label.toUpperCase()) + '</text>');
        y += groupLabelH;
        g.rows.forEach(function (r) {
            out.push('<text x="0" y="' + (y + 8.6) + '" class="l">' + esc(r.label) + '</text>');
            out.push('<text x="' + (trackX - 8) + '" y="' + (y + 8.6) + '" class="d">' + esc(r.duration) + '</text>');
            var x = trackX + r.left / 100 * trackW;
            var w = r.width / 100 * trackW;
            out.push(rect(x, y + 3.2, w, 5.2, barStyle(r.type)));
            y += rowH;
        });
    });
    var bottom = y + 2;
    var ticks = timeline.ticks.map(function (t) {
        var x = (trackX + t.left / 100 * trackW).toFixed(1);
        return '<line x1="' + x + '" y1="' + (top - 4) + '" x2="' + x + '" y2="' + bottom + '" stroke="' + COLORS.rule + '" stroke-width="0.8"/>' +
            '<text x="' + x + '" y="8" class="t">' + t.year + '</text>';
    }).join('');
    // Legend, one row under the bars.
    var lx = trackX, ly = bottom + 9, legend = [];
    timeline.legend.forEach(function (it) {
        legend.push(rect(lx, ly - 5.5, 16, 5.2, barStyle(it.type)));
        legend.push('<text x="' + (lx + 21) + '" y="' + ly + '" class="lg">' + esc(it.label) + '</text>');
        lx += 21 + it.label.length * 4.6 + 16;
    });
    var height = Math.ceil(ly + 4);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' +
        '<style>text{font-family:Figtree}.g{font-size:6.6px;font-weight:600;letter-spacing:.5px;fill:' + COLORS.muted + '}' +
        '.l{font-size:8px;fill:' + COLORS.ink2 + '}.d{font-size:7px;fill:' + COLORS.muted + ';text-anchor:end}' +
        '.t{font-size:7px;fill:' + COLORS.muted + ';text-anchor:middle}.lg{font-size:7px;fill:' + COLORS.muted + '}</style>' +
        '<rect width="100%" height="100%" fill="' + COLORS.paper + '"/>' +
        ticks + out.join('') + legend.join('') + '</svg>';
    return { svg: svg, width: width, height: height };
}

async function timelinePng(timeline, width) {
    var t = timelineSvg(timeline, width);
    var png = new Resvg(t.svg, {
        fitTo: { mode: 'zoom', value: 4 },
        font: { fontBuffers: await ttfFonts(), loadSystemFonts: false, defaultFontFamily: 'Figtree' }
    }).render().asPng();
    return { src: 'data:image/png;base64,' + Buffer.from(png).toString('base64'), width: t.width, height: t.height };
}

module.exports = { fontFaceCss: fontFaceCss, timelinePng: timelinePng };
