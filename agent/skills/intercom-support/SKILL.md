---
description: Use when handling Intercom conversations — searching helpdesk, assigning, and leaving internal notes (not customer replies).
---

# Intercom support workflow

## Default posture

- Investigate first; communicate with the team via **internal notes**.
- Do **not** send customer-visible replies (no tool for that yet by design).
- Prefer helpdesk search before inventing policy answers.

## Tools

1. `intercom_search_helpdesk` — find articles / help content.
2. `intercom_add_note` — leave findings for human agents.
3. `intercom_assign_conversation` — reassign (requires approval).

## Suggested flow

1. Identify the Intercom `conversationId` (from channel context or the user).
2. Search the helpdesk for related articles.
3. Look up account/order facts with DB tools if needed.
4. Write a concise internal note with evidence and recommended next step.
5. Assign only when ownership is clear and approved.
