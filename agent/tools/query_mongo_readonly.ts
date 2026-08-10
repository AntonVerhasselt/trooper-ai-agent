import { defineTool } from "eve/tools";
import { z } from "zod";
import { queryMongoReadonly } from "../lib/trooper-readonly";

export default defineTool({
  description:
    "Run a read-only find() against a Trooper MongoDB collection. Use after loading the database-schema skill. For multi-step exploration (aggregations, joins across collections), use the sandbox scripts under /workspace/scripts instead.",
  inputSchema: z.object({
    collection: z.string().min(1),
    filterJson: z
      .string()
      .describe('JSON object filter, e.g. {"email":"a@b.com"}'),
    db: z
      .string()
      .optional()
      .describe("Database name; defaults to TROOPER_MONGODB_DB"),
    projectionJson: z
      .string()
      .optional()
      .describe('JSON projection, e.g. {"email":1,"createdAt":1}'),
    sortJson: z
      .string()
      .optional()
      .describe('JSON sort spec, e.g. {"createdAt":-1}'),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  async execute({ collection, filterJson, db, projectionJson, sortJson, limit }) {
    return queryMongoReadonly({
      collection,
      filterJson,
      db,
      projectionJson,
      sortJson,
      limit: limit ?? 20,
    });
  },
});
