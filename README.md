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
| AI summaries and topic suggestions, audio and transcription, PWA/offline | Later milestones |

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
5. Install and run:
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

### Notes on the PRD
- A note belongs to zero or one series, so the relation lives on `notes.series_id` / `series_position` rather than a `NoteSeries` table.
- Scripture corrections are stored as `note_scriptures.source_type` (`auto`, `manual` or `removed`). Rescans only touch `auto` rows.
- "Meaningful update" for the timeline means a change of 10 or more characters on a day after the note was created, counted at most once per note per day.
