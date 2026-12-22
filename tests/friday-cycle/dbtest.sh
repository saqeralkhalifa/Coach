#!/bin/bash
# Friday cycle database test. Runs on a local Postgres 16 with made-up data, never the live database.
# Usage: dbtest.sh <file with the live function definitions> <migration file>
set -e
PGBIN=/usr/lib/postgresql/16/bin; D=/tmp/pg/data; export PGHOST=/tmp PGPORT=54329 PGUSER=postgres
if ! $PGBIN/pg_isready -q; then rm -rf $D; chown -R postgres /tmp/pg 2>/dev/null || true
  su postgres -c "$PGBIN/initdb -D $D -U postgres -A trust >/dev/null && $PGBIN/pg_ctl -D $D -o '-p 54329 -k /tmp' -l /tmp/pg/log -w start >/dev/null"; fi
psql -q -c 'drop database if exists fc with (force)' -c 'create database fc' -c "alter database fc set timezone to 'UTC'"
P="psql -q -d fc -v ON_ERROR_STOP=1"
$P -f "$(dirname $0)/dbsetup.sql"; $P -f "$1" >/dev/null
$P -f "$(dirname $0)/dbseed.sql"
$P -c "create table before_pw as select u.id, w.* from auth.users u, lateral public.progress_weeks(u.id) w" \
   -c "create table before_wk as select p.user_id, p.week_start, public.week_kept(p.user_id, p.week_start) k from (select distinct user_id, week_start from plans) p"
$P -f "$2" >/dev/null
$P -At -f "$(dirname $0)/dbchecks.sql"
