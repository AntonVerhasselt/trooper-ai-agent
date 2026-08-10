/**
 * Shared read-only DB helpers for sandbox research scripts.
 *
 * Connection settings are injected per session at /workspace/db/.env by the
 * agent runtime. Credentials are read-only at the database level, but scripts
 * must still never attempt writes, updates, deletes, or DDL.
 *
 * Usage from an ad-hoc script:
 *   import { mongoDb, mssqlQuery, closeAll } from "/workspace/scripts/lib/db.mjs";
 */
import { readFileSync } from "node:fs";
import { MongoClient } from "mongodb";
import mssql from "mssql";

const ENV_PATH = process.env.DB_ENV_PATH ?? "/workspace/db/.env";

function loadEnv() {
  const env = {};
  let raw;
  try {
    raw = readFileSync(ENV_PATH, "utf8");
  } catch {
    throw new Error(
      `${ENV_PATH} not found — DB connection settings were not injected into this session`,
    );
  }
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    let value = trimmed.slice(eq + 1);
    // Strip surrounding quotes (values may be quoted to protect # and $).
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    env[trimmed.slice(0, eq)] = value;
  }
  return env;
}

const env = loadEnv();

// ---------------------------------------------------------------------------
// Mongo
// ---------------------------------------------------------------------------

let mongoClient = null;

export async function getMongoClient() {
  if (!env.TROOPER_MONGODB_URI) {
    throw new Error("TROOPER_MONGODB_URI missing from /workspace/db/.env");
  }
  if (!mongoClient) {
    mongoClient = new MongoClient(env.TROOPER_MONGODB_URI, {
      readPreference: "secondaryPreferred",
      serverSelectionTimeoutMS: 10_000,
    });
    await mongoClient.connect();
  }
  return mongoClient;
}

/** Get a Db handle. Defaults to TROOPER_MONGODB_DB when no name is given. */
export async function mongoDb(name) {
  const client = await getMongoClient();
  const dbName = name ?? env.TROOPER_MONGODB_DB;
  if (!dbName) {
    throw new Error("Pass a db name or set TROOPER_MONGODB_DB");
  }
  return client.db(dbName);
}

// ---------------------------------------------------------------------------
// MSSQL
// ---------------------------------------------------------------------------

let mssqlPool = null;

export async function getMssqlPool() {
  if (!env.TROOPER_MSSQL_SERVER) {
    throw new Error("TROOPER_MSSQL_* settings missing from /workspace/db/.env");
  }
  if (!mssqlPool) {
    const pool = new mssql.ConnectionPool({
      server: env.TROOPER_MSSQL_SERVER,
      database: env.TROOPER_MSSQL_DATABASE,
      user: env.TROOPER_MSSQL_USER,
      password: env.TROOPER_MSSQL_PASSWORD,
      port: env.TROOPER_MSSQL_PORT ? Number(env.TROOPER_MSSQL_PORT) : 1433,
      connectionTimeout: 10_000,
      requestTimeout: 30_000,
      options: { encrypt: true, readOnlyIntent: true },
      pool: { max: 2, min: 0 },
    });
    mssqlPool = pool.connect().catch((error) => {
      mssqlPool = null;
      throw error;
    });
  }
  return mssqlPool;
}

const FORBIDDEN_SQL_PATTERN =
  /\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|exec|execute|sp_executesql|backup|restore|into|openrowset|opendatasource|openquery|dbcc|shutdown|kill|waitfor)\b/i;

/**
 * Blank out comments and the contents of string literals / quoted identifiers
 * so structural checks can't be bypassed (e.g. `SELECT '--'; DELETE FROM x`).
 * T-SQL-aware: '' escapes, [..] and ".." identifiers, nested block comments.
 */
function sqlScanText(sql) {
  let out = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = i + 1 < n ? sql[i + 1] : "";
    if (ch === "-" && next === "-") {
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
    } else if (ch === "/" && next === "*") {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql[i] === "/" && sql[i + 1] === "*") {
          depth++;
          i += 2;
        } else if (sql[i] === "*" && sql[i + 1] === "/") {
          depth--;
          i += 2;
        } else {
          i++;
        }
      }
      if (depth > 0) throw new Error("Unterminated block comment");
      out += " ";
    } else if (ch === "'") {
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") i += 2;
        else if (sql[i] === "'") {
          i++;
          closed = true;
          break;
        } else i++;
      }
      if (!closed) throw new Error("Unterminated string literal");
      out += "''";
    } else if (ch === '"') {
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === '"') {
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) throw new Error("Unterminated quoted identifier");
      out += '""';
    } else if (ch === "[") {
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === "]" && sql[i + 1] === "]") i += 2;
        else if (sql[i] === "]") {
          i++;
          closed = true;
          break;
        } else i++;
      }
      if (!closed) throw new Error("Unterminated bracketed identifier");
      out += "[]";
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

export function assertSelectOnly(sql) {
  const scan = sqlScanText(sql).trim();
  if (!scan) throw new Error("SQL statement is empty");
  const withoutTrailing = scan.replace(/;\s*$/, "");
  if (withoutTrailing.includes(";")) {
    throw new Error("Only a single SQL statement is allowed");
  }
  if (!/^\s*(select|with)\b/i.test(withoutTrailing)) {
    throw new Error("Only SELECT (or WITH ... SELECT) statements are allowed");
  }
  const forbidden = withoutTrailing.match(FORBIDDEN_SQL_PATTERN);
  if (forbidden) {
    throw new Error(
      `Statement contains forbidden keyword "${forbidden[0]}" — read-only SELECT only`,
    );
  }
}

/** Run a single read-only SELECT and return the recordset. */
export async function mssqlQuery(sql) {
  assertSelectOnly(sql);
  const pool = await getMssqlPool();
  const result = await pool.request().query(sql);
  return result.recordset ?? [];
}

// ---------------------------------------------------------------------------

/** Close all open connections. Call at the end of every script. */
export async function closeAll() {
  const tasks = [];
  if (mongoClient) tasks.push(mongoClient.close());
  if (mssqlPool) tasks.push(mssqlPool.then((pool) => pool.close()));
  mongoClient = null;
  mssqlPool = null;
  await Promise.allSettled(tasks);
}
