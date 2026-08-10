import { defineAgent } from "eve";

export default defineAgent({
  // Routed through Vercel AI Gateway — set AI_GATEWAY_API_KEY locally,
  // or rely on VERCEL_OIDC_TOKEN when the project is linked on Vercel.
  // Free Gateway model for local smoke tests. Free tier is rate-limited —
  // if you see GatewayRateLimitError, wait a minute or top up credits at
  // https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai%3Fmodal%3Dtop-up
  // Then switch back to openai/gpt-5.6-luna + reasoning: "medium".
  model: "inclusionai/ling-3.0-tiny-free",
  reasoning: "none",
  build: {
    // DB drivers pull in native binaries (@mongodb-js/zstd etc.) that the
    // bundler can't inline — keep them external and let Nitro trace them.
    externalDependencies: ["mongodb", "mssql", "@mongodb-js/zstd"],
  },
});
