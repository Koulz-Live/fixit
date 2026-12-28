# Backups

`export.sh` makes one encrypted copy of the database and the uploaded files. `restore.sh` puts it into an empty database and compares every table, every access right and every file with the copy.

## Once

1. Install the PostgreSQL 17 client tools, `curl` and [age](https://age-encryption.org).
2. Make a key pair: `age-keygen -o fixit-backup.key`. It prints the public key, which starts with `age1`.
3. Keep `fixit-backup.key` in two places that are not where the copies are. Without it a copy can't be opened.

## Each time

```bash
export DATABASE_URL='…'        # Supabase dashboard, Connect, Session pooler
export BACKUP_RECIPIENT='age1…'
export FILES_URL='https://<project>.supabase.co' FILES_KEY='…'   # to include uploaded photos
ops/backup/export.sh /path/outside/the/repository
```

Weekly is a reasonable start, and before every database change. A copy holds personal information: never commit it, and delete copies older than the retention period. When someone's account is deleted, their data stays in older copies until those are deleted, so after a restore repeat the deletions made since the copy.

## Restore test

Use an empty database, never the live one: a new free Supabase project, or a local one built with `supabase/tests/supabase_stub.sql`.

```bash
export TARGET_URL='…' BACKUP_KEY=fixit-backup.key FILES_DIR=./restored-files
ops/backup/restore.sh fixit-backup-<time>.tar.gz.age
```

It stops if the target already has tables, if a table, right or file differs, or if a file fails its checksum. Upload the files in `FILES_DIR` to the new project's `design-media` bucket with the same paths. People sign in again after a restore, and administrators set up their authenticator again.

Tested on made-up data on 28 December 2026: 69 tables, 155 access rights and 3 files matched. Not yet tested with a copy of the live database.
