// Read-only smoke test for Trooper DB connections.
// Run: node --env-file=.env scripts/smoke-db.mjs
import { MongoClient } from "mongodb";
import mssql from "mssql";

const results = { mongo: null, mssql: null };

try {
  const client = new MongoClient(process.env.TROOPER_MONGODB_URI, {
    readPreference: "secondaryPreferred",
    serverSelectionTimeoutMS: 10_000,
  });
  await client.connect();
  const { databases } = await client.db().admin().listDatabases();
  results.mongo = { ok: true, databases: databases.map((d) => d.name) };
  await client.close();
} catch (error) {
  results.mongo = { ok: false, error: error.message };
}

try {
  const pool = await new mssql.ConnectionPool({
    server: process.env.TROOPER_MSSQL_SERVER,
    database: process.env.TROOPER_MSSQL_DATABASE,
    user: process.env.TROOPER_MSSQL_USER,
    password: process.env.TROOPER_MSSQL_PASSWORD,
    connectionTimeout: 10_000,
    requestTimeout: 15_000,
    options: { encrypt: true, readOnlyIntent: true },
  }).connect();
  const r = await pool
    .request()
    .query("SELECT DB_NAME() AS db, COUNT(*) AS tableCount FROM INFORMATION_SCHEMA.TABLES");
  results.mssql = { ok: true, ...r.recordset[0] };
  await pool.close();
} catch (error) {
  results.mssql = { ok: false, error: error.message };
}

console.log(JSON.stringify(results, null, 2));
