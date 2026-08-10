import { defineTool } from "eve/tools";
import { always } from "eve/tools/approval";
import { z } from "zod";

export default defineTool({
  description:
    "Assign an Intercom conversation to a teammate or inbox. Requires human approval.",
  inputSchema: z.object({
    conversationId: z.string().min(1),
    assigneeId: z.string().min(1).optional(),
    teamId: z.string().min(1).optional(),
  }),
  approval: always(),
  async execute(input) {
    // TODO: call Intercom Conversations assign API
    return {
      ...input,
      status: "not_implemented",
      note: "not implemented — see plan.md",
    };
  },
});
