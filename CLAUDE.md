# CLAUDE.md: Khadijat Othman, Product Manager Portfolio

This file gives you the context for every task in this repository. Read it fully before making changes. If a request conflicts with this file, ask before proceeding.

---

## 1. Who this is for

**Owner:** Khadijat Othman, Product Manager based in the UK.
**Experience:** 5+ years in product management across B2B SaaS, fintech, digital platforms, public-sector technology and AI-enabled products.
**Education:** MSc Innovation and Information Technology, University of Salford (graduating January 2027).

**Goal of this repo:** a public portfolio website that helps Khadijat get interviews for Product Manager roles with AI experience at UK mid-size tech companies.

**Audience:** recruiters and hiring managers. Assume they spend 1 to 3 minutes per project. They want to see:
1. Product thinking: the problem, users, decisions, trade-offs and metrics.
2. Proof she can work with technical teams: data, APIs, AI behaviour, guardrails.
3. Working, polished, clickable products, not static screenshots.

**Key facts to keep consistent everywhere:**
- MSc title: "MSc Innovation and Information Technology", University of Salford, expected January 2027.
- Cape Mano AI financial modelling tool: cut manual modelling time by ~70%.
- Onita (Grant Thornton): a white-label project management platform customised for each client company's workflows and branding, used by 25 users.

**Full CV:** see `private/cv.md` (not committed, see section 9). Use it as the source of truth for experience, roles, dates and numbers.

---

## 2. Repository structure

```
/
├── index.html              # Portfolio home page
├── assets/
│   ├── css/base.css        # Shared design tokens and components
│   ├── js/                 # Shared helpers (theme, routing, utilities)
│   └── img/                # Optimised images and favicons
├── support-studio/         # Project 1
│   └── index.html
├── fintech-analytics/      # Project 2: Signal, lending API product analytics (own colour scheme)
├── velbourne/              # Project 3
├── sme-readiness/          # Project 4: Kinhold, cyber, fraud and AI readiness (own colour scheme)
├── food-security/          # Project 5: Granary, national food security intelligence (own colour scheme)
├── tenor/                  # Project 6: Tenor, project finance modeller (own colour scheme)
├── private/                # Git-ignored. CV and personal notes. Never publish.
├── CLAUDE.md
└── README.md
```

Each project lives in its own folder with its own `index.html` so it has a clean URL, for example `/support-studio/`.

---

## 3. Technical rules

- **Static site only.** HTML, CSS and vanilla JavaScript. No backend, no database, no build step, no framework unless Khadijat asks for one. It must deploy to GitHub Pages as-is.
- **No API keys, no live AI calls.** All AI behaviour is simulated in the browser with realistic sample data and deterministic logic (keyword or scoring-based retrieval, scripted responses, pre-generated outputs). Make it feel real and behave consistently.
- **Sample data only.** Store it in clear JS objects or small JSON files inside each project folder.
- **External resources:** Google Fonts and pinned CDN libraries (for example Chart.js) are fine. Pin exact versions.
- **Hash routing** (`#overview`, `#chat`) for views inside a project, so links to a specific screen can be shared.
- **Quality floor for every page:**
  - Responsive from 360px mobile to wide desktop. No sideways page scrolling.
  - Light and dark mode via CSS variables and `prefers-color-scheme`.
  - Keyboard accessible with visible focus states. Semantic HTML. Alt text and aria labels where needed.
  - Respect `prefers-reduced-motion`.
  - WCAG AA colour contrast.
  - No console errors.
  - Fast: no heavy images, lazy-load anything large.
- **Test before finishing.** Open each changed page, click through every interactive element, check mobile width and dark mode.

---

## 4. Design system

The portfolio and all projects should feel like one brand, while each project keeps its own fictional product identity inside its app view.

**Portfolio brand tokens** (established in Support Studio, reuse them):

| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | #F4F4F6 | #121016 | Page background |
| panel | #FFFFFF | #1B1821 | Cards |
| ink | #17151C | #EEEBF3 | Main text |
| muted | #6A6775 | #A6A1B2 | Secondary text |
| line | #E4E2EA | #2E2937 | Borders |
| plum | #241B35 | #17121F | Sidebars, primary dark surfaces |
| violet | #5B45D6 | #A698FF | Primary actions, highlights |
| gold | #F5B544 | #F5B544 | Accent, attention, progress |
| red / green | #C2392C / #1E7A4F | #F08A7E / #6FD3A0 | Status only |

**Type:**
- Instrument Serif for large editorial headlines on case study pages.
- Geist for all UI and body text, with tabular numbers for data.

**Avoid these, because they make work look generic:**
- ALL CAPS labels or tracked-out eyebrow text above headings.
- Gradient blobs and decorative gradients.
- Identical rounded cards with the same soft shadow everywhere.
- Emoji as icons. Use simple inline SVG icons.
- Arrows appended to button text.
- Generic stock copy ("Unlock the power of...", "Seamless", "Revolutionary").
- Every section fading and sliding in. Use one meaningful animation per page at most.

**Do:**
- Make each product view look like a real SaaS tool: sidebar, top bar, realistic data, statuses, empty states, edit and approve actions.
- Spend boldness in one place per page and keep the rest disciplined.

---

## 5. Writing rules (all visible text)

- **Never use em dashes.** Use commas, full stops, or "and"/"so".
- UK English spelling.
- Plain, humanised English. Short sentences. Sentence case for headings and buttons.
- Buttons say exactly what they do ("Approve and send", not "Submit").
- No invented achievements, employers, clients or numbers. Results must come from the CV. If a number isn't in the CV, don't use it, or label it clearly as sample data.
- Every project shows a small note: "Prototype with a fictional brand and sample data."

---

## 6. Confidentiality

- Never use real client data, real employer systems, internal documents or real people's names from past jobs.
- Use fictional brands for products based on employer work (for example, Fernhill Hat Co. in Support Studio).
- Case studies may say "based on work for a UK headwear retailer" or similar, without naming confidential details.
- Velbourne is Khadijat's own product, so its real name can be used.

---

## 7. Page structure for every project

Each project folder has two parts. The product opens first. The case study is always the **last tab** in the app's navigation (`#case-study`), never the landing page.

**A. Interactive product (default view, hash routes):** a realistic app with sidebar navigation, sample data, and working interactions. Its first screen must make sense to a recruiter in seconds, for example by offering a ready-made example to load.

**B. Case study (last tab, `#case-study`):**
1. Headline that states the product idea in one line, plus a short lede.
2. A visual of the product's most characteristic moment (a live mini demo or animated walkthrough, not a stock hero).
3. Role, context, "prototype with sample data" note.
4. The problem (2 to 3 short points).
5. What I built (modules, each linking into the live app view).
6. Key decisions and trade-offs (the most important section: show judgement).
7. Results from the original work, using CV figures only.
8. What I'd do next.
9. Link back to the portfolio home.

---

## 8. Projects

### 8.0 Portfolio home (`/index.html`)
- Intro: name, "Product Manager, AI-enabled products, B2B SaaS, fintech", 2 to 3 sentence positioning.
- Project cards (title, one-line problem, tags, link). The cards are the main content.
- Short experience timeline from the CV.
- Skills summary, education, certifications.
- Contact: email, LinkedIn, GitHub, downloadable CV (PDF in `assets/`, only when Khadijat provides one for publishing).

### 8.1 Support Studio (`/support-studio/`): built, refine only
AI customer support desk for a fictional retailer. Live chat with retrieval trace and confidence threshold, email drafts with human approval and fraud flagging, knowledge base with gap detection, quality test runner, competitor research agent.
**Based on:** Masumi Headwear internship (AI chatbot, email drafting, Claude research agents, fraud review).

### 8.2 Signal (`/fintech-analytics/`): built, refine only
Product analytics workspace for Ferrow, a fictional lending API company (renamed from Lendwell, which sounded too close to LendsQR). Full brief: `private/briefs/fintech-analytics.md` (not committed).
- **Own look:** Signal uses its own brand, not the portfolio's violet and gold, including on its case study tab. Petrol teal (#0D5C63, dark #5FC4C9) on a cool #F6F7F9 canvas, frosted glass cards with a white top-edge highlight and soft shadows instead of border lines, bento layout, Inter for UI with tabular numbers, JetBrains Mono for SQL, Source Serif 4 for insight headlines. A faint petrol, slate and mint wash sits behind the page so the glass reads as glass: the one deliberate exception to the no-gradients rule. Status labels are coloured text with a meaningful symbol, never a tinted pill with a dot. No accent stripes.
- **Structure:** opens on `#overview`; the case study is the last tab (`#case-study`). Views: Overview, Activation, Accounts to act on, Customer 360 (`#customer/:id`), Usage and spend, Integration health, Data checks, Insights and PRD, SQL workspace, How it was built. Collapsible sidebar (remembered), Back button in the top bar, filters in the URL hash.
- **Data and SQL:** `fintech-analytics/data/generate.js` builds `signal.sqlite.gz` from a fixed seed (180 lenders, Nov 2024 to Oct 2026). sql.js 1.15.2 runs it in a Web Worker. Every chart is a query in `js/queries.js`; shared metric definitions are SQL views in `data/schema.sql`. Planted stories are listed in `data/STORIES.md` and checked by `data/stories.sql`.
- **Tests:** `fintech-analytics/tests/queries.test.html` (every query, metric consistency, planted stories) and `tests/run-queries-node.js` (quick check with the sqlite3 CLI after `node data/generate.js --keep`).
- **Results (CV only, qualitative):** SQL analysis of signed-up but inactive customers and usage and spend trends informed targeted activation and engagement with each account; NIBSS and credit-scoring API integration requirements; earlier, resolving data discrepancies that affected payments for 30,000+ beneficiaries. Never name LendsQR or 4Core in Signal.
**Based on:** LendsQR (NIBSS and credit-scoring APIs, SQL analysis), 4Core (data integrity).

### 8.3 Velbourne (`/velbourne/`)
Khadijat's own AI-enabled event planning platform, pre-launch.
- Paste a messy event brief, see it turned into structured requirements, a checklist and a vendor shortlist (simulated), with a planner review step before anything reaches the client.
- Organiser workspace: events, vendor management, client status.
- Discovery section: insights from 37 organiser and vendor sessions, personas, MVP scope and roadmap, early-access waitlist (~30 sign-ups).

### 8.4 Kinhold (`/sme-readiness/`): built, refine only
Cyber, fraud and AI readiness for UK small businesses. Replaces the earlier "SME fraud detection and awareness toolkit" idea (working name Holdfast). Full brief: `private/briefs/sme-readiness.md` (not committed).
- **Own look:** Kinhold uses its own brand, not the portfolio's violet and gold, including on its case study tab. Warm canvas (#F7F3EE) with clay (#A6492A, dark #EC9873) for actions and sage (#3F6B55) for progress, obvious frosted glass with soft shadows and no border lines, a faint clay, sage and sand wash behind the page. Inter for UI, Source Serif 4 for large headlines. Soft filled duotone SVG illustrations (no line art). Status is coloured text with a meaningful symbol, never a tinted pill with a dot. No accent stripes, no purple.
- **Structure:** opens on `#home`. Views: Readiness check (`#check/start`, `#check/q/N`), Results, Action plan, Message checker (`#checker?ex=m1..m8`), Toolkit (`#toolkit?t=`), Staff training (`#training/<module>`), Adviser view (`#adviser/<client>`), How it works (`#method`), Case study (`#case-study`, last). Collapsible sidebar (remembered), Back button, everything saved in localStorage on the device only.
- **Content:** all in `sme-readiness/data/*.json`: 43 questions in 14 areas, 43 recommendations, 26 sources (each opened and checked, with a checked date), 7 warning signs and 8 example messages, 4 training modules, 4 toolkit templates, DSIT Cyber Security Breaches Survey 2025/2026 benchmarks. `data/build-samples.js` builds the four fictional sample clients. Never add a source, figure or quote without opening it. Use Report Fraud (it replaced Action Fraud).
- **Engines and tests:** `js/engine/scoring.js`, `recommend.js`, `checker.js` (no AI model, transparent rules shown on `#method`). Tests: `tests/run-node.js` and `tests/scoring.test.html` (83 shared tests), `tests/validate-content.js` (`--links` checks every source URL). Word files are built in the browser with docx 9.15.0.
- **Rules:** never say a business is "compliant" or "certified"; the message checker never says "safe". No Masumi name, staff, systems or incident details anywhere; the case study says "based on a fraud review I carried out for a UK retailer".
- **Results (CV only):** reviewed payment and access controls after a fraud incident, recommended tiered access, 2FA and GDPR-aligned data handling, and developed a fraud detection and awareness framework reusable by other UK SMEs. Kinhold itself has not been piloted, so no usage numbers.
**Based on:** Masumi Headwear fraud review and MSc dissertation (cybersecurity, payment fraud and AI-enabled controls in UK SMEs).

### 8.5 Granary (`/food-security/`): built, refine only
National food security intelligence for Nigeria: one picture of need, supply, prices and programmes, turned into decisions (what to plant, whether to export, where to send help, what goes in the weekly briefing). Fictional brand, "inspired by" her public-sector work. Full brief: `private/briefs/food-security.md` (not committed).
- **Never the real dashboard:** Granary must never look like or claim to be the government's dashboard. No government logos, seals, officials' names or internal documents. Every screen shows "Prototype with a fictional brand and sample data."
- **Own look:** Granary uses its own brand, not the portfolio's violet and gold, including on its case study tab. Warm stone canvas (#F3F2EE, dark #101315), graphite primary buttons, harvest gold (#8A5D0A text, #C8962E bars, dark #E2B55A) for links, focus and highlights. Frosted glass with soft shadows and no border lines. Editorial and light: Newsreader at regular weight for headlines and the one headline figure per page, Inter at regular and medium (13px body, 15px root) for everything else with tabular numbers, and nothing heavier than medium. Generous panel padding, slim 6px bars and meters. Duotone sidebar icons. Status is coloured text with a symbol, never a tinted pill with a dot. No accent stripes, no purple. Briefings render as paper. The map is the hero: sequential ramps for amounts, diverging for change, Cadre Harmonisé phase colours softened but in their official order and hue (`GranaryMap.PAL.phase`, the one source for every phase colour), fine state outlines, small light labels, a slim legend and a solid white tooltip, and a fine hatch for no data.
- **Structure:** opens on `#overview`. Views: National overview, Trends over time (`#trends`, Cadre Harmonisé 2015 to 2026 on the same states, split into coverage, population and real change, with prices and rule-based "where to look next"), State profiles (`#state/XX`), Commodities, Risk and early warning (`#alerts`), Planting advisory, Trade and export watch, Prices and markets, Scenarios, Interventions, Reporting and data health (`#data`), Briefings, Method and sources (`#method`, `#sources`), Design system, Case study (`#case-study`, last). A "View as" role switcher (Presidency, agriculture ministry, state government, other ministries and agencies, analysts) changes the decisions shown, never the data; roles are lenses, not permissions. Collapsible sidebar, Back button. Each page opens with a one-sentence answer, one primary action top right, then one shared filter bar (`js/filters.js`): area (`area=z-ne` for a zone or `area=BO` for a state, remembered on the device), Cadre Harmonisé period on the overview (`ch=sep-dec-2025`), month range on prices (`months=6|12`), week range on data health (`weeks=4|8`), plus page filters (risk level, alert type, severity, status, programme type, staple, rating). Filters only use data that really varies; national-only figures say so in the bar's note. Avoid a `?state=` query on other views, because it saves the state preference.
- **Data:** `food-security/data/`: 42 indicators with owners in `indicators.json`, 8 public sources in `sources.json` (each opened, dated and with a checked date), a real snapshot (Cadre Harmonisé via HDX, with every Nigeria analysis since 2015 in `trajectory.json` built by `data/build/build-trajectory.py`, WFP prices, UNFPA/OCHA population, FAOSTAT balances, geoBoundaries/GRID3 shapes) in `data/snapshot/`, seeded sample data from `data/build/build-sample.js` in `data/sample/`, and simulated feed rules in `sim-rules.json`. Every figure is labelled sourced, derived, sample or simulated. The 9 states the Cadre Harmonisé did not cover show as not covered, never guessed. WFP prices cover Borno and Yobe, and Adamawa only from September 2024 to November 2025. Never add a figure without opening its source.
- **Engines and tests:** `js/engine/` (core, balance, risk, trade, planting, scenario, sim, alerts, quality, trend), no AI model, every rule shown on `#method`. Tests: `tests/run-node.js` and `tests/engine.test.html` (51 shared tests in `engine.tests.js`), `tests/check-data.js` (data checks, writes `data/COVERAGE.md`). Word briefings and planting advisories are built in the browser with docx 9.15.0.
- **Results (CV only):** co-led design of the National Food Security Tracking Dashboard used by 100+ users across 22 states; aligned reporting requirements across 7+ government institutions (KPIs, indicators, data relationships); documented data governance and supported user acceptance testing. Granary itself has not been used by government, so no usage numbers.
**Based on:** Office of the Vice President, Nigeria (Technical Project Manager, Digital Transformation, October 2024 to May 2025).

### 8.6 Tenor (`/tenor/`): built, refine only
AI-assisted project finance modeller. Replaces the earlier "investment readiness model generator" idea. Turns a project's story and numbers into a linked Excel model, a Word report, a PowerPoint deck and CSV data, for any sector and funding route. Full brief: `private/briefs/tenor.md` (not committed).
- **Own look:** Tenor uses its own brand, not the portfolio's violet and gold, including on its case study tab. Light by default on pure white (#FFFFFF) with a dark option, frosted glass panels, soft corners, a left sidebar with duotone icons, and Geist throughout (Outfit only for the wordmark). Colour follows the Tenor logo (`tenor/img/tenor-mark.svg`): neutral navy text (#0B1220) with the logo blue (#3550FC) used sparingly for primary actions, the active item, focus and key chart lines. No coloured washes or gradients behind the page: the background stays plain white (or plain dark).
- **Structure:** opens on a landing page (`#home`) that explains the tool, with the hero image `tenor/img/hero.webp`. Inner pages (results, intake, library cases) have a back link at the top. The sidebar has Home, Your projects, Case library, How it works and Case study (last).
- **Data:** `tenor/data/cases.json` holds 17 real projects from public sources. Every value is labelled sourced, derived or assumed. Never add a figure without opening its source.
- **Tests:** `tenor/tests/run-node.js` (engine), `tenor/tests/engine.test.html` (browser), and `tenor/tests/lo-recalc.sh` with `excel-compare.js` and `excel-input-change.js` to check every Excel cell against the engine in LibreOffice.
- **Results from the original tool (CV):** manual modelling time cut by ~70%; investment-ready proposals across 6 projects and 4 sectors, valued at over $70M.
**Based on:** Cape Mano Group AI-assisted financial modelling tool. No Cape Mano client data is used.

---

## 9. Git and privacy

- `.gitignore` must include `private/`, `.DS_Store` and editor folders.
- Never commit the CV source, personal notes, phone number or home address.
- Commit messages: short, present tense, specific ("Add inactive customer filters to fintech dashboard").
- Commit after each working milestone so changes can be rolled back.

## 10. Deployment

- GitHub Pages from the `main` branch, root folder.
- The repo is named `<github-username>.github.io` so the site lives at `https://<github-username>.github.io/`.
- After deploying, check every project link works with a trailing slash.

## 11. How to work with Khadijat

- Ask one clarifying question if a request is genuinely ambiguous, otherwise make a sensible choice and state it.
- Before building a new project, share a short plan (screens, sample data, key interactions, the one memorable element) and wait for approval.
- After building, give a short summary of what changed and anything she should check, for example numbers that need confirming.
- Be honest about weaknesses in the work. She prefers direct feedback to flattery.
