# Mongo / Mongoose overview (crowdselling)

Product Mongo used by Trooper webshop / crowdselling (`crowdselling-prd` on Atlas).
Separate from the affiliate MSSQL database.

Sources: `crowdselling-api` Mongoose models + `db-chat/src/lib/mongo.ts` usage.

## Default database

`TROOPER_MONGODB_DB` (typically `crowdselling-prd`).

## Important collections

### `tenants`

Organisations / charities / partners (discriminator `__t`, e.g. `"Organisation"`).

| Field | Notes |
|-------|--------|
| `name`, `email`, `createdAt` | |
| `users[]` | `{ userId, auth0UserId, … }` |
| `billingDetails.address` | address + coordinates |
| `externalIds[]` | `{ source, id }` — sources include `trooper`, `intercom`, `exact` |

**Bridge to MSSQL associations:** `externalIds` where `source = "trooper"` and
`id` = string form of `Associations.Id`.

### `users`

| Field | Notes |
|-------|--------|
| `firstName`, `lastName`, `email`, `phoneNumber` | PII — minimize in outputs |
| Auth0 linkage | via tenant membership / auth0 ids |

### `earnings`

Crowdselling earnings. Amounts are integer **cents**.

| Field | Notes |
|-------|--------|
| `amount` | cents |
| `receiver` | `organiser` \| `referrer` \| `referee` \| `stripe` \| `system` \| `partner` \| `mollie` \| `charity` |
| `tenantId`, `campaignId`, `orderId`, `receiverId` | ObjectIds |
| `stripeTransferId`, `invoiceIds` | |
| `createdAt` / `updatedAt` | |

### Other collections (support may touch)

`orders`, `campaigns`, `articles`, `articlepackages`, `sellergroups`,
`invoices`, `whitelabels`, `intercom-contacts`, `stripe-accounts`, …

Use `mongo-collections.mjs` (when sandbox has Node) or
`query_mongo_readonly` with a tight filter after confirming the collection name.

## Example filters

```json
// tenant by name
{ "name": { "$regex": "bol", "$options": "i" } }

// tenant linked to MSSQL association 12345
{ "externalIds": { "$elemMatch": { "source": "trooper", "id": "12345" } } }

// organiser earnings for a tenant
{ "tenantId": "<ObjectId>", "receiver": "organiser" }
```

## Gotchas

1. Mongo earnings are in **cents**; MSSQL money columns are typically **euros**.
2. Do not assume Mongo `tenants` ≡ MSSQL `Associations` without the `externalIds` bridge.
3. Prefer projection (`projectionJson`) to avoid dumping PII.
4. Read-only user cannot query `system.*` collections.
