#!/usr/bin/env node
/**
 * List MSSQL tables/views, or describe one table's columns.
 *
 * Usage:
 *   node mssql-tables.mjs                     # list tables + views
 *   node mssql-tables.mjs <schema.table>      # columns of one table
 */
import { mssqlQuery, closeAll } from "./lib/db.mjs";

const target = process.argv[2];

if (!target) {
  const rows = await mssqlQuery(
    "SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_SCHEMA, TABLE_NAME",
  );
  console.log(JSON.stringify(rows, null, 2));
} else {
  const [schema, table] = target.includes(".")
    ? target.split(".", 2)
    : ["dbo", target];
  if (!/^[\w]+$/.test(schema) || !/^[\w]+$/.test(table)) {
    throw new Error("Invalid schema/table name");
  }
  const rows = await mssqlQuery(
    `SELECT COLUMN_NAME, DATA_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = '${schema}' AND TABLE_NAME = '${table}'
     ORDER BY ORDINAL_POSITION`,
  );
  console.log(JSON.stringify(rows, null, 2));
}
await closeAll();
