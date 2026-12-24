# Friday cycle tests (22 December 2026)

Run with made-up members only. Nothing here reads or writes the live database, Intervals.icu or the model.

1. `dbtest.sh <live function definitions> <db-applied/friday_cycle.sql>` starts a local Postgres 16, builds the few tables the migration touches (dbsetup.sql, dbseed.sql), loads the live definitions of the functions being replaced, saves the result of progress_weeks and week_kept, applies the migration and runs dbchecks.sql: the week helpers, every day in exactly one week, weeks already counted unchanged, the changeover plan, two Saturday plans in a row, the takeover of the extra day, a day a coach changed kept, and the jobs.
2. `node sim.mjs <old weekly-plans> <new weekly-plans> <old collect-plans> <new collect-plans>` runs six made-up athletes (a beginner, a runner in a marathon block, a triathlete after an Ironman, an athlete over 50, an athlete fasting in Ramadan, an athlete with no watch) through the planner and the checker, old against new, for the changeover plan and two Friday plans in a row. The model's answer is a made-up week that fills the limits and breaks the rules of the extra days on purpose (fakedb.mjs, load.mjs).
3. `python3 e2e.py [folder]` opens My week as a made-up member at 390 px in English and Arabic on 12 days from 31 December to 16 January (fakesb.js replaces the database client in the browser).
4. `node watch.mjs <daily> <calendar-feed>` checks that a replaced Saturday is deleted from the watch calendar before the new plan is sent, and that the calendar feed lists each day once.

build/ holds the edit lists that made each file in fn-pending from the live source, and the script that wrote db-applied/friday_cycle.sql from the live function definitions. Each edit must match the live text exactly once, so a function that changed live since 22 December stops the script instead of losing the change.

Not covered: the real model's answer to the new request text, starter-plans, coach-chat and coach-nudge beyond parsing, a real phone, and a real watch.
