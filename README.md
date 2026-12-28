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


## Dr. Saqer's branding and music rules, 27 December 2026 (these replace the REEL STANDARD where they differ)

- Every reel carries Team Bahrain and Arabian Method together. Team Bahrain is on the left and larger, Arabian Method is on the right, from the first frame to the end screen and on the cover. `tools/make_reel.py` draws both; do not add a logo by hand. The check "the logo sits in the top left corner" now means the Team Bahrain logo.
- The pictures start under the dark blue header, so no logo covers a face. They fill the frame below the header.
- Music: only the tracks in `APPROVED` in `tools/make_reel.py` (Rising Forest, Karma, Dirty Thinkin). He called the other tracks very bad. He does not like rock or heavy drums and wants something lighter. Never add a track to `APPROVED` until he has heard it and said yes. The rule asking for a fast track with a strong drop no longer decides the choice.
- The headline must not cover the face in the opening picture. The builder prints a WARNING when it does: open with a picture whose face is higher in the frame, or shorten the headline to one line in each language.
- When a package has fewer than eight usable photos, give each photo two or three different crops in photos.json so the reel still reaches 14 seconds.

Music, 28 December 2026: Dr. Saqer listened to eleven more Mixkit tracks and picked five himself (Training, My Last Breath, PD,
Trill Beat, Through The Struggle). They are `PREFERRED` in tools/make_reel.py and the builder now uses only these, a different one for
neighbouring packages. He still wants famous, viral songs. Automatic posts can only attach royalty free music, so never copy a
commercial song into a reel file.

No blue strip on top, 28 December 2026 (Dr. Saqer): photos fill the whole 9:16 frame. Both logos sit straight on the picture with a soft
shadow, Team Bahrain on the left and larger. tools/make_reel.py moves each picture so that the face stays below the logos, and softly
continues the background above it when a head is close to the top edge. The cover's photo runs to the top edge too.

Known songs from NoCopyrightSounds, 28 December 2026 (Dr. Saqer): new reels use Heroes Tonight, Cradles and liar (`PREFERRED` in
tools/make_reel.py), a different one for neighbouring packages. This replaces the five Mixkit picks, which stay as a fallback. The label
lets an organization post its music on its own accounts for free, but never in a paid ad, so never boost these reels. The caption of
such a reel must have the line in "credit" of tracks.json just before the hashtags, and #ncs as the last hashtag (at most six hashtags
in all). Cutting a song to length is allowed, changing it in any other way is not. Rule: https://ncs.io/usage-policy
