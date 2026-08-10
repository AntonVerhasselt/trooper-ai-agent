import { defineTool } from "eve/tools";
import { z } from "zod";
import { queryMssqlReadonly } from "../lib/trooper-readonly";

export default defineTool({
  description:
    "Run a read-only SELECT against Trooper MSSQL. Rejects non-SELECT statements. Use after loading the database-schema skill. Prefer TOP(n) in your query; results are additionally capped by `limit`.",
  inputSchema: z.object({
    sql: z.string().min(1).describe("A single SELECT (or WITH ... SELECT) statement"),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  async execute({ sql, limit }) {
    return queryMssqlReadonly({ sql, limit: limit ?? 50 });
  },
});
