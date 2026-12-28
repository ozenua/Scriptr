# Scriptr: Bible Study & Sermon Journal

A personal journal for sermon notes and Bible study. Scripture references are detected as you type, collected into a library, and connected to series, topics and a study timeline.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Auth, Postgres with row-level security) · Tiptap editor · [Free Use Bible API](https://bible.helloao.org) (no key needed).

## What's in milestone 1

| Area | Status |
|---|---|
| Auth: sign up with email verification, log in, password reset, log out, account deletion | ✅ |
| Dashboard: recent notes, series, recent scriptures, compact timeline, suggested topics | ✅ |
| Sermon notes and Bible study notes, with the metadata from PRD §7.2–7.3 | ✅ |
| Rich-text editor: bold, italic, underline, headings, lists, checklists, quotes, highlight, links, undo/redo, shortcuts | ✅ |
| Autosave with visible status, a local draft until the server confirms, retry when back online, conflict detection (keep mine / use theirs / keep both) | ✅ |
| Scripture detection: live in the editor, plus a full scan on every save; corrections that survive rescans | ✅ |
| Passage popover: translation switcher, copy, link to every note that references the passage | ✅ |
| Display modes: reference only, short preview, full passage | ✅ |
| Series: create, edit, delete (sermons kept), add, remove, reorder | ✅ |
| Topics: create, rename, merge, delete (notes kept), assign to notes | ✅ |
| Scripture library and per-passage pages | ✅ |
| Activity timeline: by year, filters, tap a day to see its notes | ✅ |
| Search: full-text search, filters, passage-aware ("Romans 8") | ✅ |
| Settings: theme, Bible defaults, editor, timezone, AI opt-ins, data export | ✅ |
| Trash with 30-day retention | ✅ (purge needs pg_cron, see below) |
| AI: note summaries, topic suggestions, series and topic summaries (milestone 2) | ✅ |
| Audio and transcription, shareable designs, PWA/offline | Later milestones |

## Setup

1. **Create a Supabase project** at <https://supabase.com>.
2. **Run the migrations.** Either paste each file in `supabase/migrations/` into the SQL editor, in order, or use the CLI:
   ```bash
   npx supabase link --project-ref YOUR_REF
   npx supabase db push
   ```
3. **Configure auth** (Dashboard → Authentication → URL Configuration):
   - Site URL: `http://localhost:3000` (your production URL later)
   - Redirect URLs: add `http://localhost:3000/auth/confirm`
   - Leave "Confirm email" turned on.
4. **Environment:** copy `.env.example` to `.env.local` and add your Supabase URL and publishable key. Bible text needs no key.
5. **AI insights (optional):**
   - Free note summaries: add `GEMINI_API_KEY` and/or `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` to `.env.local`.
   - Topic suggestions and series/topic summaries use Claude: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. On a hosted server, put an API key in the host's secret settings.
   - Without these, everything else works and the AI panels say AI isn't set up.
6. Install and run:
   ```bash
   npm install
   npm run dev
   ```

### Optional: trash purge
Notes in the trash are hard-deleted after 30 days by `public.purge_trash()`. Enable the `pg_cron` extension, then run:
```sql
select cron.schedule('purge-trash', '0 3 * * *', 'select public.purge_trash()');
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm run build` | Production build |
| `npm test` | Unit tests (scripture parser) |
| `npm run lint` | ESLint |

## How it's put together

- `src/lib/scripture/`: the reference parser. It covers all 66 books, full names, abbreviations, numbered books in the forms "1"/"I"/"First"/"1st", single verses, ranges, cross-chapter ranges, chapter ranges and lists ("Romans 8:1–4, 28; 9:1"). It also rejects invalid books, chapters out of range and prose numbers. Canonical keys use USFM book codes, e.g. `ROM.8.1-ROM.8.4`, which are also the book ids the Bible API uses.
- `src/components/editor/`: the Tiptap editor. Scripture highlighting is done with ProseMirror *decorations*, so the user's text is never rewritten. `use-autosave.ts` keeps a draft in `localStorage` until the server confirms each save.
- `src/app/api/notes/[id]`: the autosave endpoint. It uses optimistic concurrency on `notes.revision` (a stale save gets a 409, never a silent overwrite) and runs the full scripture scan on each save.
- `src/lib/bible.ts`: the Bible client for the Free Use Bible API. It fetches whole chapters (cached for 30 days) and slices out the requested verses. `src/lib/bible-format.ts` turns the API's chapter JSON into plain text, without footnote markers but keeping poetry line breaks.
- `supabase/migrations/`: the schema. Every table has RLS restricting rows to `auth.uid()`. Join tables also check that both ends belong to the caller. Timeline activity is written by triggers, at most once per note, type and day.

### Bible translations
Text comes from the [Free Use Bible API](https://bible.helloao.org). Scriptr offers only English translations whose licence allows commercial use and that include at least the full New Testament. That includes BSB (the default), KJV, ASV, WEB, YLT and Darby. **NIV, ESV, NKJV and NLT aren't available**, because they're copyrighted. To change the default, set `BIBLE_DEFAULT_ID` to a translation id from `https://bible.helloao.org/api/available_translations.json`. The API's data can also be downloaded and self-hosted (`BIBLE_API_BASE_URL`); see its [downloads guide](https://bible.helloao.org/docs/guide/downloads/).

### AI insights (milestone 2)
- **What:** note summaries (3–5 bullet points, from free providers; see below), topic suggestions you accept or dismiss, a series overview and a topic summary. The dashboard lists suggestions waiting on recent notes.
- **Free note summaries:** `src/lib/ai/summarizer.ts` (cleaning, SHA-256 cache, fallback) and `free-providers.ts` call two free, OpenAI-compatible endpoints through the `openai` package, in order: Google Gemini `gemini-3.5-flash-lite` (set `GEMINI_MODEL` to change it; `gemini-2.5-flash-lite` is closed to new keys) (any length up to 2,000,000 characters) and Cloudflare Workers AI `@cf/meta/llama-3.1-8b-instruct-fast` (up to 12,000). On a 429, timeout or error the next one is tried. Output is capped at 500 tokens, temperature 0.3. Repeat text is served from an in-memory cache, so it uses no quota. `POST /api/summarize` with `{ "text": "..." }` returns `{ summary, bullets, provider, cached }` for signed-in users. Set `GEMINI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`; empty ones are skipped. **Privacy:** Google's free Gemini tier may use submitted text to improve its products, so leave `GEMINI_API_KEY` empty (Cloudflare then handles notes up to 12,000 characters), or use a paid key, if notes must stay private.
- **Where it lives:** `src/lib/ai/`. `prompt.ts` builds the prompt from the notes and their linked passages. `claude.ts` calls Claude for topic suggestions and series/topic summaries (`claude-opus-5-6`, structured outputs, effort `medium`, server-side refusal fallback). `verify.ts` checks the output before it's stored. `jobs.ts` gathers inputs, applies limits and stores results.
- **Accuracy (PRD 13.6) is enforced in code, not just in the prompt:** Claude never sees or quotes Bible text, and it may only cite passages from the note's own scripture list; anything else is dropped. A statement is shown as a quotation only if it's word for word in the notes; otherwise it's labelled "paraphrased". Every series/topic point lists the notes it came from, and unknown sources are dropped.
- **Storage:** results go in `ai_insights` (one row per note/series/topic and kind), never in the notes. A hash of the input shows "your notes have changed" when a result is out of date.
- **Async:** `POST /api/ai/insights` returns immediately and runs the model call after the response (`after()`); the page polls for the result. Failed runs keep the previous result and can be retried.
- **Automatic runs** (Settings → AI assistance): topic suggestions are on by default and summaries are off. They run when a note is opened and after you pause writing (45 s), at most once per 10 minutes per note, and never retry a failure by themselves. Series and topic summaries only run when asked.
- **Limits:** `AI_DAILY_LIMIT` requests per user per 24 hours (default 40), logged in `ai_runs`.
- **Data use:** Claude Opus 5.6 requires your Anthropic organisation's 30-day data retention setting; set `AI_MODEL=claude-opus-5-5` if your organisation uses zero data retention.

### Notes on the PRD
- A note belongs to zero or one series, so the relation lives on `notes.series_id` / `series_position` rather than a `NoteSeries` table.
- Scripture corrections are stored as `note_scriptures.source_type` (`auto`, `manual` or `removed`). Rescans only touch `auto` rows.
- "Meaningful update" for the timeline means a change of 10 or more characters on a day after the note was created, counted at most once per note per day.
