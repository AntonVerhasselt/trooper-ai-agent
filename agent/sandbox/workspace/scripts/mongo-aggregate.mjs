#!/usr/bin/env node
/**
 * Read-only Mongo aggregation.
 *
 * Usage:
 *   node mongo-aggregate.mjs <collection> '<pipeline-json-array>' [--db name] [--limit n]
 *
 * Example:
 *   node mongo-aggregate.mjs orders '[{"$match":{"status":"open"}},{"$group":{"_id":"$userId","n":{"$sum":1}}}]'
 *
 * Write stages ($out, $merge) and server-side JS are rejected.
 */
import { mongoDb, closeAll } from "./lib/db.mjs";

const FORBIDDEN = ["$out", "$merge", "$where", "$function", "$accumulator"];

function assertSafe(value, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((item, i) => assertSafe(item, `${path}[${i}]`));
  } else if (value !== null && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (FORBIDDEN.includes(key)) {
        throw new Error(`Stage/operator ${key} is not allowed (at ${path})`);
      }
      assertSafe(nested, `${path}.${key}`);
    }
  }
}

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
const [collection, pipelineJson] = positional;
if (!collection || !pipelineJson) {
  console.error("Usage: node mongo-aggregate.mjs <collection> '<pipeline-json-array>' [--db name] [--limit n]");
  process.exit(1);
}

const pipeline = JSON.parse(pipelineJson);
if (!Array.isArray(pipeline)) {
  throw new Error("Pipeline must be a JSON array of stages");
}
assertSafe(pipeline);

const limit = Math.min(Number(options.limit ?? 50), 500);
pipeline.push({ $limit: limit });

const db = await mongoDb(options.db);
const docs = await db
  .collection(collection)
  .aggregate(pipeline, { maxTimeMS: 30_000 })
  .toArray();
console.log(JSON.stringify(docs, null, 2));
console.error(`-- ${docs.length} document(s)`);
await closeAll();
