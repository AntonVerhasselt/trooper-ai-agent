/**
 * Read-only clients for Trooper product databases (Mongo + MSSQL).
 *
 * Safety model:
 * - Credentials must be read-only at the database level (defense in depth).
 * - Mongo: only `find` with a JSON filter; server-side JS operators rejected.
 * - MSSQL: single SELECT/CTE statement only; result rows capped client-side.
 * - Both: query timeouts and hard row limits.
 */
import { MongoClient, type Document, type Sort } from "mongodb";
import mssql from "mssql";

export type ReadonlyQueryResult = {
  rows: unknown[];
  rowCount: number;
  truncated: boolean;
};

const MONGO_QUERY_TIMEOUT_MS = 15_000;
const MSSQL_QUERY_TIMEOUT_MS = 60_000;
const MONGO_MAX_LIMIT = 50;
const MSSQL_MAX_LIMIT = 200;

/** Normalize one cell so eve's tool layer can JSON-serialize the result. */
function cellToJson(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }
  if (typeof Buffer !== "undefined" && Buffer.isBuffer(value)) {
    return value.toString("base64");
  }
  if (typeof value === "object") {
    // Date or date-like (tedious sometimes uses a non-instanceof Date).
    if (
      typeof (value as Date).toISOString === "function" &&
      typeof (value as Date).getTime === "function"
    ) {
      const ms = (value as Date).getTime();
      if (!Number.isNaN(ms)) return (value as Date).toISOString();
    }
    if (Array.isArray(value)) return value.map(cellToJson);
    // Decimal / UniqueIdentifier / other driver objects → string if useful.
    if (typeof (value as { toString?: unknown }).toString === "function") {
      const asString = String(value);
      if (asString !== "[object Object]") return asString;
    }
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>,
    )) {
      out[key] = cellToJson(nested);
    }
    return out;
  }
  return String(value);
}

function rowsToJson(rows: unknown[]): unknown[] {
  return rows.map((row) => {
    if (row === null || typeof row !== "object") return cellToJson(row);
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(row as Record<string, unknown>)) {
      out[key] = cellToJson((row as Record<string, unknown>)[key]);
    }
    return out;
  });
}

// ---------------------------------------------------------------------------
// Mongo
// ---------------------------------------------------------------------------

let mongoClient: MongoClient | null = null;

async function getTrooperMongo(): Promise<MongoClient> {
  const uri = process.env.TROOPER_MONGODB_URI;
  if (!uri) {
    throw new Error("TROOPER_MONGODB_URI is not set");
  }
  if (!mongoClient) {
    mongoClient = new MongoClient(uri, {
      readPreference: "secondaryPreferred",
      serverSelectionTimeoutMS: 10_000,
    });
    await mongoClient.connect();
  }
  return mongoClient;
}

/** Operators that execute server-side JavaScript — never allowed. */
const FORBIDDEN_MONGO_OPERATORS = ["$where", "$function", "$accumulator"];

function assertSafeMongoValue(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertSafeMongoValue(item, `${path}[${i}]`));
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (FORBIDDEN_MONGO_OPERATORS.includes(key)) {
        throw new Error(`Mongo operator ${key} is not allowed (at ${path})`);
      }
      assertSafeMongoValue(nested, `${path}.${key}`);
    }
  }
}

function parseJsonObject(json: string, label: string): Document {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    throw new Error(
      `${label} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${label} must be a JSON object`);
  }
  return parsed as Document;
}

export async function queryMongoReadonly(args: {
  collection: string;
  filterJson: string;
  limit: number;
  db?: string;
  projectionJson?: string;
  sortJson?: string;
}): Promise<ReadonlyQueryResult> {
  const dbName = args.db ?? process.env.TROOPER_MONGODB_DB;
  if (!dbName) {
    throw new Error(
      "No Mongo database specified — pass `db` or set TROOPER_MONGODB_DB",
    );
  }

  const filter = parseJsonObject(args.filterJson, "filterJson");
  assertSafeMongoValue(filter);

  const projection = args.projectionJson
    ? parseJsonObject(args.projectionJson, "projectionJson")
    : undefined;
  const sort = args.sortJson
    ? (parseJsonObject(args.sortJson, "sortJson") as Sort)
    : undefined;

  const limit = Math.min(Math.max(args.limit, 1), MONGO_MAX_LIMIT);

  const client = await getTrooperMongo();
  let cursor = client
    .db(dbName)
    .collection(args.collection)
    .find(filter, { projection, maxTimeMS: MONGO_QUERY_TIMEOUT_MS })
    // Fetch one extra row to detect truncation.
    .limit(limit + 1);
  if (sort) {
    cursor = cursor.sort(sort);
  }

  const docs = await cursor.toArray();
  const truncated = docs.length > limit;
  const rows = truncated ? docs.slice(0, limit) : docs;
  return {
    rows: rowsToJson(rows),
    rowCount: rows.length,
    truncated,
  };
}

// ---------------------------------------------------------------------------
// MSSQL
// ---------------------------------------------------------------------------

let mssqlPool: Promise<mssql.ConnectionPool> | null = null;

function getMssqlConfig(): mssql.config {
  const server = process.env.TROOPER_MSSQL_SERVER;
  const database = process.env.TROOPER_MSSQL_DATABASE;
  const user = process.env.TROOPER_MSSQL_USER;
  const password = process.env.TROOPER_MSSQL_PASSWORD;
  if (!server || !database || !user || !password) {
    throw new Error(
      "TROOPER_MSSQL_SERVER / TROOPER_MSSQL_DATABASE / TROOPER_MSSQL_USER / TROOPER_MSSQL_PASSWORD must all be set",
    );
  }
  return {
    server,
    database,
    user,
    password,
    port: process.env.TROOPER_MSSQL_PORT
      ? Number(process.env.TROOPER_MSSQL_PORT)
      : 1433,
    connectionTimeout: 15_000,
    requestTimeout: MSSQL_QUERY_TIMEOUT_MS,
    options: {
      encrypt: true,
      // Avoid ApplicationIntent=ReadOnly — on some Azure setups it routes
      // poorly / hangs; DB user is already read-only.
      readOnlyIntent: false,
    },
    pool: { max: 2, min: 0, idleTimeoutMillis: 30_000 },
  };
}

async function getTrooperMssql(): Promise<mssql.ConnectionPool> {
  if (!mssqlPool) {
    const pool = new mssql.ConnectionPool(getMssqlConfig());
    mssqlPool = pool.connect().catch((error: unknown) => {
      // Allow retry on next call instead of caching a dead pool.
      mssqlPool = null;
      throw error;
    });
  }
  return mssqlPool;
}

/** Drop a poisoned pool after cancel/timeout so the next call reconnects. */
async function resetTrooperMssql(): Promise<void> {
  const pending = mssqlPool;
  mssqlPool = null;
  if (!pending) return;
  try {
    const pool = await pending;
    await pool.close();
  } catch {
    // ignore close errors
  }
}

/**
 * Inject TOP (n) into a simple SELECT so the server stops early.
 * Leaves statements that already have TOP, and WITH/CTE queries, alone.
 */
function ensureSelectTop(sql: string, limit: number): string {
  const scan = sqlScanText(sql);
  if (/\bTOP\s*\(/i.test(scan) || /\bTOP\s+\d+/i.test(scan)) {
    return sql;
  }
  if (!/^\s*select\b/i.test(sql)) {
    return sql; // WITH ... SELECT — caller should add TOP themselves
  }
  return sql.replace(
    /^(\s*select\s+)(distinct\s+)?/i,
    (_m, selectKw: string, distinctKw = "") =>
      `${selectKw}${distinctKw}TOP (${limit}) `,
  );
}

/**
 * Produce a "scan text" for structural validation: comments and the contents
 * of string literals / quoted identifiers are blanked out (replaced with
 * spaces), while all structural characters are preserved at their positions.
 *
 * This is T-SQL-aware: it honors '...' literals ('' escape), "..." and [...]
 * quoted identifiers (]] escape), -- line comments, and nested block comments.
 * A naive regex strip is exploitable — e.g. in `SELECT '--'; DELETE FROM x`
 * the `--` inside the literal would swallow the DELETE from validation while
 * the server still executes it.
 */
function sqlScanText(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = i + 1 < n ? sql[i + 1] : "";

    if (ch === "-" && next === "-") {
      // Line comment
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
    } else if (ch === "/" && next === "*") {
      // Block comment (T-SQL block comments nest)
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
      // String literal, '' escapes a quote
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i++;
          closed = true;
          break;
        } else {
          i++;
        }
      }
      if (!closed) throw new Error("Unterminated string literal");
      out += "''";
    } else if (ch === '"') {
      // Quoted identifier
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
      // Bracketed identifier, ]] escapes a bracket
      i++;
      let closed = false;
      while (i < n) {
        if (sql[i] === "]" && sql[i + 1] === "]") {
          i += 2;
        } else if (sql[i] === "]") {
          i++;
          closed = true;
          break;
        } else {
          i++;
        }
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

const FORBIDDEN_SQL_PATTERN =
  /\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|exec|execute|sp_executesql|backup|restore|into|openrowset|opendatasource|openquery|dbcc|shutdown|kill|waitfor)\b/i;

export function assertSelectOnly(sql: string): void {
  const scan = sqlScanText(sql).trim();
  if (!scan) {
    throw new Error("SQL statement is empty");
  }

  // Single statement only: allow one optional trailing semicolon.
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
      `Statement contains forbidden keyword "${forbidden[0]}" — read-only SELECT queries only`,
    );
  }
}

export async function queryMssqlReadonly(args: {
  sql: string;
  limit: number;
}): Promise<ReadonlyQueryResult> {
  assertSelectOnly(args.sql);

  const limit = Math.min(Math.max(args.limit, 1), MSSQL_MAX_LIMIT);
  // Fetch one extra row (when we inject TOP) to detect truncation.
  const sql = ensureSelectTop(args.sql, limit + 1);
  const pool = await getTrooperMssql();

  // Non-streaming query: stream+cancel was poisoning the connection pool and
  // causing every subsequent request to hit the 15s/60s timeout.
  try {
    const result = await pool.request().query(sql);
    const records: unknown[] = result.recordset ?? [];
    const truncated = records.length > limit;
    const rows = truncated ? records.slice(0, limit) : records;
    return {
      rows: rowsToJson(rows),
      rowCount: rows.length,
      truncated,
    };
  } catch (error) {
    await resetTrooperMssql();
    throw error;
  }
}
