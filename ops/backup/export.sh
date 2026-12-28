#!/usr/bin/env bash
# Makes one encrypted copy of Fixit's database and uploaded files.
#
#   DATABASE_URL       connection string of the database (Supabase dashboard, Connect, Session pooler)
#   BACKUP_RECIPIENT   public key that locks the copy (starts with age1...). Make a pair once with: age-keygen -o fixit-backup.key
#   FILES_URL          optional: https://<project>.supabase.co, to include uploaded files
#   FILES_KEY          optional: a key allowed to read those files
#
# Usage: ops/backup/export.sh [folder for the result]
# The result holds personal information. Keep it out of the repository, and keep the private key somewhere else.
set -euo pipefail
: "${DATABASE_URL:?Set DATABASE_URL}" "${BACKUP_RECIPIENT:?Set BACKUP_RECIPIENT}"
out="${1:-.}"; stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d)"; chmod 700 "$work"; trap 'rm -rf -- "$work"' EXIT
query() { psql "$DATABASE_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }

private=(); [ "$(query -c "select count(*) from pg_namespace where nspname='private'")" = 1 ] && private=(--schema=private)
echo "Saving accounts and records"
pg_dump "$DATABASE_URL" --format=custom --data-only --table=auth.users --table=auth.identities --file="$work/accounts.dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --schema=public "${private[@]}" --file="$work/records.dump"
# Rules on the storage tables belong to Supabase's own schema, so they are written out separately.
query -c "select format('create policy %I on %I.%I as %s for %s to %s%s%s;',policyname,schemaname,tablename,lower(permissive),lower(cmd),array_to_string(roles,', '),coalesce(' using ('||qual||')',''),coalesce(' with check ('||with_check||')','')) from pg_policies where schemaname='storage'" > "$work/storage-rules.sql"
query -c "copy (select id,name,public,file_size_limit,allowed_mime_types from storage.buckets) to stdout with csv header" > "$work/buckets.csv"
query -F $'\t' -c "select bucket_id,name from storage.objects order by 1,2" > "$work/files.tsv"

mkdir "$work/files"
if [ -n "${FILES_URL:-}" ]; then
  echo "Saving $(wc -l < "$work/files.tsv") uploaded files"
  while IFS=$'\t' read -r bucket name; do
    case "$bucket/$name" in *..*|/*) echo "Unexpected file name, stopped: $name" >&2; exit 1;; esac
    mkdir -p "$work/files/$bucket/$(dirname "$name")"
    printf 'header = "Authorization: Bearer %s"\n' "${FILES_KEY:?Set FILES_KEY}" | curl -fsS --config - -o "$work/files/$bucket/$name" "$FILES_URL/storage/v1/object/authenticated/$bucket/$name"
  done < "$work/files.tsv"
else echo "FILES_URL is not set, so uploaded files are NOT in this copy"; fi

# Row counts and checksums, to compare after a restore.
query -c "select format('select %L||E''\t''||count(*)||E''\t''||coalesce(md5(string_agg(md5(x::text),'''' order by md5(x::text))),''-'') from %I.%I x;',n.nspname||'.'||c.relname,n.nspname,c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (n.nspname in ('public','private') or (n.nspname='auth' and c.relname in ('users','identities'))) order by 1" > "$work/count.sql"
query -f "$work/count.sql" > "$work/counts.tsv"
# What visitors and signed-in people may do, compared after a restore as well.
cat > "$work/rights.sql" <<'SQL'
select who||E'\t'||what from (
  select r.who,'table '||c.oid::regclass||' '||p.right what from pg_class c, unnest(array['anon','authenticated']) r(who), unnest(array['select','insert','update','delete']) p("right")
    where c.relkind in ('r','v') and c.relnamespace in (select oid from pg_namespace where nspname in ('public','private')) and has_table_privilege(r.who,c.oid,p."right")
  union all
  select r.who,'function '||f.oid::regprocedure from pg_proc f, unnest(array['anon','authenticated']) r(who)
    where f.pronamespace in (select oid from pg_namespace where nspname in ('public','private')) and has_function_privilege(r.who,f.oid,'execute')
  union all
  select 'rule',schemaname||'.'||tablename||' '||policyname from pg_policies
) x order by 1;
SQL
query -f "$work/rights.sql" > "$work/rights.tsv"
(cd "$work" && find files -type f -print0 | sort -z | xargs -0 -r sha256sum > files.sha256)

name="fixit-backup-$stamp.tar.gz.age"
tar -C "$work" -czf - accounts.dump records.dump storage-rules.sql buckets.csv files.tsv counts.tsv rights.sql rights.tsv files.sha256 files | age -r "$BACKUP_RECIPIENT" -o "$out/$name"
echo "Done: $out/$name"
echo "Tables: $(wc -l < "$work/counts.tsv"), files included: $(wc -l < "$work/files.sha256") of $(wc -l < "$work/files.tsv")"
