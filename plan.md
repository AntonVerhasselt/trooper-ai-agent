# Trooper AI Agent — Plan

Scaffolded eve project for Trooper customer support + internal team Q&A.
Framework: [eve](https://eve.dev/docs/getting-started) (Vercel). Model:
`openai/gpt-5.6-luna` via Vercel AI Gateway.

This document is the roadmap. Code under `agent/` is scaffolding only unless
marked otherwise.

---

## Goals

1. **Team channel (Slack)** — Trooper staff ask the agent questions; it
   investigates and answers in-thread.
2. **Support trigger (Intercom webhooks)** — inbound Intercom events start or
   resume an eve session tied to that conversation.
3. **Read-only product data** — Mongo/Mongoose + MSSQL, with a maintained
   schema description the agent can load.
4. **Safe Intercom actions** — search helpdesk, assign conversations, leave
   **internal notes** (no customer-visible replies yet).
5. **Sandbox research** — isolated scripts/exploration against DBs when tools
   are not enough.

---

## Architecture

```text
Slack (team) ──► agent/channels/slack.ts ──┐
                                           ├──► eve durable session
Intercom webhook ──► agent/channels/intercom.ts ──┘
                              │
                              ▼
                   AGENT Mongo (session links)
                              │
         ┌────────────────────┼────────────────────┐
         ▼                    ▼                    ▼
   Intercom tools      DB readonly tools      Sandbox + /workspace/db
```

| Piece | Role |
| --- | --- |
| `agent/` | eve filesystem agent (instructions, tools, skills, channels, sandbox) |
| `agent/channels/slack.ts` | Team interface (Vercel Connect) |
| `agent/channels/intercom.ts` | Custom webhook channel; address = Intercom conversation id |
| `AGENT_MONGODB_*` | Agent DB for session ↔ conversation mapping |
| Trooper Mongo + MSSQL | Product data, **read-only** credentials |
| Vercel AI Gateway | Model routing for `openai/gpt-5.6-luna` |
| Vercel Sandbox / Workflow | Isolation + durable runs on deploy |

eve already persists sessions/workflows. Mongo is for **our** cross-system
links (Intercom id ↔ eve session id ↔ optional Slack thread key), not a
replacement for eve durability.

---

## Current scaffold

Created by `eve init` + stubs:

```text
agent/
  agent.ts                          # openai/gpt-5.6-luna
  instructions.md                   # Trooper purpose + boundaries
  channels/
    eve.ts                          # HTTP / TUI
    slack.ts                        # stub (Connect UID TODO)
    intercom.ts                     # webhook stub (501)
  tools/
    intercom_search_helpdesk.ts
    intercom_assign_conversation.ts # approval: always()
    intercom_add_note.ts
    query_mongo_readonly.ts
    query_mssql_readonly.ts
  skills/
    database-schema/
    intercom-support/
  sandbox/
    sandbox.ts                      # deny-all egress by default
    workspace/db/...                # schema notes seed (placeholders)
  lib/
    mongo.ts                        # agent DB client
    session-store.ts                # link CRUD stubs
    trooper-readonly.ts             # product DB stubs
```

Local run (when ready):

```bash
cp .env.example .env.local   # or .env — fill keys
npm run dev                  # interactive TUI
# or
npm exec -- eve dev --no-ui
```

Deploy path (later): `eve link` → set env → `eve deploy`
(`VERCEL_USE_EXPERIMENTAL_FRAMEWORKS=1` as needed).

---

## Vercel billing — impact on other Hobby projects?

**Short answer:** Buying AI Gateway credits / adding a card for model usage
does **not** by itself upgrade your whole account to Pro or break other Hobby
projects. AI Gateway has its **own credit balance**, separate from the
Hobby/Pro hosting plan.

Details that matter for this agent:

1. **AI Gateway credits** — pay-as-you-go for tokens. Purchasing credits moves
   that team onto the AI Gateway *paid tier* (higher rate limits; free monthly
   Gateway credit stops applying). Other projects on the same Vercel team share
   that Gateway balance if they also call the Gateway.
2. **Hosting plan stays Hobby unless you upgrade** — community + docs confirm
   you can buy Gateway credits while remaining on Hobby. Hobby still means
   **non-commercial / personal use** for the platform.
3. **This agent is commercial (Trooper support)** — Hobby fair-use is personal /
   non-commercial. For a real company support agent you should plan on **Pro**
   (or a Trooper team account) before production, independent of Gateway.
4. **Eve also uses Workflows + Sandbox** — those have their own included
   Hobby quotas; overage on Hobby pauses features rather than silently charging
   (Sandbox). On Pro they meter. Heavy agent use can hit Workflow/Sandbox
   limits even if Gateway is funded.
5. **Switching later** — move the project to a Trooper Vercel team when ready;
   point Connect (Slack), env vars, and Gateway credits/billing at that team.
   Avoid upgrading/downgrading personal teams carelessly — Pro downgrade can
   delete secondary teams in some account setups.

**Practical recommendation:** Prototype on your personal account with Gateway
credits; put production on a Trooper Pro team so Hobby personal projects stay
untouched and commercial use is compliant.

---

## Phase plan

### Phase 0 — Scaffold (done)

- [x] Create `~/Documents/Trooper/trooper-ai-agent`
- [x] `eve init`, model, instructions, channel/tool/skill/sandbox stubs
- [x] This `plan.md`

### Phase 1 — Local agent loop

- [ ] Set `AI_GATEWAY_API_KEY` (or `eve link` + OIDC)
- [ ] `eve dev` smoke test over HTTP channel
- [ ] Tighten `instructions.md` with Trooper product vocabulary
- [ ] Optional: first eval under `evals/`

### Phase 2 — Slack (team UX)

- [ ] `eve add channel/slack` setup (or finish Connect for existing stub)
- [ ] `vercel connect create slack --triggers` and attach trigger path
      `/eve/v1/slack`
- [ ] Deploy preview/prod and verify @mention + DM + thread continuation
- [ ] Decide workspace/channel allowlists (who may talk to the agent)

### Phase 3 — Agent Mongo (session mapping)

- [ ] Provision MongoDB (Atlas or existing) for **agent** data only
- [ ] Implement `session-store.ts` (`eveSessionId`, `intercomConversationId`,
      optional Slack keys, timestamps)
- [ ] Indexes: unique on each foreign id used for lookup

### Phase 4 — Intercom webhook channel

- [ ] Intercom app + webhook subscription (conversation events you care about)
- [ ] Verify signature with `INTERCOM_WEBHOOK_SECRET`
- [ ] Implement `agent/channels/intercom.ts`: map topic → prompt, `from(conversationId).send(...)`, upsert session link
- [ ] Idempotency: Intercom may retry; key off `event_id` / delivery id
- [ ] Decide which events start work (e.g. new convo, human assign to bot,
      specific tag) to avoid noise/cost

### Phase 5 — Intercom tools

- [ ] Wire real Intercom REST calls behind existing tool files
- [ ] Keep **no customer reply** tool until product wants it
- [ ] Keep assign behind `approval: always()` (or Slack HITL buttons)
- [ ] Notes: markdown → Intercom note body; include evidence links/ids

### Phase 6 — Database access + descriptions

- [ ] Create **read-only** DB users (Mongo + MSSQL)
- [ ] Implement `trooper-readonly.ts` with hard guards (SELECT-only, limits,
      timeouts, collection/table allowlists)
- [ ] Author real `/workspace/db/**` docs (see below)
- [ ] Optionally open sandbox egress only to DB hosts (credential brokering)

### Phase 7 — Sandbox research

- [ ] Seed helper scripts under `agent/sandbox/workspace/scripts/`
- [ ] Document when to use tools vs sandbox
- [ ] Keep `networkPolicy` deny-by-default; allowlist DB endpoints

### Phase 8 — Production handoff

- [ ] Move Vercel project to Trooper team / Pro
- [ ] Rotate all secrets; separate staging vs prod agent DBs
- [ ] Observability (eve Agent Runs / OTEL)
- [ ] Eval suite for common support questions

---

## Database descriptions — how to write & keep fresh

You have two product stores (Mongoose + MSSQL). The agent needs a **curated
map**, not a raw dump of every field.

### What to put in the description

For each important collection/table:

1. **Purpose** — one sentence
2. **Identifiers** — primary key, external ids (Intercom, Stripe, …)
3. **Relationships** — “Order.userId → users._id”
4. **Query recipes** — 2–3 copy-pasteable safe examples
5. **Gotchas** — soft deletes, timezone, enum meanings, “don’t use this
   legacy field”
6. **Sensitivity** — PII / payment fields the tools should redact

Store that under:

- `agent/skills/database-schema/` — routing + rules (already stubbed)
- `agent/sandbox/workspace/db/mongo|mssql/` — detailed notes the sandbox +
  `load_skill` can read

### How to generate the first version

**Mongo / Mongoose**

- Prefer generating from source of truth in `trooper-backend` (or wherever
  models live): walk `Schema` definitions → markdown table per model.
- Add a small script in the backend repo, e.g.
  `scripts/export-mongoose-schema-docs.ts`, that writes into this agent’s
  `workspace/db/mongo/`.
- Supplement with “support views”: the 10 collections support actually uses
  (users, orders, associations, …) so the agent isn’t drowning in noise.

**MSSQL**

- Generate from `INFORMATION_SCHEMA` / system views (tables, columns, FKs)
  into `workspace/db/mssql/`.
- Hand-annotate the high-traffic tables; leave the rest as an appendix.

### How to keep it up to date

| Mechanism | Cadence |
| --- | --- |
| CI job in the backend repo that regenerates schema markdown on PR when models/migrations change | Every merge |
| `revalidationKey` on the sandbox when docs change so templates rebuild | On deploy |
| Short “changelog” section at top of `db/README.md` (last sync date + PR link) | Manual/CI |
| Eval that fails if a known collection/table disappears from docs | Weekly/CI |

Do **not** rely only on live `listCollections` / `INFORMATION_SCHEMA` at
runtime as the sole docs — agents over-query and miss business meaning.
Live introspection can *augment* curated docs, not replace them.

---

## Intercom: tools vs skill?

**Use both — different jobs.**

| Approach | What it is | Use for |
| --- | --- | --- |
| **Tools** (`defineTool`) | Typed, code-owned actions with secrets in the app runtime | Search helpdesk, add note, assign |
| **Skill** (`SKILL.md`) | On-demand procedure the model loads | When to search vs note vs assign; tone; escalation |

eve’s own guidance: skills add instructions, **never** a new execution
surface. Putting Intercom REST endpoints only in a skill and hoping the model
“just calls HTTP” is the wrong default — no auth boundary, weak typing, easy
to invent APIs.

**Recommended split (already scaffolded):**

1. **Tools** for every mutating or credentialed Intercom call.
2. **`intercom-support` skill** for the playbook.
3. Optional later: an OpenAPI/MCP **connection** if Intercom’s surface grows
   huge — still prefer thin typed wrappers for high-risk actions (assign,
   anything customer-visible).

Customer replies: keep out until you want HITL + explicit tool
(`intercom_reply_customer` with `approval: always()`).

---

## Suggested extra capabilities

Beyond what you listed:

1. **Conversation summary skill** — turn long Intercom threads into structured
   briefs for humans.
2. **User 360 tool** — one tool that gathers account + recent orders + open
   tickets by email/id (orchestrates DB reads).
3. **Knowledge / Notion / Linear connection** — internal runbooks the helpdesk
   doesn’t cover.
4. **Subagents** — e.g. `db-researcher` vs `policy-advisor` so the root agent
   stays thin.
5. **Evals** — golden questions (“refund window?”, “find org by VAT…”) run in
   CI with `eve eval`.
6. **Audit log** in agent Mongo — who asked, which tools ran, which Intercom
   note was written (compliance + debugging).
7. **Rate limits / cost caps** — eve `limits` on tokens per session; Gateway
   spend alerts.
8. **PII redaction helper** — shared lib used by all DB tools before returning
   to the model.
9. **Slack → Intercom bridge** — from a Slack thread, “attach this
   investigation to conversation X” via session-store.
10. **Schedules** — daily backlog digest of unassigned Intercom convos.

---

## Security checklist (before production)

- [ ] Read-only DB credentials; network allowlists
- [ ] Intercom webhook signature verification
- [ ] Slack via Connect (no long-lived secrets in git)
- [ ] Sandbox `deny-all` + explicit DB egress only
- [ ] Tool approvals for assign (and any future customer reply)
- [ ] No secrets in tool return values / notes
- [ ] Auth on eve HTTP channel (`placeholderAuth` replaced)
- [ ] Commercial deploy on Pro / company team

---

## Open decisions

1. Which Intercom webhook topics should wake the agent?
2. Should Slack and Intercom share one eve session per customer issue, or stay
   separate with Mongo linking?
3. Atlas vs existing Mongo for the **agent** database?
4. Staging agent deployment separate from prod?
5. When (if ever) to allow customer-visible Intercom replies?

---

## References

- Eve getting started: https://eve.dev/docs/getting-started
- Project structure / tools / skills / sandbox / channels: https://eve.dev/llms.txt
- Slack channel: https://eve.dev/docs/channels/slack
- Custom channels (Intercom pattern): https://eve.dev/docs/channels/custom
- Deploy: https://eve.dev/docs/guides/deployment/vercel
- Eve pricing composition: https://vercel.com/docs/eve/pricing
- AI Gateway pricing: https://vercel.com/docs/ai-gateway/pricing
- Model: https://vercel.com/ai-gateway/models/gpt-5.6-luna
