#!/usr/bin/env node
// Writes the PDF document info (title, author, subject, keywords) that the Chrome used by
// resume-cli leaves empty. ATS and file browsers show these fields.
// Usage: node scripts/pdf-metadata.js resume.pdf [more.pdf...]
var fs = require('fs');
var path = require('path');
var { PDFDocument } = require('pdf-lib');

var resume = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'resume.json'), 'utf8'));
var basics = resume.basics || {};
var headline = (basics.label || '').split('·')[0].trim();
var keywords = [].concat(
    [headline],
    ...(resume.skills || []).map(function (s) { return s.keywords || []; })
);

async function stamp(file) {
    var pdf = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });
    pdf.setTitle(basics.name + ' - ' + headline + ' - Resume', { showInWindowTitleBar: true });
    pdf.setAuthor(basics.name);
    pdf.setSubject(basics.label);
    // pdf-lib joins the list with spaces: pass one comma-separated string to keep multi-word skills apart.
    pdf.setKeywords([keywords.join(', ')]);
    pdf.setLanguage('en');
    fs.writeFileSync(file, await pdf.save({ useObjectStreams: false }));
    console.log('PDF metadata written to ' + file);
}

(async function () {
    for (var file of process.argv.slice(2)) await stamp(file);
})().catch(function (e) { console.error(e); process.exit(1); });
