# Scriptr mobile (native)

A native iOS and Android app built with Expo and React Native. It uses the same Supabase database as
the web app (sign-in, notes, series) and calls the web app's API for note saving, AI and Bible passages,
sending the signed-in user's token. Plain logic (scripture parsing, note text, formatting) is imported
from the web app's `src/lib` rather than copied.

## Run it

```bash
cp .env.example .env   # then fill in the Supabase URL and publishable key (same as the web app)
npm install
npm run ios            # opens the app in the iOS Simulator with Expo Go
```

The web app must be running (`npm run dev` in the repository root, on port 3001), because note saving
goes through its API.

## What's in this first build

Sign in and sign up, Home, My Notes (notes, studies, series), series detail, and the note editor with
autosave. A note body with formatting from the web editor opens read-only, so the phone never drops it.
Community, Progress and most settings link to the web for now.
