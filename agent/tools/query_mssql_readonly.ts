import { defineTool } from "eve/tools";
import { z } from "zod";
import { queryMssqlReadonly } from "../lib/trooper-readonly";

export default defineTool({
  description:
    "Run a read-only SELECT against Trooper MSSQL. Rejects non-SELECT statements. Use after loading the database-schema skill.",
  inputSchema: z.object({
    sql: z.string().min(1).describe("SELECT-only SQL"),
    limit: z.number().int().min(1).max(100).optional(),
  }),
  async execute({ sql, limit }) {
    return queryMssqlReadonly({ sql, limit: limit ?? 50 });
  },
});
