# Coach mode tests (21 December 2026)

Run against a local copy of the database, never the live one.

1. Start Postgres 16 on port 54322 (socket /tmp) and PostgREST 12 with pgrst.conf.
2. Read the live schema (tables, constraints, functions, policies, triggers) into load.sql with a read only catalog query; the file is not kept in this public repository.
3. reset.sh builds the database: bootstrap.sql (Supabase roles and auth stubs), load.sql, db-pending/coach_mode.sql, seed.sql (made up people only). reset_live.sh leaves the coach migration out, to test the live state.
4. fakeauth.py answers sign-in on port 9999 with tokens PostgREST accepts. harness.py routes the site's Supabase calls to the local servers.
5. dbtest.py checks the access rules in the database, e2e.py runs the browser flows, live_like.py checks that nothing shows without the migration, shots.py takes the screenshots.
