# DB research scripts

Read-only helpers for querying Trooper MongoDB and MSSQL from the sandbox.
Dependencies (`mongodb`, `mssql`) are installed at template build time when the
sandbox backend has Node/npm (Docker, microsandbox, Vercel Sandbox). Connection
settings are injected per session at `/workspace/db/.env`.

**Local just-bash fallback:** if `/workspace/scripts/.sandbox-capabilities.json`
says `"node": false`, these scripts cannot run. Use the typed
`query_mongo_readonly` / `query_mssql_readonly` tools instead. To enable
sandbox scripts locally, install Docker Desktop and restart `eve dev`.

All access is read-only: the credentials are read-only at the database level,
and the helpers reject writes. Never attempt inserts, updates, deletes, or DDL.

## Ready-made scripts

Run from `/workspace/scripts`:

```bash
# Mongo
node mongo-collections.mjs                    # list databases
node mongo-collections.mjs --db <name>        # collections + sample fields
node mongo-find.mjs <collection> '<filter-json>' [--db name] [--limit n] [--project json] [--sort json]
node mongo-aggregate.mjs <collection> '<pipeline-json>' [--db name] [--limit n]

# MSSQL
node mssql-tables.mjs                         # list tables and views
node mssql-tables.mjs <schema.table>          # describe columns
node mssql-query.mjs 'SELECT TOP(10) * FROM dbo.SomeTable'
```

## Ad-hoc scripts

For multi-step research (joining Mongo and MSSQL data, iterating over ids,
computing stats), write a script that imports the shared helper:

```js
// /workspace/scripts/research/example.mjs
import { mongoDb, mssqlQuery, closeAll } from "/workspace/scripts/lib/db.mjs";

const db = await mongoDb(); // or mongoDb("someOtherDb")
const users = await db.collection("users").find({ plan: "pro" }).limit(20).toArray();

const rows = await mssqlQuery("SELECT TOP(20) * FROM dbo.Orders ORDER BY CreatedAt DESC");

console.log(JSON.stringify({ users: users.length, rows: rows.length }, null, 2));
await closeAll(); // always close connections so the script exits
```

Run it with `node /workspace/scripts/research/example.mjs`. Put reusable
scripts under `research/` so they can be re-run later in the session.

Helper API (`lib/db.mjs`): `mongoDb(name?)`, `getMongoClient()`,
`mssqlQuery(sql)` (single SELECT only), `assertSelectOnly(sql)`, `closeAll()`.
