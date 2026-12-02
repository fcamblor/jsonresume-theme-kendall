# Checks after each generation of resume.html / resume.pdf / resume-condensed.pdf

Run these after every `npm run gen-all` (or partial generation), and report the result.

## Build
- Use Node 22+ (`~/.nvm/versions/node/v22.*`): `marked` 17 is ESM-only and Node 20 fails with `ERR_REQUIRE_ESM`.
- `resume.json` parses as valid JSON before generating.

## Layout (look at every PDF page as an image, not just the page count)
- Full PDF: **6 pages max**. Condensed PDF: **2 pages**. If a change goes over, say so and propose what to cut; never accept the overflow silently.
- The timeline stays on page 1 of both PDFs.
- No entry is split across two pages (e.g. CHEP), no entry is left alone at the top of a page (e.g. SQLI), no half-empty page.
- No section overflows alone onto an extra page (e.g. Skills).
- Each entry shows a single skills/tags line: no hidden "Hard skills" block duplicated in the collapsed part.
- Every "– Present" entry has a start date and sits in the right chronological place.
- Markdown is rendered: no literal `**` in the HTML or PDF; expected bold is bold (e.g. "**worldwide**" in CHEP).
- Badges are right: Tornade shows "Selfware", never "SaaS".
- Full PDF talks/articles: full `https://` URL plus a small QR code under each one; every URL is present in the PDF. Ask the user to scan-test the QR codes if they can't be decoded locally.
- The HTML keeps everything the PDFs hide; check the hidden parts in the HTML when they changed.

## Confidentiality
- No street address or postcode anywhere (resume.json, HTML, PDF, evidence): grep for a street-like pattern (`rue`, `avenue`...) and any 5-digit postcode. Location is at most "Villenave d'Ornon (Bordeaux)".
- `evidence/` stays pseudonymized: no colleague names (Dev A, Dev B...), no client repository URLs or org names.
- `resume.html` and the PDFs are not tracked by git (they are gitignored); list them as artifacts only.

## Content consistency
- Figures match `evidence/` and what the user confirmed:
  - Ecomicro: ~850 commits/month (~6,800 over Feb-Sep 2026, all 4 repos, whole team), ~1.7 FTE, AI co-authored commits 0% to 85%+, PR throughput x3, 2 internal tools used daily by the team.
  - Voxxrin: 45 conferences, 3,500+ attendees over 3 days (Devoxx France), 55,000+ favorites (Devoxx BE 2023).
  - Tornade: started mid-Oct 2026, used daily since end of Oct 2026, not public; ADE Arena is a Tornade bullet, not a separate entry.
- Wording the user settled on:
  - "Client project" / "Projects & products", never "mission" (4SH mostly works fixed-price in its own offices).
  - "La Banque Postale" (with the article).
  - ViteMaDose cites President Emmanuel Macron.
  - Devoxx France: reviewer on the 1000+ proposals each year (Nov. to Jan.) + the 2 deliberation evenings; the benefit is staying close to tech trends.
  - "Fully agentic since Sep. 2025": no hand-written code since then, always paired with the ownership of architecture & quality (never the bare "no hand-written code", read as dogmatic).
  - BeCLM stayed a PoC (Nov. 2024 - Jan. 2025): never claim production or an accuracy figure. Source docs: `.context/attachments/` (POC-IA.md, OCR doc).
  - Tornade's key metric is the idea-to-use lead time (10 min to half a day), not commit counts.
  - No "vibe coding", none of the past English mistakes (Onwnership, conceptor, Participated to, 1-man-army, Software Editor...).
- Don't invent facts or numbers: ask when a figure or date is missing.

## Git
- Don't commit changes made by another session without asking.
- Anything personal must never reach the remote: fix it with a `fixup!` before pushing.
