# Triathlon Notables spotlight queue

This branch is never served by GitHub Pages and never merged into main. It holds the daily
spotlight packages, prepared ahead of time, so the spotlight posts every day even when
Dr. Saqer AlKhalifa's Mac is off. Set up 4 December 2026 at his request.

Two scheduled tasks use it:

1. **Triathlon Notables daily post** (cloud, about 06:47 Bahrain). Takes the oldest package in
   queue/ without posted.json, runs tools/daily.py, pushes notables/index.html, notables/ar.html
   and notables/cards/DATE.jpg to main, waits until the card is live on arabianmethod.com, posts
   it to Instagram (teambahraintri) through the ig-publish edge function in the Supabase project
   nvzdniisxdllohxfsjil with the featured account invited as collaborator, then runs tools/mark.py.
2. **Triathlon Notables preparation and WhatsApp** (Mac bound, 07:13 Bahrain daily, and 10:13 on
   Sundays after the weekly update). Shares today's post in the Team Bahrain WhatsApp group,
   syncs src/ with the Mac, and tops the queue up from the candidate list on the Mac.

## Layout

- `src/` the page build (build_am.py, people.py, photos.json, summary.json, feature.json, am/).
  The Mac task copies the Mac's copies here whenever they change (the weekly update edits them).
  tools/daily.py only swaps the spotlight section into the live pages, so the weekly update's
  This week summary and cards on main are never overwritten even if src/ is a day behind.
- `queue/NNNN-handle/` one package per spotlight, numbered in posting order:
  feature.json (date is filled in on the day), card.jpg (1080 x 1350), caption.txt,
  whatsapp.txt (with INSTAGRAM_LINK), meta.json (kind, sex, sport, prepared date, candidate line).
  After posting: posted.json and whatsapp-ready.txt; after the WhatsApp share: whatsapp.json.
- `queue/posted-log.txt` one line per day from the cloud task.
- `tools/` daily.py and mark.py.

Private research notes (candidates.txt, skipped.txt, balance.txt, log.txt) stay on the Mac and
are never pushed here. Packages carry only what is published anyway.

## Reels (Dr. Saqer's instruction of 26 December 2026)

Every spotlight now goes to Instagram as a reel instead of a single image post: four to eight photos
of the person or team from their own posts, cut to an original action track, ending on the Night and
sand card. The website and the WhatsApp message are unchanged.

- Music: Dr. Saqer rejected the synthesized tracks in `tools/music/` the same evening, so they are not used.
  The reel music is royalty free Mixkit tracks (Stock Music Free License: social media videos allowed, no
  credit, but the audio files may not be passed on by themselves). They live only on the Mac
  (triathlon-notables/spotlight/music/ and its clips/ folder with tracks.json, made by music_prep.py there)
  and are never committed here. The preparation task stages the clips and bakes the music into each reel,
  so the cloud task needs no music files.
- `tools/photo-capture.js` and `tools/photo_stitch.py` get full size photos out of Chrome (two zoom
  captures per photo, stitched), because the cloud and Mac shells cannot reach Instagram's image servers.
- `tools/make_reel.py PACKAGE MUSIC_DIR` (MUSIC_DIR is the staged clips folder) reads `PACKAGE/photos/photos.json`, the photos and `card.jpg`,
  and writes `reel.mp4` (1080 x 1920, 30 fps, H.264 and AAC), `cover.jpg` (the card on the night
  background, the reel's cover) and `reel.json`. The raw photos stay on the Mac; the package keeps
  `reel-photos.json` as the record of which posts they came from.
- `tools/daily.py` copies `reel.mp4` and `cover.jpg` to `notables/cards/DATE.mp4` and
  `notables/cards/DATE-cover.jpg` on main and reports `reel_url` and `cover_url`. The cloud task posts
  the reel through ig-publish (`video_url`, `cover_url`). A package without a reel, or a reel that
  Instagram refuses, is posted as the card image as before, so no day is missed.
- A package may hold `reel-request.txt` with Dr. Saqer's own request for its reel (for example a photo to include).
  The preparation task reads it before building that package's reel and follows it within the photo rules.

