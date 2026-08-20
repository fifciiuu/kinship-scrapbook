# Deploying with Supabase (persistent data on Render)

Render's free web service has an ephemeral filesystem, so `scrapbook.db` and
`static/uploads/` are wiped on every deploy/restart. Setting the environment
variables below moves the database to Supabase Postgres and images to Supabase
Storage; with none of them set the app keeps using local SQLite + local files,
which is still the easiest way to run it locally.

## 1. Supabase project

1. Create a project at https://supabase.com/dashboard.
2. Copy the Postgres connection string (Project Settings → Database →
   Connection string → URI). Use the pooled connection string on Render.
3. Create a **public** Storage bucket named `scrapbook-uploads` (any name works,
   see `SUPABASE_BUCKET`). Public read is required because image URLs are
   rendered directly in the templates.
4. Copy the project URL and the **service role** key (Project Settings → API).
   The service role key is server-side only — never send it to the browser.

## 2. Render environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Supabase Postgres URI. When set, Postgres is used instead of SQLite. |
| `SUPABASE_URL` | yes | e.g. `https://abcdefgh.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-side only. |
| `SUPABASE_BUCKET` | no | Defaults to `scrapbook-uploads`. |
| `DATA_DIR` / `DATABASE_PATH` | no | SQLite location, only used when `DATABASE_URL` is unset. |

The Postgres schema (`schema_postgres.sql`) is created automatically on startup.

## 3. Copying existing SQLite data (optional)

Run once, locally, against the SQLite file you want to keep:

```bash
DATABASE_URL='postgresql://...' python migrate_sqlite_to_postgres.py path/to/scrapbook.db
```

It creates the schema, copies `users`, `albums`, `roster`, `ratings` and
`notifications`, skips rows that already exist (safe to re-run) and fixes the id
sequences. Images referenced as `/static/uploads/...` are not uploaded to
Storage; re-upload those through the UI if you need them.

## 4. Verify after deploy

Rate yourself from another browser/account, then check the dashboard, mailbox,
profile edit with an avatar, and a roster polaroid with an image. Redeploy and
confirm everything is still there.
