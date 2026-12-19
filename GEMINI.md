# GEMINI.md — Build a Mountain

## Purpose
Private, iOS-first web app for tracking a 5-day low-impact cardio + X3 variable-resistance strength plan (overall fitness, Zone 2 aerobic base at 105–120 BPM, and fat loss). Designed to be hosted as static files on GitHub Pages with **zero personal data ever leaving the user's device**.

## Architecture
- `index.html`: iOS Safari / PWA shell with safe-area viewport, dual theme-color tags, sticky day tabs, pinned bottom rest timer dock, and Data & Settings sheet.
- `styles.css`: Vanilla CSS following Apple iOS Human Interface Guidelines (Auto/Light/Dark modes, 16px inputs to prevent zoom, 44px+ touch targets, hairline-divided grouped cards, frosted glass timer dock).
- `app.js`: Vanilla JS state management using `localStorage` (`x3_zone2_tracker_v1` for current week logs, `x3_zone2_history_v1` for week-keyed history driving **Consecutive Weeks** and **Workouts Complete** counters with automatic Monday rollover, `x3_zone2_prefs_v1` for theme & timer chime), in-place DOM updates so typing never drops keyboard focus, timestamp-accurate rest timer with Web Audio chime and `visibilitychange` sync, Copy Week Log, and JSON backup export/import.
- `manifest.json` & `sw.js`: Offline-capable PWA support with relative paths for GitHub Pages project sites.
- `.nojekyll`: Disables Jekyll processing on GitHub Pages.
- `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`: Minimalist app icons.

## Weekly Plan
- **Mon (Day 1):** X3 Push (Chest Press, Tricep Press, Overhead Press, Front Squat) + 42–45m Zone 2 Walk
- **Tue (Day 2):** 60m Zone 2 Walk/Ruck + optional 20m dry sauna
- **Wed (Day 3):** X3 Pull (Deadlift, Bent-Over Row, Bicep Curl, Calf Raise) + 42–45m Zone 2 Walk
- **Thu (Day 4):** 50m Zone 2 Walk + 10m Core/Mobility + optional 20m dry sauna
- **Fri (Day 5):** X3 Full/Lower Accent (Front Squat, Deadlift, Chest Press/OHP toggle, Bent-Over Row) + 42m Zone 2 Walk

## Progression Rule
- 1 working set per exercise to full-range failure + partials (2s up / 2s down tempo).
- `>= 40` full reps -> move up a band color next session.
- `< 15` full reps -> drop a band color or check setup leverage.

## Privacy Constraint
- Never add analytics, remote CDNs, tracking pixels, external APIs, or commit personal workout logs to git.
