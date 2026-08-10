import { defineAgent } from "eve";

export default defineAgent({
  // Routed through Vercel AI Gateway — set AI_GATEWAY_API_KEY locally,
  // or rely on VERCEL_OIDC_TOKEN when the project is linked on Vercel.
  model: "openai/gpt-5.6-luna",
  reasoning: "medium",
});
