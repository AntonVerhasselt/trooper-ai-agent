import { defaultBackend, defineSandbox } from "eve/sandbox";

/**
 * Sandbox for DB research scripts — aligned with https://eve.dev/docs/sandbox
 *
 * Layout (folder form required for workspace seeding):
 *   agent/sandbox/sandbox.ts
 *   agent/sandbox/workspace/**  →  /workspace/**
 *
 * Lifecycle:
 * - bootstrap (template once): install npm deps when the backend has Node.
 * - onSession (per durable session): network policy + inject read-only DB env.
 *
 * Backend selection via defaultBackend():
 *   Vercel (when process.env.VERCEL) → Docker → microsandbox → just-bash
 *
 * On this machine today: no Docker + x86_64 (no microsandbox) → just-bash.
 * just-bash has no real binaries (no node/npm) and rejects setNetworkPolicy.
 * Typed query_*_readonly tools still work (app runtime). For sandbox scripts:
 * install Docker Desktop, or pin `backend: vercel()` to use hosted sandboxes
 * from local (requires Vercel login).
 *
 * Credentials: eve prefers firewall credential brokering so secrets never
 * enter the sandbox. Native Mongo/MSSQL drivers can't use HTTP header
 * transforms, so we write a read-only .env for script use — only when the
 * backend can actually run Node. Prefer the typed tools when possible.
 *
 * Network policy is applied via setNetworkPolicy after use(). Passing
 * networkPolicy into use() is preferred in the docs, but defaultBackend()'s
 * typed union collapses those opts to `never` across backends, so the live
 * handle API is the portable path. Domain allowlists work on vercel /
 * microsandbox; Docker only supports allow-all|deny-all; just-bash rejects.
 */

function dbEgressAllowlist(): string[] {
  const allow: string[] = [];
  if (process.env.TROOPER_MONGODB_URI) {
    // Atlas SRV resolves to shard hosts under mongodb.net.
    allow.push("*.mongodb.net");
  }
  if (process.env.TROOPER_MSSQL_SERVER) {
    allow.push(process.env.TROOPER_MSSQL_SERVER);
  }
  return allow;
}

function formatEnvLines(env: Record<string, string | undefined>): string {
  return Object.entries(env)
    .filter(([, value]) => value)
    .map(([key, value]) => {
      const v = value as string;
      // Quote values so # / $ / spaces survive .env parsers.
      const needsQuote = /[\s#$"'\\]/.test(v);
      return `${key}=${needsQuote ? JSON.stringify(v) : v}`;
    })
    .join("\n");
}

export default defineSandbox({
  // Explicit defaultBackend so Docker gets the official eve image when available.
  // Leave factory egress open so bootstrap can `npm install`; tighten in onSession.
  backend: defaultBackend({
    docker: { image: "ghcr.io/vercel/eve:latest" },
  }),

  revalidationKey: () => "db-scripts-v4-exit0-probe",

  async bootstrap({ use }) {
    // Template-scoped: only filesystem state carries into later sessions.
    // Network policy set here would NOT stick — configure it in onSession.
    //
    // IMPORTANT: eve's bootstrap wrapper throws if sandbox.run exits with
    // code 1 — probes must always exit 0 and report status via stdout.
    const sandbox = await use();

    const probe = await sandbox.run({
      command:
        'if command -v npm >/dev/null 2>&1 && command -v node >/dev/null 2>&1; then echo HAS_NODE; else echo NO_NODE; fi',
    });
    const hasNode = (probe.stdout ?? "").includes("HAS_NODE");

    if (!hasNode) {
      await sandbox.writeTextFile({
        path: "scripts/.sandbox-capabilities.json",
        content: `${JSON.stringify(
          {
            node: false,
            npm: false,
            note: "Sandbox backend has no Node/npm (likely just-bash). Use query_mongo_readonly / query_mssql_readonly. For scripts: install Docker Desktop, or set backend to vercel() for hosted sandboxes from local.",
          },
          null,
          2,
        )}\n`,
      });
      return;
    }

    // npm install can fail with exit 1 — wrap so bootstrap doesn't abort the
    // whole sandbox when install is flaky; surface status in capabilities.
    const result = await sandbox.run({
      command:
        "cd /workspace/scripts && npm install --no-audit --no-fund; echo INSTALL_EXIT:$?",
    });
    const installOk = (result.stdout ?? "").includes("INSTALL_EXIT:0");
    if (!installOk) {
      await sandbox.writeTextFile({
        path: "scripts/.sandbox-capabilities.json",
        content: `${JSON.stringify(
          {
            node: true,
            npm: true,
            depsInstalled: false,
            note: `npm install failed:\n${result.stderr ?? result.stdout ?? ""}`,
          },
          null,
          2,
        )}\n`,
      });
      return;
    }

    await sandbox.writeTextFile({
      path: "scripts/.sandbox-capabilities.json",
      content: `${JSON.stringify(
        { node: true, npm: true, depsInstalled: true },
        null,
        2,
      )}\n`,
    });
  },

  async onSession({ use }) {
    const sandbox = await use();

    // Tighten egress after create. Domain allowlists: vercel + microsandbox.
    // Docker / just-bash reject — catch and continue with their default policy.
    const allow = dbEgressAllowlist();
    if (allow.length > 0) {
      try {
        await sandbox.setNetworkPolicy({ allow });
      } catch {
        // Backend doesn't support domain-level policies.
      }
    }

    // Only inject credentials when scripts can run. Avoid writing secrets into
    // just-bash where they can't be used and have no network isolation.
    let canRunNode = false;
    try {
      const caps = await sandbox.readTextFile({
        path: "scripts/.sandbox-capabilities.json",
      });
      if (caps) {
        canRunNode = (JSON.parse(caps) as { node?: boolean }).node === true;
      }
    } catch {
      canRunNode = false;
    }

    if (!canRunNode) {
      return;
    }

    await sandbox.writeTextFile({
      path: "db/.env",
      content: `${formatEnvLines({
        TROOPER_MONGODB_URI: process.env.TROOPER_MONGODB_URI,
        TROOPER_MONGODB_DB: process.env.TROOPER_MONGODB_DB,
        TROOPER_MSSQL_SERVER: process.env.TROOPER_MSSQL_SERVER,
        TROOPER_MSSQL_DATABASE: process.env.TROOPER_MSSQL_DATABASE,
        TROOPER_MSSQL_USER: process.env.TROOPER_MSSQL_USER,
        TROOPER_MSSQL_PASSWORD: process.env.TROOPER_MSSQL_PASSWORD,
        TROOPER_MSSQL_PORT: process.env.TROOPER_MSSQL_PORT,
      })}\n`,
    });
  },
});
