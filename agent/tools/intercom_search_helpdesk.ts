import { defineTool } from "eve/tools";
import { z } from "zod";

export default defineTool({
  description:
    "Search the Trooper Intercom helpdesk / articles for relevant support content.",
  inputSchema: z.object({
    query: z.string().min(1),
    limit: z.number().int().min(1).max(20).optional(),
  }),
  async execute({ query, limit }) {
    // TODO: call Intercom Articles / Help Center API
    return {
      query,
      limit: limit ?? 5,
      results: [],
      note: "not implemented — see plan.md",
    };
  },
});
