# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Tech hiring managers** (Staff/CTO/Eng managers): scan the first screen in ~30 seconds, then dig into the missions that match their need.
- **Non-tech recruiters**: look for titles, dates, companies and keywords.
Both must be served: a fast scan layer, and a detail layer for tech readers.

## Product Purpose
Personal JSON Resume theme of Frédéric Camblor, rendered from `resume.json` into two artifacts: an interactive HTML resume (published at https://fcamblor.github.io/resume.html) and PDF exports. Success: a reader understands the profile and its impact at a glance, and every important fact survives in the PDF.

## Operating Context
- HTML read on desktop browsers. No mobile version required.
- PDF read on screen or printed; sent to recruiters as an attachment.
- Rendered by `resume-cli` (`npm run gen-html`, `npm run gen-pdf`, with `RESUME_TARGET=pdf`). Needs Node 22.

## Capabilities and Constraints
- Content comes from `resume.json` (JSON Resume schema plus `meta.extras.looking_for` / `offering`). Most data must be kept.
- **Hard constraint: PDF export must work and show all important information.** Interactive (collapsible) zones must print expanded.
- Two PDF variants: a full one (everything expanded, about 3 pages) and a condensed one (2 pages).
- `PDF_FILTERS` in `index.js` hide some entries in PDF output.

## Evidence on Hand
Everything in `resume.json`: work, projects with metrics, volunteer, publications/talks, certificates, skills, languages, interests. Gravatar photo URL. No testimonials or references: do not invent any.

## Product Principles
- Impact first: metrics and outcomes before descriptions.
- Scan layer then detail layer: nothing important hidden from the PDF.
- Print is a first-class target, not an afterthought.
