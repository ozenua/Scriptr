# Scriptr — Design Update PRD

**Status:** ready for implementation
**Design source:** Figma file `xyAOqgr4Z75EfPDCqZLr9e`, page **SCRIPTR**
**Supersedes:** the visual direction in `docs/design-prd.md` (product logic there still stands)
**Last updated:** 2026-12-30

This document captures the full UI redesign so the build can be brought in line with it. It is written as deltas against the current implementation: tokens first, then navigation, then components, then screens, then the rules that are easy to break.

---

## 1. Foundations

### 1.1 Typeface

**Rethink Sans** throughout. Letter-spacing **-2%** on every size; line-height 140% for body, 125–130% for display sizes.

| Role | Size | Weight |
|---|---|---|
| Display / page title | 28–30 | Bold |
| Section title | 17–18 | SemiBold |
| Body | 14–15 | Regular |
| Body emphasis | 14–16 | Medium |
| Caption | 12–13 | Regular |
| Eyebrow label | 11 | SemiBold, letter-spacing +6% , UPPERCASE |

Two exceptions, both deliberate: **Caveat** for the handwriting shown on scanned notebook pages, and the system face inside the iOS keyboard and status bar.

`₦` has no glyph in Rethink Sans and is dropped silently. Currency is written as `NGN 2,500`, never with the symbol, unless a fallback face is added for that codepoint.

### 1.2 Colour

```
Page             #f7f7f7     the default app background
Surface          #ffffff     cards, rows, sheets
Sunken           #f2f2f2     inset blocks, secondary buttons, inactive chips
Hairline         #ececec     1px dividers inside cards
Ink              #000000     primary text
Ink body         #333333
Ink secondary    #5c6570
Ink muted        #808080 / #8a8a8a
Ink disabled     #a0a0a0 / #c0c0c0
Primary surface  #17191c     primary buttons, active nav tab, passage slab
Coral            #ff7c50     the single interactive accent
Coral deep       #c4421d     coral text on light (AA-safe at body size)
Coral tint       #fff1ec
Purple           #a150ff     type marker for Bible study only
Blue             #02a6ff     type marker
Green            #1f7a4d     verified / success
Red              #e23c2e     destructive
```

**Coral is the only interactive accent.** Purple and blue are *type markers* — they say "this is a Bible study" or "this is a scripture" — and are never used for buttons, links or focus.

The editor screens are the one place the page is **#ffffff** rather than #f7f7f7. That is intentional: the writing surface is paper. Do not "fix" it.

### 1.3 Shape and spacing

```
Device frame radius   56
Card radius           24   (small cards 20–22, hero 28–30)
Button radius         16–18
Chip / pill radius    full
Sheet radius          36 top corners only
Content width         353, at x = 20 (so 20pt side margins)
Card padding          20
Row padding           16–17 vertical, 20 horizontal
Primary button height 64
Field height          58
```

### 1.4 Elevation

Cards are flat — separation comes from the #f7f7f7 / #ffffff step, not shadow. Shadows appear only on floating things: sheets, the FAB, the primary CTA on the support screen (`0 8 20 -4` coral at 30%), and illustration cards.

---

## 2. Navigation (breaking change)

The bottom bar is now **five tabs**:

```
Home · Notes · Community · Progress · Settings
```

- **Scriptures left the bar.** It is reached from Home's "Recent scriptures" and from search.
- **Timeline and Topics are removed entirely.** Timeline duplicated Progress; Topics duplicated sermon/series/study.
- Active tab is a **black circle with a white icon**, inside a white pill.
- The pill sits **34px from the bottom of the device**, directly above the home-indicator band, at x=20, width 353, height 56.
- The coral gradient FAB sits to the right of the pill and is unchanged.

Routing implication: `/timeline` and `/topics` should redirect to `/progress` and `/notes` respectively rather than 404.

---

## 3. Components

### 3.1 Back control (applies everywhere)

One shape only: a **44×44 circle** holding a 20px chevron-left.

| Page background | Circle fill | Chevron |
|---|---|---|
| #f7f7f7 | #ffffff | #292d32 |
| #ffffff (editors) | #f2f2f2 | #292d32 |
| dark mode | #2a2a2e | #e6e6e6 |

Beside it, optionally, the breadcrumb label at 15 Medium #5c6570 ("Community", "Profile", "My notes / Series"). On pages with a centred title (Edit profile, Support), the circle sits left, the title centres, and the action pill sits right.

### 3.2 Detail pages

Record and detail views get **their own page with a breadcrumb** — never stacked tabs plus sub-tabs plus floating actions.

### 3.3 Forms and overlays

- Forms and anything long open in a **bottom sheet** (the mobile equivalent of a side drawer): grabber, title row with a close circle, content, primary button, caption.
- **Only confirmations are centred modals** — one popup over the page at a time, never a popup over a popup.

### 3.4 Filters

A row of filter chips collapses into a **dropdown** by default. Segmented tabs (Groups/Friends, Notes/Study/Series) are not filter chips and stay as tabs.

### 3.5 Badge coin

A badge is a **shield card** (109×122, white when earned, #efefef when locked) holding a **58px coin** and a count pill at its foot, with the label beneath, and a progress bar beneath that when locked.

The coin: outer circle in the group's tint with a 2.2 stroke in the group's ink, an inner hairline ring at 45% opacity, two curved "open book" lines across the lower half, and a group glyph above them.

| Group | Tint | Ink | Glyph |
|---|---|---|---|
| Showing up | #ffd9c9 | #c4421d | flame |
| Consistency | #ffe9cc | #b07d1f | pulse line |
| Writing | #e8d9ff | #6f2fb8 | pen nib |
| Scripture | #cfe9ff | #1763a8 | rays |

Locked coins use #e2e2e2 / #bdbdbd and keep the glyph.

---

## 4. Screens

### 4.1 Community (new)

| Screen | Notes |
|---|---|
| Groups | Tabs Groups/Friends. Each group card carries its **current challenge** inline — name, progress bar, "You: 12 of 20 days", "68% as a group" — plus a member avatar stack. Dashed "New group" card at the end. |
| Friends | Requests banner, then a list: avatar, name, a 7-dot week, streak text, and a heart button that sends one nudge. |
| Empty | Avatar cluster, "Better with company", two buttons. |
| Group | Own page + breadcrumb. Members with Invite pill, challenge card with per-member bars, notes shared to the group. |
| Challenge | Your days as a 20-dot grid, then everyone as bars, then a privacy note. |
| Shared note | Read-only, author named, "Grace can unshare this at any time", Save-a-copy button. |
| Requests | Friend requests and group invites with Accept/Decline. |
| Privacy | "They can see" / "They can never see" lists plus two toggles. |
| Sheets | New group, New challenge, Add friends, Encourage. |

**Three product rules the UI enforces:**

1. **No leaderboard.** Members are listed in join order with their own progress bar. No positions, no podium, no sorting by progress. Copy says so on the page: "Progress, not a leaderboard — nobody is ranked."
2. **Opt-in sharing, one note at a time.** Joining a group shares nothing. Each note is shared individually and can be unshared.
3. **Encouragement is a single nudge with no reply.** It must not become a message thread.

What others can see: name and photo, current streak, which days you wrote this week, badges, progress in shared challenges. Never: note content, titles, scriptures, topics, or anything asked of Soma.

### 4.2 You

| Screen | Notes |
|---|---|
| Settings | Account card, then grouped rows: translation / reminders / appearance / scan; privacy / shared notes / export; **Support Scriptr** with a coral "Give now" pill; share / about / help; sign out. |
| Profile | Back, Give pill, share+gear cluster. Avatar, name, tabs Activity/Saved/Shared, two stat tiles, encouragements row, badges card, recent activity. |
| Badges | All 33, grouped, with a "12 of 33 earned" summary. |
| Badge detail | One badge explained — see §5. |
| Edit profile | Centred title, Save pill, inline-label fields, avatar with camera badge, Private info card (email + Verified chip, notifications, password), red Delete account row. |
| Support | Dark hero, amount grid, CTA, "Where it goes", trust line, other ways to help. |
| Give sent | Centred confirmation modal. |

### 4.3 Onboarding

The illustrations are now built from real product UI rather than empty placeholders:

1. **Notes and the Word** — a note card with an inline coral scripture chip, and the black passage slab below it showing Hebrews 11:1 (KJV).
2. **Record it. Snap it.** — scanned notebook page plus recording bar (unchanged).
3. **Show up, one day at a time** — a "This week" card with 7 day dots (filled / dashed for today / grey for rest), a 12-day streak, and a Seven-days coin with an "earned" pill.
4. **Private unless you choose** — a locked note card, a dashed share path, and a group card with the share toggle **off**.

Onboarding currently promises Google and Apple sign-in. **The build only supports email and password.** Either implement the providers or change the buttons; the "Prefer email? Create a journal" link is the only working path today.

### 4.4 Dark mode

Surfaces step, they don't invert:

```
Page    #f7f7f7 -> #111113
Card    #ffffff -> #1b1b1e
Sunken  #f2f2f2 -> #2a2a2e
Ink     #000000 -> #f3f3f3
Body    #333333 -> #c6c6c8
Second  #5c6570 -> #9ba1a9
Muted   #8a8a8a -> #8e8e93
Coral   #ff7c50 -> #ff8f67
Purple  #a150ff -> #b57bff
Link    #c4421d -> #ff9470
```

Primary buttons and the active nav tab **flip**: fill becomes #f2f2f2, label becomes #17191c.

**The passage slab is the exception.** It is black in light mode; inverting it would put a near-white block in the middle of a dark editor, which is exactly the glare the product is meant to avoid in a dim room. It becomes **#232327** with #d6d6da text and #c79bff verse numbers.

---

## 5. Badges

Taken from `src/lib/progress/compute.ts` — all 33, in four groups. The design covers every one.

**Showing up** — "For coming back, day after day."
Kindled 3 · Seven days 7 · Fortnight faithful 14 · Rooted 30 · Steadfast 100 · A year of devotion 365 · Showing up 10 · Regular 50 · Devoted 100 · Lifelong learner 365

**Consistency** — "For a steady rhythm — three or more study days a week."
Good rhythm 1 · Steady month 4 · Faithful season 12 · Half-year habit 26 · Year-round 52

**Writing** — "For the notes you have written."
First step 1 · Ten notes 10 · Fifty notes 50 · A hundred notes 100 · Scribe 250 · Chronicler 500 · Attentive listener 10 · Faithful hearer 50 · Diligent student 10 · Workman approved 50

**Scripture** — "For exploring more of the Bible."
Treasure seeker 25 · Well read 100 · Deep roots 250 · Explorer 10 · Wide reader 33 · New Testament journey 27 · Old Testament journey 39 · The whole counsel 66

### Badge detail page (new)

Route: `/progress/badges/[id]`. Contents, in order:

1. Large coin (104px), greyed while locked
2. Group chip in the group's colour
3. Badge name, then its `description` from the catalogue as a sentence
4. Progress bar with "Best streak: 21 days" on the left and "9 to go" on the right
5. **What counts** — three plain-language lines. For streaks: any day with a sermon note or a Bible study counts; editing an older note counts; a missed day ends the run but the best streak is kept.
6. **The rest of this ladder** — every tier in the same family, with a small coin each: earned ones get a green check, the current one gets a dark "21 / 30" pill, later ones read "Locked"
7. Footer: "Badges are private until you join a group. Nobody is ranked by them."

---

## 6. Copy principles

- **Rest is not failure.** A grey dot is a rest day. Never scold a gap. "Four days in, and a rest day. That is a good week."
- **Say what is private, on the page it matters.** Privacy copy belongs next to the control, not only in settings.
- **No hype in the support screen.** It names a person, states what the money pays for, and says what is never done with notes.
- Sentence case everywhere except the 11pt eyebrow labels.
- Scripture is **KJV** in all mockups — it is public domain. NIV, ESV, NKJV and NLT are not licensed; BSB, ASV, WEB, YLT and Darby are available.

---

## 7. Implementation checklist

- [ ] Rebuild the tab bar with five tabs; redirect `/timeline` and `/topics`
- [ ] Position the tab bar 34px from the bottom safe-area edge
- [ ] Replace every back affordance with the 44px circle control
- [ ] Apply the token table; remove hardcoded greys (`#b5b5b5` and Inter Display were both found in the old file)
- [ ] Build the Community section (9 screens + 4 sheets)
- [ ] Build Settings, Profile, Badges, Badge detail, Edit profile, Support
- [ ] Ship the dark-mode map, with the passage slab exception
- [ ] Replace the onboarding illustrations; resolve the Google/Apple sign-in promise
- [ ] Add the badge detail route and wire all 33 badges to it

## 8. Still to design

- **Progress** page — the tab exists and the page does not. The Study Activity grid currently on Home is its natural first block.
- Save-conflict state, search-no-results, desktop 1280 breakpoint.
