#!/bin/bash
P="psql -h /tmp -p 54322 -U postgres -q"
$P -c 'drop database if exists am with (force)' && $P -c 'create database am' && $P -c "alter database am set search_path to public, extensions"
$P -d am -f /home/claude/lab/bootstrap.sql 2>&1 | grep -v 'already exists\|NOTICE' 
$P -d am -f /home/claude/lab/load.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/coach_mode.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/coach_mode_2.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/training_methods.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/coach_instagram.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/coach_export.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/coach/db-applied/coach_contract.sql 2>&1 | grep -i error
$P -d am -v ON_ERROR_STOP=1 -f /home/claude/lab/seed.sql 2>&1 | grep -i error
pkill -USR1 postgrest 2>/dev/null; true
