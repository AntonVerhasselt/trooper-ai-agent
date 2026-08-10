---
description: Use when investigating Trooper data in MongoDB/Mongoose or MSSQL — schema maps, relationships, and safe query patterns.
---

# Trooper database schema

Load this skill before querying Trooper databases.

## Sources of truth

Read these sandbox files first (under `/workspace/db/`):

| File | When |
|------|------|
| `README.md` | Start here |
| `mssql/OVERVIEW.md` | Tables, joins, columns |
| `mssql/ENUMS.md` | Status / platform / source codes |
| `mssql/SHOP-PERFORMANCE.md` | Shop metrics, Bol recipes |
| `mongo/OVERVIEW.md` | Crowdselling collections |

## Rules

1. Read the relevant notes above before querying.
2. Prefer `query_mongo_readonly` / `query_mssql_readonly` tools.
3. Check `/workspace/scripts/.sandbox-capabilities.json` before `node` scripts:
   - `"node": false` → use typed tools only.
   - `"node": true` → sandbox scripts under `/workspace/scripts/` are OK.
4. Never attempt writes, updates, deletes, or DDL.
5. Minimize PII in outputs.
6. Verify names via `INFORMATION_SCHEMA` / collection listing if unsure.
7. MSSQL hygiene:
   - Always `TOP (n)` + shop/date filters on large tables.
   - Never `SELECT *` on `Transactions` / `TroopRequests`.
   - Shop path: `Transactions → TroopRequests → Campaigns → Shops`.
   - Non-rejected performance: `Status <> 2` (Rejected = 2).
   - Bol: `MarketingPlatform = 8` (see `ENUMS.md`).
   - State whether you used `RegistrationDateTime` (sales) or
     `TroopRequests.CreateDateTime` (traffic).
