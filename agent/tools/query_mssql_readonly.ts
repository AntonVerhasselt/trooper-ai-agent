import { defineTool } from "eve/tools";
import { z } from "zod";
import { queryMssqlReadonly } from "../lib/trooper-readonly";

export default defineTool({
  description:
    "Run a read-only SELECT against Trooper MSSQL. Rejects non-SELECT. Always use TOP(n) and a tight WHERE (shop/date) — large unfiltered scans time out. Discover columns via INFORMATION_SCHEMA before selecting. Results are also capped by `limit`.",
  inputSchema: z.object({
    sql: z
      .string()
      .min(1)
      .describe(
        "Single SELECT/WITH...SELECT. Use TOP(n); avoid SELECT * on large tables.",
      ),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  async execute({ sql, limit }) {
    return queryMssqlReadonly({ sql, limit: limit ?? 50 });
  },
});
