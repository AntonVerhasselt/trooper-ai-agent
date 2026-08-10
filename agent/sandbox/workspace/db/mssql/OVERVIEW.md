# MSSQL overview (Trooper affiliate)

Azure SQL database used by Trooper affiliate (shops, clicks, transactions, payouts).
Schema is typically `dbo.*`.

## Join graph

```
Shops (Id)
  └── Campaigns (ShopId)
        └── TroopRequests (CampaignId, AssociationId, TrooperUserId, RequestSource)
              └── Transactions (TroopRequestId)   ← money lives here
```

- There is **no `ShopId` on `Transactions`**. Reach the shop via
  `Transactions → TroopRequests → Campaigns → Shops`.
- **Association** is on `TroopRequests.AssociationId`, not on `Transactions`.

## Core tables

### `dbo.Shops`

| Column | Notes |
|--------|--------|
| `Id` | ShopId (PK) |
| `Name` | Display name — use for discovery (`LIKE N'%bol%'`) |
| `IsActive` | |
| `MarketingPlatform` | int — see `ENUMS.md` (BolCom = **8**) |
| `ExternalId` | Platform program id |
| `AffiliateName` | |
| `CreateDateTime`, `ModificationDateTime` | |

```sql
SELECT TOP (20) Id, Name, IsActive, MarketingPlatform, ExternalId, AffiliateName
FROM dbo.Shops WITH (NOLOCK)
WHERE Name LIKE N'%bol%' OR MarketingPlatform = 8
ORDER BY IsActive DESC, Id;
```

### `dbo.Campaigns`

| Column | Notes |
|--------|--------|
| `Id` | PK |
| `ShopId` | FK → Shops |
| `Name`, `UtmCampaign` | |
| `CampaignType` | int — see `ENUMS.md` |
| `Start`, `[End]` | **`End` must be bracketed** |
| `IsActive`, `IsEnabled`, `IsSearchable` | |
| `TargetLanguage` | 0=fr, 1=nl, 2=en, 100=multi |

### `dbo.TroopRequests` (clicks / attribution)

| Column | Notes |
|--------|--------|
| `Id` | PK |
| `RequestGuid` | |
| `RequestSource` | int — how the click was created (`ENUMS.md`) |
| `TrooperUserId` | FK → TrooperUsers (nullable) |
| `AssociationId` | FK → Associations (nullable) |
| `CampaignId` | FK → Campaigns |
| `CreateDateTime` | **Traffic / conversion date axis** |
| `IsDesktop`, `Language` | |

### `dbo.Transactions` (sales / commission)

| Column | Notes |
|--------|--------|
| `Id` | PK |
| `ExternalId` | Platform order/line id |
| `Status` | TransactionStatus — `ENUMS.md` |
| `TransactionType` | Sale/Bonus/… — `ENUMS.md` |
| `MarketingPlatform` | Denormalized platform |
| `TroopRequestId` | FK → TroopRequests |
| `OrderAmount` | GMV / order value |
| `Commission` | Total affiliate commission |
| `CommissionAssociationEarning` | Association share |
| `OurEarning` | **Trooper** share |
| `CommissionForInvoice` | Invoice / payout math |
| `RegistrationDateTime` | **Sale / revenue date axis** |
| `ImportDateTime` | When imported into Trooper |
| `SetToAcceptedDateTime`, `SetToRejectedDateTime` | |
| `SetToToBePaidDateTime`, `SetToPaidDateTime` | Lifecycle |

**Money fields are not interchangeable:**
`Commission` ≠ `CommissionForInvoice` ≠ `OurEarning`.

### `dbo.Associations`

| Column | Notes |
|--------|--------|
| `Id`, `Name`, `PageName` | |
| `IsVisible`, `IsAlive` | |
| `ExternalId` | Often bridges to Mongo tenants (`externalIds.source = 'trooper'`) |
| `BankAccount`, `VatNumber`, `Language` | Treat as sensitive |

### `dbo.TrooperUsers`

| Column | Notes |
|--------|--------|
| `Id`, `FirstName`, `LastName`, `EmailAddress` | Empty email ≈ anonymous |
| `UniqueGuid`, `HashedUniqueGuid` | |
| `CreateDateTime` | Historical sentinel dates &lt; 2001 exist |

Link: `dbo.TrooperUserAssociations` (`TrooperUserId`, `AssociationId`, `IsActive`).

### `dbo.CommissionSplits`

Shop/campaign split rules: `AssociationEarningPercent`, `OurEarningPercent`,
`IsDefault`, `IsCampaignSpecific`, validity `From`/`To`.

## Bol-specific tables

| Table | Purpose |
|-------|---------|
| `SelfbillingBolComs` | Bol invoice headers |
| `SelfbillingTransactionBolComs` | Bol line items (`OrderReference`, `CommissionAmount`, …) |
| `BcNotinapiTransactions`, `bc_ids_to_pending`, … | Ops/repair helpers |

Bol identity in affiliate data: prefer **`MarketingPlatform = 8`**, not name alone.

## Stripe payout tables (finance)

| Table | Notes |
|-------|--------|
| `StripeEvents` | `Data` JSON; amounts in event payload often **cents** |
| `StripeTransfers` | `Amount` in **euros**; `Recipient` 0=Association, 1=Trooper |
| `StripeTransferTransactions` | M2M: `StripeTransfer_Id`, `Transaction_Id` |

## Useful views

- `AssociationEarningsViews`
- `AssociationDailyTransactionSummaries`
- `AssociationShopSummaries`
- `TransactionExportViews`

## Known shop IDs (from db-chat scripts)

| Shop | ShopId | Platform |
|------|--------|----------|
| Zooplus | `182` | AWIN (3) |
| Nespresso | `2412` | |
| Bol.com | discover via `MarketingPlatform = 8` or `Name LIKE N'%bol%'` | BolCom (8) |

## Discovery helpers

```sql
SELECT TOP (50) TABLE_SCHEMA, TABLE_NAME
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME LIKE N'%Bol%'
ORDER BY TABLE_NAME;

SELECT TOP (100) COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = 'Transactions'
ORDER BY ORDINAL_POSITION;
```
