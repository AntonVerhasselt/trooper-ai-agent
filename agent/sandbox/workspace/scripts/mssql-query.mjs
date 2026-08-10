#!/usr/bin/env node
/**
 * Read-only MSSQL query (single SELECT / WITH...SELECT statement).
 *
 * Usage:
 *   node mssql-query.mjs 'SELECT TOP(10) * FROM dbo.Users'
 */
import { mssqlQuery, closeAll } from "./lib/db.mjs";

const sql = process.argv[2];
if (!sql) {
  console.error("Usage: node mssql-query.mjs '<select statement>'");
  process.exit(1);
}

const rows = await mssqlQuery(sql);
console.log(JSON.stringify(rows, null, 2));
console.error(`-- ${rows.length} row(s)`);
await closeAll();
