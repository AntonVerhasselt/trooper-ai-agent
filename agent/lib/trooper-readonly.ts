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

const QUERY_TIMEOUT_MS = 15_000;
const MONGO_MAX_LIMIT = 50;
const MSSQL_MAX_LIMIT = 200;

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
    .find(filter, { projection, maxTimeMS: QUERY_TIMEOUT_MS })
    // Fetch one extra row to detect truncation.
    .limit(limit + 1);
  if (sort) {
    cursor = cursor.sort(sort);
  }

  const docs = await cursor.toArray();
  const truncated = docs.length > limit;
  const rows = truncated ? docs.slice(0, limit) : docs;
  return { rows, rowCount: rows.length, truncated };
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
    connectionTimeout: 10_000,
    requestTimeout: QUERY_TIMEOUT_MS,
    options: {
      encrypt: true,
      // Route to a read replica when the server supports it.
      readOnlyIntent: true,
    },
    pool: { max: 4, min: 0, idleTimeoutMillis: 30_000 },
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
  const pool = await getTrooperMssql();

  // Stream rows and cancel the request once the cap is reached, so a
  // SELECT without TOP(n) never materializes a huge result set in memory.
  return new Promise<ReadonlyQueryResult>((resolve, reject) => {
    const request = pool.request();
    request.stream = true;

    const rows: unknown[] = [];
    let truncated = false;
    let settled = false;

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (error && !truncated) {
        reject(error);
      } else {
        resolve({ rows, rowCount: rows.length, truncated });
      }
    };

    request.on("row", (row: unknown) => {
      if (rows.length < limit) {
        rows.push(row);
      } else {
        truncated = true;
        request.cancel(); // triggers `done` (or a cancel error we ignore)
      }
    });
    request.on("error", (error: Error) => finish(error));
    request.on("done", () => finish());

    request.query(args.sql);
  });
}
