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
2. Prefer the typed `query_mongo_readonly` / `query_mssql_readonly` tools for
   lookups and exploration. These run in the app runtime and work even when the
   sandbox has no Node (local just-bash fallback).
3. Check `/workspace/scripts/.sandbox-capabilities.json` before relying on
   sandbox scripts:
   - If `"node": false`, **do not** run `node ...` scripts. Discover schema via
     tools instead, e.g. MSSQL:
     `SELECT TOP(50) TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES`
     and column descriptions from `INFORMATION_SCHEMA.COLUMNS`.
   - If `"node": true`, you may use sandbox scripts under `/workspace/scripts/`
     (see `README.md` there) for aggregations and multi-step research.
4. Never attempt writes, updates, deletes, or DDL — access is read-only.
5. Minimize PII in tool outputs — return ids and the fields needed to answer.
6. Verify table/collection names with discovery queries before guessing.

## TODO

Replace the placeholder files under `agent/sandbox/workspace/db/` with real
collection/table maps from Trooper's Mongoose models and MSSQL schema.
