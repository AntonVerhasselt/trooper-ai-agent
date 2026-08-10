import { defineTool } from "eve/tools";
import { z } from "zod";

export default defineTool({
  description:
    "Add an internal note to an Intercom conversation. Notes are not visible to the customer.",
  inputSchema: z.object({
    conversationId: z.string().min(1),
    body: z.string().min(1),
  }),
  async execute({ conversationId, body }) {
    // TODO: call Intercom Conversations reply-as-note API
    return {
      conversationId,
      bodyPreview: body.slice(0, 120),
      status: "not_implemented",
      note: "not implemented — see plan.md",
    };
  },
});
