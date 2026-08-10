/**
 * Agent-owned Mongo client (session links, agent state extras).
 * Separate from Trooper product database credentials.
 */
import { MongoClient, type Db } from "mongodb";

let client: MongoClient | null = null;

export async function getAgentDb(): Promise<Db> {
  const uri = process.env.AGENT_MONGODB_URI;
  if (!uri) {
    throw new Error("AGENT_MONGODB_URI is not set");
  }

  if (!client) {
    client = new MongoClient(uri);
    await client.connect();
  }

  return client.db(process.env.AGENT_MONGODB_DB ?? "trooper-ai-agent");
}
