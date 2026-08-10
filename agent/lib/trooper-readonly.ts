/**
 * Read-only clients for Trooper product databases.
 *
 * Prefer querying through tools that run in the app runtime, or through
 * curated scripts in the sandbox. Never expose write credentials here.
 *
 * Implementation deferred — see plan.md.
 */

export type ReadonlyQueryResult = {
  rows: unknown[];
  rowCount: number;
  truncated: boolean;
};

export async function queryMongoReadonly(
  _args: { collection: string; filterJson: string; limit: number },
): Promise<ReadonlyQueryResult> {
  throw new Error("trooper-readonly mongo: not implemented — see plan.md");
}

export async function queryMssqlReadonly(
  _args: { sql: string; limit: number },
): Promise<ReadonlyQueryResult> {
  throw new Error("trooper-readonly mssql: not implemented — see plan.md");
}
