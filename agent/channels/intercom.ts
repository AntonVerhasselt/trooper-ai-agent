/**
 * Intercom webhook channel — triggers the agent from Intercom conversations.
 *
 * Continuation address = Intercom conversation id, so inbound events resume
 * the matching eve session. Session ↔ conversation mapping is also persisted
 * in Mongo (see agent/lib/session-store.ts) for lookups outside this channel.
 *
 * Implementation deferred — see plan.md.
 */
import { defineChannel, POST } from "eve/channels";

function intercomContinuationToken(conversationId: string): string {
  return conversationId;
}

export default defineChannel({
  routes: [
    POST("/webhook", async (request, { from }) => {
      // TODO: verify Intercom webhook signature before processing
      const payload = (await request.json()) as {
        topic?: string;
        data?: { item?: { id?: string | number } };
      };

      const conversationId = payload.data?.item?.id;
      if (conversationId === undefined || conversationId === null) {
        return new Response("missing conversation id", { status: 400 });
      }

      const address = intercomContinuationToken(String(conversationId));

      // TODO: map topic → prompt, persist session link in Mongo, then send.
      // For now acknowledge so the route exists during scaffolding.
      void from;
      void address;
      void payload.topic;

      return new Response("not implemented", { status: 501 });
    }),
  ],
});
