# Trooper DB notes (sandbox seed)

These files are copied into every sandbox session at `/workspace/db/`.
Load the `database-schema` skill before querying.

## Layout

| Path | Contents |
|------|----------|
| `mssql/OVERVIEW.md` | Core tables, join graph, columns |
| `mssql/ENUMS.md` | Status / platform / source code maps |
| `mssql/SHOP-PERFORMANCE.md` | Shop metrics + Bol / Zooplus recipes |
| `mongo/OVERVIEW.md` | Crowdselling Mongo collections |

## Sources

Curated from:

- `~/Documents/Trooper/db-chat` (query scripts + TS enum mirrors)
- `~/Documents/Trooper/trooper-backend-project` (C# EF enums / models)
- `~/Documents/Trooper/crowdselling-api` (Mongoose models)

Last sync: 2026-08-10.

## Rules of thumb

1. Discover columns with `INFORMATION_SCHEMA` if unsure — never invent names.
2. Always `TOP (n)` + date/shop filters on `Transactions` / `TroopRequests`.
3. Prefer typed tools (`query_mssql_readonly` / `query_mongo_readonly`) when sandbox has `"node": false`.
4. Minimize PII in outputs (emails, bank accounts, VAT).
