---
description: Use when investigating Trooper data in MongoDB/Mongoose or MSSQL — schema maps, relationships, and safe query patterns.
---

# Trooper database schema

Load this skill before querying Trooper databases.

## Sources of truth

- Live schema notes are seeded into the sandbox at `/workspace/db/`.
- Keep those files updated when models or tables change (see `plan.md`).

## Rules

1. Read `/workspace/db/README.md` and the relevant `mongo/` or `mssql/` notes first.
2. Prefer the typed `query_mongo_readonly` / `query_mssql_readonly` tools for simple lookups.
3. Use the sandbox only for multi-step exploration scripts when tools are not enough.
4. Never attempt writes, updates, deletes, or DDL.
5. Minimize PII in tool outputs — return ids and the fields needed to answer.

## TODO

Replace the placeholder files under `agent/sandbox/workspace/db/` with real
collection/table maps from Trooper's Mongoose models and MSSQL schema.
