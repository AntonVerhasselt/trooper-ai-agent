import { defineAgent } from "eve";

export default defineAgent({
  // Routed through Vercel AI Gateway — set AI_GATEWAY_API_KEY locally,
  // or rely on VERCEL_OIDC_TOKEN when the project is linked on Vercel.
  // Pinned DeepSeek V4 Flash checkpoint (cheap, tool-capable). Bump to
  // openai/gpt-5.6-luna + reasoning: "medium" for harder investigations.
  model: "deepseek/deepseek-v4-flash-0731",
  reasoning: "none",
  build: {
    // DB drivers pull in native binaries (@mongodb-js/zstd etc.) that the
    // bundler can't inline — keep them external and let Nitro trace them.
    externalDependencies: ["mongodb", "mssql", "@mongodb-js/zstd"],
  },
});
