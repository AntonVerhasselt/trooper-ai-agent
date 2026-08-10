import { defineTool } from "eve/tools";
import { z } from "zod";
import { queryMongoReadonly } from "../lib/trooper-readonly";

export default defineTool({
  description:
    "Run a read-only filter against a Trooper MongoDB collection. Use after loading the database-schema skill.",
  inputSchema: z.object({
    collection: z.string().min(1),
    filterJson: z
      .string()
      .describe("JSON object filter, e.g. {\"email\":\"a@b.com\"}"),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  async execute({ collection, filterJson, limit }) {
    return queryMongoReadonly({
      collection,
      filterJson,
      limit: limit ?? 20,
    });
  },
});
