# Scriptr — Product Requirements for Design

**Audience:** Senior Product Designer
**Status:** Draft for design kickoff · 28 Dec 2026
**Product:** Scriptr, a Bible study and sermon journal (web, mobile-first PWA)

---

## 1. Purpose of this document

Scriptr works end to end. The core journal, AI insights, audio, progress and community features are built and running. This brief gives a senior designer what they need to own the experience:

- what the product is for
- who uses it
- what already exists
- where design can add the most
- the constraints to work within

It describes problems and outcomes, not pixel decisions.

## 2. Product vision

> Help people hear, keep and live the Word: capture sermons and personal study in one place, see how Scripture connects across their notes, and stay consistent alongside others.

Scriptr should feel like a quiet, beautiful notebook, not a productivity tool or a social network. Writing comes first. Everything else, including AI, progress and community, supports the habit of showing up.

## 3. Users

| Persona | Context | Core need | Pain today |
|---|---|---|---|
| **The church note-taker** | Sits in a Sunday service with a phone, or a paper notebook when the phone is away | Capture fast: the speaker, the scriptures and key points | Notes scattered across Notes apps, notebooks and WhatsApp. References never followed up |
| **The personal student** | Daily devotion at home, often early morning | Study a passage, write reflections, see their growth | Hard to stay consistent. No memory of what they studied before |
| **The group leader** | Runs a house fellowship, Bible study or church team | Keep a group engaged and accountable | No lightweight way to encourage consistency without it feeling like surveillance |
| **The returning reader** | Revisits old notes before teaching or in a hard season | Find what they wrote about a verse or topic | Search across years of notes is poor or non-existent |

**Primary context:** a mobile phone, one-handed, often in a dim church hall, with intermittent connectivity. Desktop is for longer study and review.

## 4. What exists today (current state)

Design should treat everything below as **functional but not yet designed with intent**. The UI was built for correctness and consistency, not polish.

### 4.1 Journal (core)
- Two note types: **Sermon**, with speaker, location, date and series, and **Study**, with primary scripture and study topic.
- Rich-text editor with headings, lists, checklists, quotes, highlight and links, plus autosave with offline drafts and conflict handling.
- **Automatic scripture detection.** References are recognised however they're written ("Romans 3:23", "Rom 3vs23", "Jn 3:16", "Psalm 8 vs 4-6") and highlighted inline. Tapping one shows the passage. Display modes: hidden, compact preview or full text.
- Series, topics, a Scriptures index, a Timeline, search, trash (30 days) and data export.

### 4.2 AI assistance
- Note summaries, topic suggestions and series/topic summaries.
- AI is always on request, and always shows that it's AI.

### 4.3 Audio mode
- Record a sermon in the app, with transcription. Both are attached to the note.

### 4.4 Photo to text (newest)
- Photograph handwritten notebook pages (up to 6). The handwriting is read, the user checks and corrects the text, then it's added to the note with its structure kept. Photos are never stored.

### 4.5 Personal progress
- A **streak** counts days the user writes or edits a note, with a **weekly goal** (1–7 days) and recent weeks.
- **Badges** in four groups: showing up, consistency, writing and scripture breadth. Deleting notes never removes progress.

### 4.6 Community
- **Friends**, added by verified email, phone number, contact picker or invite link.
- **Groups** with roles, invite links and **shared challenges** ("5 days a week for 4 weeks", "20 days in total", "10 notes").
- **Opt-in note sharing:** a single note can be shared with a group, read-only.
- **Privacy model:** others see only name, streak, weekly progress, badges and challenge standing. Note contents are never visible unless deliberately shared.

## 5. Design problems to solve (priority order)

### P1. Capture in the moment (sermon flow)
**Problem:** Starting a sermon note takes several taps and decisions (type, title, speaker) before the user can write. In a live service, the first 30 seconds matter most.
**Outcome:** The user is writing within 2 seconds of opening the app, and metadata can be filled in later.
**Explore:**
- A "Start writing" entry point.
- Deferred metadata.
- Quick scripture entry while listening, with a keyboard-adjacent reference bar.
- Pairing with audio recording.
- Dark, low-glare writing in dim rooms.

### P2. The editor as a calm writing surface
**Problem:** The editor is a generic rich-text field with a toolbar. Scripture highlighting, passage popovers and the photo import were added one at a time, so they don't share a visual language.
**Outcome:** A distinctive, typographically excellent writing experience where Scripture feels woven in, not bolted on.
**Explore:**
- Typography (serif body, size and leading preferences already exist).
- How a highlighted reference looks in each display mode.
- The passage popover.
- Toolbar density on mobile.
- Placement of the photo and audio entry points.

### P3. Progress that motivates without guilt
**Problem:** Streaks can shame people who miss a day. The audience is devotional, and the tone must be encouraging and grace-filled.
**Outcome:** Users feel invited back, not punished. The principle is "Badges are for consistency, not perfection."
**Explore:**
- Missed-day states ("at risk", broken streak).
- Badge art and the earning moment.
- Weekly goal visuals.
- Copy tone.
- Whether streaks need a "rest day" or grace concept. This is a product decision; bring a recommendation.

### P4. Community that encourages, not compares
**Problem:** Leaderboards and standings can create comparison and pride, which is wrong for a faith community. Privacy expectations are high, and notes are personal.
**Outcome:** Groups feel like a fellowship cheering each other on. People always know exactly what others can see.
**Explore:**
- Challenge standings shown without a ranking feel.
- Encouragement actions (a "praying for you" or nudge concept, not built yet).
- Privacy visibility cues ("Visible to: TEST group").
- The note-sharing flow.
- Invite landing pages for people who aren't users yet, which are a first impression and a growth moment.

### P5. Rediscovery
**Problem:** The value of a journal grows over years, but finding "everything I wrote about grace" or "every sermon on Romans 8" is weak.
**Outcome:** Old notes resurface at the right time and connect to each other.
**Explore:**
- The Scriptures index as a personal concordance.
- Topic and series pages.
- "On this day" or related-notes surfaces.
- Search results design.

### P6. First-run and onboarding
**Problem:** New users land on an empty Home with no sense of what Scriptr does differently.
**Outcome:** In the first session, a user creates a note, sees a scripture auto-linked and understands the habit loop.
**Explore:**
- The empty states (currently plain text).
- A guided first note.
- Optional import of an old notebook page via photo.

## 6. Design principles (proposed — designer to refine)

1. **Writing first.** Nothing gets between a person and the page.
2. **Scripture is the hero.** References are treated with reverence and clarity.
3. **Quiet by default.** No badges, counts or notifications competing for attention while writing.
4. **Grace over guilt.** Progress language encourages and never scolds.
5. **Private unless chosen.** Sharing is always deliberate, visible and reversible.
6. **AI is a helper, never the author.** AI output is clearly marked, editable and never automatic.
7. **Works in a church hall.** One hand, low light, poor signal.

## 7. Scope for this design phase

**In scope**
- A design system foundation:
  - type, colour (light and dark, the existing "heat" accent scale), spacing and iconography
  - core components: buttons, inputs, dialogs, cards, toasts, empty states
- End-to-end flows for P1–P4. P5 and P6 as concepts.
- Mobile first (375 px), then desktop (1280 px with a sidebar).
- Badge illustration or medal system: about 30 badges in four groups.
- Copy guidelines for progress, community and errors.

**Out of scope (for now)**
- Native iOS or Android apps (web or PWA only).
- Rebranding or the logo, unless the system clearly needs it.
- Monetisation and paywalls.
- Public, non-friend social feeds.

## 8. Constraints and technical notes

- **Stack:**
  - Next.js and React with Tailwind v4 design tokens (CSS variables such as `--accent` and `--heat-1…4`) and Tiptap for the editor.
  - Designs should map to tokens and reusable components.
- **Accessibility:**
  - WCAG 2.1 AA, including contrast in both themes.
  - Full keyboard support.
  - Screen-reader labels; existing components already use proper roles.
  - Must work with reduced motion.
- **Themes:** light and dark are both first class. Dark is likely the primary theme in services.
- **Performance:** low-end Android phones on slow networks, so avoid heavy imagery in core flows.
- **AI costs:** AI runs on free tiers with daily limits. Designs need graceful "try again later" states.
- **Privacy:**
  - Photos aren't stored.
  - Community data is limited by the database.
  - Designs must not imply visibility that doesn't exist, or hide visibility that does.

## 9. Success metrics

| Goal | Metric | Target (90 days post-launch) |
|---|---|---|
| Habit | Weekly active writers / monthly active users | ≥ 45% |
| Capture speed | Time from opening the app to first keystroke on a sermon note | ≤ 3 s median |
| Consistency | Users meeting their weekly goal in ≥ 3 of the last 4 weeks | ≥ 30% of actives |
| Community | Actives in at least one group or friendship | ≥ 25% |
| Sharing trust | Notes shared then un-shared within 24 h (regret signal) | ≤ 5% |
| Quality | Task success in usability tests for P1–P4 flows | ≥ 90% |

## 10. Research and inputs

- **Available now:**
  - The live app: walk every flow on mobile and desktop.
  - The original product PRD.
  - A real handwritten sermon page, which shows how users structure notes: title, event, minister, scripture list, points with arrows.
- **Recommended:**
  - 6–8 interviews across the four personas.
  - At least two observed sermon note-taking sessions in a real service.
  - A diary study of 7 days for the progress features.
- **Open questions for research:**
  - Do people want streaks at all, or a softer "rhythm" view?
  - How do leaders want to encourage members?
  - What would make someone share a note?

## 11. Deliverables and timeline (proposed)

| Week | Deliverable |
|---|---|
| 1 | Audit of the current app, plus research plan and interviews |
| 2 | Principles, information architecture and navigation proposal (mobile tab bar: Home, Notes, Scriptures, Progress, Community) |
| 3–4 | P1 and P2: capture flow and editor, hi-fi prototype, usability test |
| 5 | P3: progress and badge system |
| 6 | P4: community, groups, challenges and sharing |
| 7 | Design system documentation, P5 and P6 concepts, handoff specs |

**Handoff format:**
- Figma with components mapped to existing tokens.
- Annotated states for empty, loading, error, offline and at-risk.
- Copy decks.

## 12. Open decisions for the designer to bring a point of view on

1. Grace days or rest days for streaks: yes or no, and how they're shown.
2. Whether challenge standings show order, or only individual progress against the goal.
3. A lightweight "encourage" interaction in groups.
4. Navigation: the five mobile tabs, or a different model, for example a central capture button.
5. Badge visual style: illustrated, typographic or medal.
