# App Store launch checklist (iOS)

Review this after every commit that lands on `main`. Tick what's done, add the commit,
and update the score at the top. Anything marked **Blocker** gets the app rejected.

**Score: 12 / 42 done · 5 blockers open** · last reviewed 2027-01-01 (report and block, uncommitted)

Legend: `[x]` done · `[ ]` to do · `[~]` partly done (see note)

---

## 1. Accounts and sign-in (Guideline 5.1.1, 4.8)
- [x] Email + password sign-in and sign-up work in the app
- [x] **In-app account deletion** (Profile › Edit › Delete account): deletes recordings, then the account via `delete_own_account` (cascades all data)
- [x] Sign in with Apple **not required**: the app offers no Google/Facebook/other social sign-in. Re-check if one is ever added.
- [ ] **Blocker** · Password reset stays in the app or returns to it. Today "Forgot password?" opens the website; OK for review only if the site flow works on a phone and says to return to the app. Better: deep link `scriptr://reset`.
- [ ] Email confirmation link opens the app (`scriptr://` or universal link), not just the website
- [ ] **Blocker** · Demo account for App Review (email + password, with sample notes, a series, a group and a friend) entered in App Store Connect › App Review Information. Must not need email confirmation.

## 2. User content and community (Guideline 1.2)
Scriptr has groups, shared notes, friends and encouragements, so Apple treats it as user-generated content.
- [x] Report a shared note, group or person, with a reason (shared note ⋯, group menu, member list, friend row). Stored in `reports`. Needs migration `20270102000001` applied.
- [x] Block a person (member list, friend row, shared note ⋯): hides their shared notes and encouragements both ways, ends the friendship, refuses new requests. Unblock in Settings › Blocked people. Same migration.
- [ ] **Blocker** · Terms of use (EULA) that says there's no tolerance for objectionable content or abuse; shown and agreed at sign-up
- [ ] A way to act on reports within 24 hours: today reports only land in the `reports` table (read them in the Supabase dashboard). Add an email alert or admin view, and a way to remove content / the user.
- [ ] Report and block on the web app too (not required by Apple, but keeps both apps the same)
- [x] Encouragements are preset phrases only (no free text), which lowers the risk

## 3. Privacy (Guidelines 5.1.1, 5.1.2)
- [ ] **Blocker** · Privacy policy page on the web (e.g. `/privacy`), linked in the app (Settings › About) and in App Store Connect
- [ ] **Blocker** · AI data disclosure: notes, recordings and photos are sent to outside AI services (OpenAI-compatible summary providers, Whisper/Groq transcription, handwriting reading). Before the first use, say which data goes where and get the user's OK (Guideline 5.1.2(i)); name them in the privacy policy.
- [ ] App Privacy "nutrition label" filled in App Store Connect. Data collected: email, name, phone number (optional), contacts (checked, not stored), coarse location (sermon place), photos, audio, user content, identifiers. Tracking: none.
- [~] Permission strings say why, in plain words. Contacts has one. **Missing custom text** for microphone (`expo-audio`), location (`expo-location`), photos/camera (`expo-image-picker`); the defaults are vague and get rejected. Add them in `app.json` plugins.
- [ ] Ask for each permission only when the feature is used (check notifications are not asked at launch)
- [x] Data export (Settings › Export) and "What others can see" controls
- [ ] Privacy manifest: confirm `eas build` output includes `PrivacyInfo.xcprivacy` with reasons for AsyncStorage/UserDefaults, file timestamps and disk space (Expo adds these for its modules; check third-party ones like TenTap and AsyncStorage)

## 4. App completeness and quality (Guidelines 2.1, 2.3, 4.2)
- [x] Note details › Location no longer freezes (sheet-after-sheet fix, uncommitted)
- [ ] No placeholder or "coming soon" screens; every button does something
- [ ] No dev tools in the release build (the "simulate offline" switch is dev-only; confirm it's hidden in a production build)
- [ ] Works with no network: clear messages, nothing lost (mostly done; test on a release build)
- [ ] Crash-free run through every screen on a real iPhone (TestFlight)
- [ ] **iPad**: `supportsTablet: true` means Apple reviews it on iPad too. Either check every screen on an iPad simulator, or set `supportsTablet: false` for launch.
- [ ] Dynamic Type at the largest sizes doesn't clip or overlap (search fields fixed; check the rest)
- [ ] VoiceOver labels on icon-only buttons (bell, more, bookmark, back)
- [ ] Dark mode: `userInterfaceStyle: "light"` locks light, which is allowed; keep it deliberate

## 5. Build and configuration
- [x] App icon 1024×1024, no transparency (from Figma; uncommitted)
- [x] Bundle ID `com.scriptr.app`, name "Scriptr", version 1.0.0
- [x] EAS project and `eas.json` build profiles (development, preview, production; uncommitted)
- [x] Over-the-air updates on channel `production`
- [ ] Splash screen uses the new brand (still the Expo default image)
- [ ] `ITSAppUsesNonExemptEncryption: false` in `ios.infoPlist` (only standard HTTPS), so builds skip the export question
- [ ] Apple Developer Program membership and the app record in App Store Connect
- [ ] First `eas build --platform ios --profile production` succeeds and installs through TestFlight
- [ ] Bundled Bible translations: licence for each is free for app distribution, with credits shown in the app

## 6. App Store listing
- [ ] Screenshots for 6.9" iPhone (and 13" iPad if iPad stays on)
- [ ] Subtitle, description, keywords, category (Reference or Lifestyle / Books), age rating questionnaire
- [ ] Support URL (a page or email that works) and marketing URL (optional)
- [ ] Copyright line and contact details for review
- [ ] Review notes: how to reach each feature, that AI features need network, and the demo account

---

## Review log
| Date | Commit | Change to the score |
|---|---|---|
| 2027-01-01 | `6751962` + uncommitted | First audit: 10 / 41, 7 blockers |
| 2027-01-01 | report and block (uncommitted) | 12 / 42, 5 blockers |
