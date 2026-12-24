# RoleRadar

[![CI](https://github.com/OxDurgeshxO/RoleRadar/actions/workflows/ci.yml/badge.svg)](https://github.com/OxDurgeshxO/RoleRadar/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**Live demo:** [roleradar.durgeshdsinha.workers.dev](https://roleradar.durgeshdsinha.workers.dev) (Cloudflare Workers via OpenNext, results stored in Cloudflare KV)

RoleRadar reads a resume and shows how well it fits 16 tech roles. It extracts skills, scores the overlap with each role (or with a job description you paste), runs an 8-point ATS readiness check and builds a week-by-week plan for the missing skills. The scoring is rule-based, with no LLM calls: the same resume always gets the same score, and every point traces back to a rule you can read in the code.

## Run it

Needs Node.js 22 (the version CI uses).

```bash
git clone https://github.com/OxDurgeshxO/RoleRadar.git
cd RoleRadar
npm ci
npm run dev        # http://localhost:3000
```

No database is required. Without `DATABASE_URL`, analyses are kept in memory and are lost when the server restarts. To persist them (with no expiry), copy `.env.example` to `.env.local` and set `DATABASE_URL` to a PostgreSQL connection string. Then create the tables once, and again after a change to `src/db/schema.ts`:

```bash
npm run db:push
```

`/api/health` shows `"mode": "postgresql"` when the tables are there. Until then, analyses still go to memory and the server logs the error.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:smoke  # starts the built app and checks it end to end
```

## Architecture

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Drizzle ORM with optional PostgreSQL.

```mermaid
flowchart LR
    A["Resume<br/>text or file"] --> B["Clean text,<br/>extract skills"]
    B --> C["Score against<br/>16 roles or a pasted JD"]
    C --> D["Roadmap for<br/>missing skills"]
    A --> E["8-check ATS<br/>scorer"]
    D --> F["Report"]
    E --> F
```

- `src/lib/`: the engine (`extract.ts`, `match.ts`, `ats.ts`, `roadmap.ts`), plain TypeScript functions.
- `src/app/api/`: routes for file parsing, analysis, saved reports, the role catalog and a health check.
- `src/db/`: Drizzle schema and the role catalog, with a static fallback when the database is unreachable.

Role score: `(skills present + 0.5 × partially present) / skills required × 100`.

## Evaluation

The ATS scorer has a labelled regression set in [`tests/ats_eval.test.ts`](tests/ats_eval.test.ts). Each resume gets a band label (weak ≤ 50, ok 51–79, strong ≥ 80) and the test fails if the score lands outside it.

| Fixture | Expected band | Score |
|---|---|---|
| Complete, quantified, strong verbs | strong | 100 |
| Complete with projects section | strong | 100 |
| No numbers, plain verbs | ok | 75 |
| No skills section, few keywords | ok | 75 |
| No contact details | strong | 90 |
| Too short | weak | 25 |
| Blurb only | weak | 0 |
| Nearly empty | weak | 0 |
| Keyword stuffing, no experience | weak | 45 |
| Experience only, no education | strong | 90 |

**Result: 10 of 10 fixtures in the expected band.** An ordering check also passes: a complete resume (100) outranks the same resume without numbers (75).

`npm test` runs this set, tests for the vector-similarity, prerequisite-ordering and history-ownership, upload, rate-limit, date and logging code, and an end-to-end ATS script (strong sample 100/100, weak sample 15/100).

### What these numbers do not show

- The fixtures are small, synthetic and hand-written. They catch regressions; they are **not** an accuracy benchmark against real resumes or a commercial ATS.
- One label ("keyword stuffing") was changed from ok to weak after seeing the scorer's output.
- The role-matching score has no labelled evaluation yet.

## API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/parse-resume` | POST | Extract text from an uploaded file (max 5 MB; first 20 pages of a PDF; Word files up to 10 MB unpacked; 10 uploads a minute) |
| `/api/analyze` | POST | Score `resume_text`, optionally against `job_description` (10 a minute, 20 a day per visitor) |
| `/api/roles` | GET | Role catalog |
| `/api/analyses` | GET | This browser's recent analyses |
| `/api/analyses/:id` | DELETE | Delete one of your own analyses |
| `/api/analyses/:id/roadmap` | POST | Rebuild the roadmap for another role |
| `/api/health` | GET | Status and storage mode |

On the live demo, each report and its full resume text are stored in Cloudflare KV for 30 days, then deleted. You can delete them sooner from the History page. A self-hosted PostgreSQL database keeps them until you delete them, so change the notices in `analyzer.tsx` and `history-view.tsx` if you use one.

The daily limit on `/api/analyze` applies on Cloudflare only. It keeps one count per IP address in KV, under a hash of the address, for one day. KV counts are approximate, so a visitor can go slightly over. Set the `DAILY_ANALYSIS_LIMIT` variable to change it, or to `0` to turn it off.

There are no accounts. A signed httpOnly cookie remembers which analyses your browser created, and history and delete are limited to those. A report link works for anyone you share it with, so treat it as private.

## License

[MIT](LICENSE)
