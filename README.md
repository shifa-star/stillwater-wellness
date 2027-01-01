# Stillwater Wellness

A quiet corner of the internet for slowing down, checking in with yourself, and making room for a little calm.

## Pages

The site root serves the Advocate Support Portal. Six gentle guides remain beside it:

- **index.html** — Advocate Support Portal at `https://app.onenesswellnesslifestyles.com/` (The Roadmap to Wholeness, Talk with Summer, and Community). Personal Invitation Links are `https://app.onenesswellnesslifestyles.com/oneness-lifestyles-app/?ref=<Name>&via=person`.
- **breathe.html / move.html / rest.html / meditate.html / visualize.html / nourish.html** — one guide per action. Each page has a photo hero, a short written guide, a "Next" button that loops through its series, and a link back to the root page.

Each guide is built in the same gentle voice: short sentences, present tense, always addressed to you.

## How to open it

1. Double-click `index.html` in your file browser.
2. Open it in any web browser (Chrome, Safari, Firefox, Edge) using File > Open File, or drag `index.html` into a browser window.

No setup, no commands, no internet needed.

## Photos

The pages use web-optimized copies of the original photos, in `images/` (1080×1080 JPEG). The original 2048×2048 photos and the finished Instagram cards stay in `instagram/`.

## Instagram cards

The `instagram/` folder holds the A Slow-Down Series — six ready-to-post Instagram cards (Breathe, Move, Rest, Meditate, Visualize, Nourish):

- `instagram/gallery_photo.html` — a preview of all six cards in one page.
- `instagram/cards/<name>_photo.png` — the finished 1080 × 1080 card, ready to post (Instagram's exact square size).
- `instagram/cards/<name>_photo.jpg` — the original 2048 × 2048 photo.

Ready-to-paste post captions for all six cards live in
`~/Downloads/STILLWATER-INSTAGRAM-CARDS/captions.txt`.

## Oneness Lifestyles · Where the Healing Waters Flow

The wellness home app lives in the `oneness-lifestyles-app/` folder:

- Opens with the Circle greeting: **"In Lak'ech Ala K'in: I am another
  yourself. We are One."**
- **Daily Attunement Reading** — the day's three-part reading (galactic
  signature on the 28-day moon cycle — 28 readings repeating every 28
  days — affirmation, Remedy of the Day), with a Continue-in-Telegram
  door.
- **Gentle check-in** — soft words to choose from (heavy, scattered, calm,
  tired, open, tender), each suggesting a matching practice.
- **Six gentle guides** — Breathe, Move, Rest, Meditate, Visualize,
  Nourish. Free, always, no sign-up.
- **Frequencies** — a teaching companion for Quantum Frequency Therapy
  and a quiet resource after an AO Scan, with core tones, oil pairings,
  and a Teaching view.
- **Nia's daily self-check-in** — the energy-body calibration ritual,
  gated by passcode.
- **Two deeper doors** — @Onenesshealingbot and the free 15-minute
  Attunement Conversation.

It is a PWA: installable to a phone or computer home screen, works
offline, one codebase, no app stores.

Open `oneness-lifestyles-app/index.html` — or use the app at
`https://app.onenesswellnesslifestyles.com/oneness-lifestyles-app/`.


## Oneness Journey

`/journey/` is the 5-day challenge page. Marks and reflections stay in the browser until sign-in. Member sign-in is enabled with the Supabase publishable anon key in `journey/auth-config.js`. Setup is in `docs/supabase-setup.md`. VIP Membership links on that page are unchanged.

## Changelog

See CHANGELOG.md for the version history.