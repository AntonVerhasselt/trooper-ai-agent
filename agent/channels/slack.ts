/**
 * Slack channel — primary surface for the Trooper team.
 *
 * Setup (deferred — see plan.md):
 *   1. vercel connect create slack --triggers
 *   2. Point the trigger at /eve/v1/slack
 *   3. Replace the Connect UID below
 *
 * Or re-run: eve add channel/slack
 */
import { connectSlackCredentials } from "@vercel/connect/eve";
import { slackChannel } from "eve/channels/slack";

export default slackChannel({
  // TODO: replace with your Vercel Connect Slack client UID
  credentials: connectSlackCredentials("slack/trooper-ai-agent"),
  async onMessage(ctx, message) {
    if (message.author?.isBot) return null;
    const isDirectMessage = message.raw.channel_type === "im";
    return isDirectMessage || ctx.isBotMentioned() || (await ctx.isSubscribed())
      ? { auth: null }
      : null;
  },
});
