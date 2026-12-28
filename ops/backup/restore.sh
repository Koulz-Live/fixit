#!/usr/bin/env bash
# Restores an encrypted copy into an EMPTY database and checks every table against the counts taken at export.
#
#   TARGET_URL      connection string of the empty database (a new Supabase project, or a local test database)
#   BACKUP_KEY      path of the private key file made with age-keygen
#   FILES_DIR       optional: folder to unpack the uploaded files into, ready to upload to the new project's bucket
#
# Usage: ops/backup/restore.sh fixit-backup-<time>.tar.gz.age
set -euo pipefail
: "${TARGET_URL:?Set TARGET_URL}" "${BACKUP_KEY:?Set BACKUP_KEY}" "${1:?Name the backup file}"
work="$(mktemp -d)"; chmod 700 "$work"; trap 'rm -rf -- "$work"' EXIT
query() { psql "$TARGET_URL" -X -q -At -v ON_ERROR_STOP=1 "$@"; }
if [ "$(query -c "select count(*) from pg_class c where c.relkind='r' and c.relnamespace='public'::regnamespace")" != 0 ]; then echo "The target already has tables. Restore only into an empty database." >&2; exit 1; fi
age -d -i "$BACKUP_KEY" "$1" | tar -C "$work" -xzf -
(cd "$work" && [ ! -s files.sha256 ] || (cd "$work" && sha256sum --quiet -c files.sha256))

pg_restore --dbname="$TARGET_URL" --data-only --no-owner --exit-on-error --single-transaction "$work/accounts.dump"
# A new Supabase project gives visitors and signed-in people rights on every new object by default. Take those defaults away first,
# or the restored tables and functions would be more open than the copied ones.
query <<'SQL'
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
SQL
# The empty project already has a public schema, so that one line of the copy is skipped.
pg_restore -l "$work/records.dump" | grep -vE ' SCHEMA - public | COMMENT - SCHEMA public ' > "$work/list"
pg_restore --dbname="$TARGET_URL" --no-owner --exit-on-error --single-transaction --use-list="$work/list" "$work/records.dump"
{ echo "create temp table b(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);"; echo "\\copy b from '$work/buckets.csv' csv header"; echo "insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) select * from b on conflict(id) do nothing;"; } | query
query -f "$work/storage-rules.sql"

query -c "select format('select %L||E''\t''||count(*)||E''\t''||coalesce(md5(string_agg(md5(x::text),'''' order by md5(x::text))),''-'') from %I.%I x;',n.nspname||'.'||c.relname,n.nspname,c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (n.nspname in ('public','private') or (n.nspname='auth' and c.relname in ('users','identities'))) order by 1" > "$work/count.sql"
query -f "$work/count.sql" > "$work/restored.tsv"
if ! diff "$work/counts.tsv" "$work/restored.tsv"; then echo "The restored tables differ from the copy (see above)." >&2; exit 1; fi
query -f "$work/rights.sql" > "$work/rights-restored.tsv"
if ! diff "$work/rights.tsv" "$work/rights-restored.tsv"; then echo "The rights of visitors or signed-in people differ from the copy (see above). Do not use this database until they match." >&2; exit 1; fi
if [ -n "${FILES_DIR:-}" ]; then mkdir -p "$FILES_DIR"; cp -R "$work/files/." "$FILES_DIR/"; fi
echo "Restored and checked: $(wc -l < "$work/restored.tsv") tables and $(wc -l < "$work/rights.tsv") access rights match, $(wc -l < "$work/files.sha256") files unpacked and checked."
