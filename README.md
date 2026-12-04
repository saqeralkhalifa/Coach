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
