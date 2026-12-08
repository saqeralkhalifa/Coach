# Build in progress: do not change this code from another project

From 26 November 2026 to 4 March 2027 the Arabian Method AI Coach is being rebuilt in weekly steps from Dr. Saqer AlKhalifa's claude.ai Training project, at his request.

During this period, do not change the website files in this repository or the edge functions in the Supabase project ai-coach (rptntnofsuozxnmtzulk) from any other project or session, including the AI Coach project. Two sessions editing the same code overwrite each other's work.

If a change is needed, ask for it in the Training project. The method and the record of each step are in the Training project docs claude/arabian-method-coaching-spec.md and claude/ai-coach-build-log.md.

This note is removed when the last step of the build, set for 4 March 2027, is done.

## Changes made outside the build on 8 December 2026

At Dr. Saqer AlKhalifa's direct request, the quick fixes listed in the AI Coach project doc claude/Arabian_Method_Quick_Fixes_Done_2026-12-08.md were made from the AI Coach project on 8 December 2026. The next build steps should start from this live state and build on it.

- Website, build 20261208i: a five question setup view (#setup) opens after email confirmation and on the first visit to My week while race_distance or years_training is empty; signed in athletes land on My week; the terms and privacy texts open in the same tab with a way back to the registration form; My week has a Not feeling 100% panel; the distance lists include the ultramarathon with a km field, and the race list shows the length of an ultramarathon and fills it in; the setup asks the length of a recent ultramarathon; the race date is optional; a reload prompt floats at the bottom of the screen when /version.json differs from CONFIG.build in coach.js, so bump both together with the service worker cache, which never caches /version.json; the footer shows the build; the guide page uses the Night and sand theme.
- Edge functions now live: coach-chat v11, weekly-plans v20, starter-plans v3, daily v14, insights v9, intervals-webhook v6, account v9 and the new intervals-backfill v2. The email sent when an Intervals.icu connection ends uses the Night and sand design in daily, insights, intervals-webhook and account.
- Database: the triggers sessions_post_race_recovery, profiles_last_race, plans_replaced_note and profiles_intervals_backfill, the hourly cron job coach-setup-reminder, the function race_recovery_days, the profile fields last_race_date, last_race_distance, last_race_km, race_km and setup_reminded_at, and race_events.km with ultra allowed as a race distance.
- Rule 17.1 (recovery after a race) gives Ironman the same 7 days without running as the marathon and 70.3, and gives the ultramarathon values by its length. The values sit in one helper, raceRecovery, in coach-chat, weekly-plans and starter-plans, and in the database function race_recovery_days, which the sessions trigger uses, so change all four together with rule 17.1 in the AI Coach doc claude/AI_Coach_Training_Rules.md.
- A profile now counts as finished when race_distance and years_training are set, with or without a race date, in the site, the functions and the on_profile_onboard trigger.
- Step T1 (first plan by conversation) overlaps the setup view and the coach's update_profile tool, so keep a single first screen after confirmation when T1 is built.
