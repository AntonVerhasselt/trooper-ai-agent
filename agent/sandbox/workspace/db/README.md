# Trooper DB notes (sandbox seed)

These files are copied into every sandbox session at `/workspace/db/`.

## Layout

- `mongo/` — Mongoose collections, important fields, indexes, relationships
- `mssql/` — tables, keys, views the agent may query

## How to keep this up to date

See root `plan.md` → "Database descriptions". Until real docs land here, treat
queries as blocked and ask a human for schema context.
