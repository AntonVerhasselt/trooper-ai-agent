#!/usr/bin/env node
/**
 * List databases, or collections in a database (with a sample doc's keys).
 *
 * Usage:
 *   node mongo-collections.mjs                 # list databases
 *   node mongo-collections.mjs --db <name>     # list collections + field names
 */
import { getMongoClient, mongoDb, closeAll } from "./lib/db.mjs";

const dbFlag = process.argv.indexOf("--db");
const dbName = dbFlag !== -1 ? process.argv[dbFlag + 1] : undefined;

if (!dbName) {
  const client = await getMongoClient();
  const { databases } = await client.db().admin().listDatabases();
  console.log(JSON.stringify(databases, null, 2));
} else {
  const db = await mongoDb(dbName);
  const collections = await db.listCollections().toArray();
  const out = [];
  for (const coll of collections) {
    // Read-only users typically can't read system.* collections.
    if (coll.name.startsWith("system.")) continue;
    try {
      const sample = await db.collection(coll.name).findOne(
        {},
        { maxTimeMS: 10_000 },
      );
      out.push({
        name: coll.name,
        sampleFields: sample ? Object.keys(sample) : [],
      });
    } catch (error) {
      out.push({ name: coll.name, error: error.message });
    }
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  console.log(JSON.stringify(out, null, 2));
}
await closeAll();
