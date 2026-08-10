/**
 * Maps eve session ids ↔ Intercom conversation ids (and related metadata).
 *
 * Uses a dedicated Mongo database — not the Trooper product DB.
 * Implementation deferred — see plan.md.
 */
import type { ObjectId } from "mongodb";

export type SessionLink = {
  _id?: ObjectId;
  eveSessionId: string;
  intercomConversationId: string;
  slackThreadKey?: string;
  createdAt: Date;
  updatedAt: Date;
  metadata?: Record<string, string>;
};

export async function upsertSessionLink(
  _link: Omit<SessionLink, "_id" | "createdAt" | "updatedAt">,
): Promise<SessionLink> {
  throw new Error("session-store: not implemented — see plan.md");
}

export async function findByIntercomConversationId(
  _conversationId: string,
): Promise<SessionLink | null> {
  throw new Error("session-store: not implemented — see plan.md");
}

export async function findByEveSessionId(
  _sessionId: string,
): Promise<SessionLink | null> {
  throw new Error("session-store: not implemented — see plan.md");
}
