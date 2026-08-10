#!/usr/bin/env node
/**
 * Read-only Mongo find.
 *
 * Usage:
 *   node mongo-find.mjs <collection> '<filter-json>' [options]
 * Options:
 *   --db <name>            database (default: TROOPER_MONGODB_DB)
 *   --limit <n>            max docs (default 20, max 200)
 *   --project '<json>'     projection
 *   --sort '<json>'        sort spec
 *
 * Example:
 *   node mongo-find.mjs users '{"email":"a@b.com"}' --project '{"email":1}' --limit 5
 */
import { mongoDb, closeAll } from "./lib/db.mjs";

function parseArgs(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      options[argv[i].slice(2)] = argv[++i];
    } else {
      positional.push(argv[i]);
    }
  }
  return { positional, options };
}

const { positional, options } = parseArgs(process.argv.slice(2));
const [collection, filterJson = "{}"] = positional;
if (!collection) {
  console.error("Usage: node mongo-find.mjs <collection> '<filter-json>' [--db name] [--limit n] [--project json] [--sort json]");
  process.exit(1);
}

const limit = Math.min(Number(options.limit ?? 20), 200);
const db = await mongoDb(options.db);
let cursor = db
  .collection(collection)
  .find(JSON.parse(filterJson), {
    projection: options.project ? JSON.parse(options.project) : undefined,
    maxTimeMS: 30_000,
  })
  .limit(limit);
if (options.sort) cursor = cursor.sort(JSON.parse(options.sort));

const docs = await cursor.toArray();
console.log(JSON.stringify(docs, null, 2));
console.error(`-- ${docs.length} document(s)`);
await closeAll();
