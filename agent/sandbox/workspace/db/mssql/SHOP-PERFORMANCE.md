# Shop performance recipes

Adapted from `db-chat` scripts (`zooplus-revenue-report`, `nespresso-performance-report`,
`explore-bolcom-batch`, …).

## Metrics glossary

| Metric | How to compute |
|--------|----------------|
| Order value / GMV | `SUM(OrderAmount)` where `Status <> 2` |
| Total commission | `SUM(Commission)` |
| Association earnings | `SUM(CommissionAssociationEarning)` |
| Trooper earnings | `SUM(OurEarning)` |
| Invoiceable commission | `SUM(CommissionForInvoice)` |
| Clicks / requests | `COUNT(DISTINCT TroopRequests.Id)` |
| Conversion | requests with ≥1 non-rejected tx / requests |
| Traffic date | `TroopRequests.CreateDateTime` |
| Sale date | `Transactions.RegistrationDateTime` |
| Became-payable date | `SetToToBePaidDateTime` (finance) |

## Gotchas

1. **Two date axes.** Traffic reports use `TroopRequests.CreateDateTime`;
   recognized sales / YTD GMV usually use `Transactions.RegistrationDateTime`.
   Mixing them changes numbers — state which axis you used.
2. **Non-rejected ≠ Accepted.** Scripts use `Status <> 2`.
3. **Bol:** prefer `MarketingPlatform = 8` over `Name LIKE 'bol'` alone.
4. Always filter by shop + date before aggregating large tables.
5. Always `SELECT TOP (n)` while exploring.

## Find Bol shop(s)

```sql
SELECT TOP (20) Id, Name, IsActive, MarketingPlatform, ExternalId
FROM dbo.Shops WITH (NOLOCK)
WHERE MarketingPlatform = 8
   OR Name LIKE N'%bol%'
ORDER BY IsActive DESC, Id;
```

## YTD performance by sale date (shop id)

Replace `@shopId`, `@start`, `@end` (end exclusive).

```sql
SELECT TOP (1)
  COUNT(*) AS TransactionCount,
  SUM(CASE WHEN t.Status <> 2 THEN t.OrderAmount ELSE 0 END) AS SumOrderAmount,
  SUM(CASE WHEN t.Status <> 2 THEN t.Commission ELSE 0 END) AS SumCommission,
  SUM(CASE WHEN t.Status <> 2 THEN t.CommissionAssociationEarning ELSE 0 END) AS SumAssocEarning,
  SUM(CASE WHEN t.Status <> 2 THEN t.OurEarning ELSE 0 END) AS SumOurEarning
FROM dbo.Transactions t WITH (NOLOCK)
INNER JOIN dbo.TroopRequests tr WITH (NOLOCK) ON tr.Id = t.TroopRequestId
INNER JOIN dbo.Campaigns c WITH (NOLOCK) ON c.Id = tr.CampaignId
WHERE c.ShopId = @shopId
  AND t.RegistrationDateTime >= @start
  AND t.RegistrationDateTime < @end;
```

## Monthly breakdown (sale date)

```sql
SELECT TOP (24)
  CONVERT(char(7), t.RegistrationDateTime, 126) AS YearMonth,
  SUM(CASE WHEN t.Status <> 2 THEN 1 ELSE 0 END) AS TxCount,
  SUM(CASE WHEN t.Status <> 2 THEN t.OrderAmount ELSE 0 END) AS SumOrderAmount,
  SUM(CASE WHEN t.Status <> 2 THEN t.Commission ELSE 0 END) AS SumCommission,
  SUM(CASE WHEN t.Status <> 2 THEN t.OurEarning ELSE 0 END) AS SumOurEarning
FROM dbo.Transactions t WITH (NOLOCK)
INNER JOIN dbo.TroopRequests tr WITH (NOLOCK) ON tr.Id = t.TroopRequestId
INNER JOIN dbo.Campaigns c WITH (NOLOCK) ON c.Id = tr.CampaignId
WHERE c.ShopId = @shopId
  AND t.RegistrationDateTime >= @start
  AND t.RegistrationDateTime < @end
GROUP BY CONVERT(char(7), t.RegistrationDateTime, 126)
ORDER BY YearMonth;
```

## Status distribution (with labels)

```sql
SELECT TOP (20)
  t.Status,
  CASE t.Status
    WHEN 0 THEN 'Pending'
    WHEN 1 THEN 'Accepted'
    WHEN 2 THEN 'Rejected'
    WHEN 3 THEN 'ToBePaid'
    WHEN 4 THEN 'Paid'
    ELSE 'Unknown'
  END AS StatusName,
  COUNT(*) AS TxCount,
  SUM(t.OrderAmount) AS SumOrderAmount
FROM dbo.Transactions t WITH (NOLOCK)
INNER JOIN dbo.TroopRequests tr WITH (NOLOCK) ON tr.Id = t.TroopRequestId
INNER JOIN dbo.Campaigns c WITH (NOLOCK) ON c.Id = tr.CampaignId
WHERE c.ShopId = @shopId
  AND t.RegistrationDateTime >= @start
  AND t.RegistrationDateTime < @end
GROUP BY t.Status
ORDER BY TxCount DESC;
```

## Bol by platform on transactions

Useful when shop id is ambiguous or for payout/Stripe angle:

```sql
SELECT TOP (50)
  t.Id, t.Status, t.OrderAmount, t.Commission,
  t.CommissionAssociationEarning, t.OurEarning, t.CommissionForInvoice,
  t.RegistrationDateTime, t.ExternalId
FROM dbo.Transactions t WITH (NOLOCK)
WHERE t.MarketingPlatform = 8
  AND t.RegistrationDateTime >= @start
  AND t.RegistrationDateTime < @end
ORDER BY t.RegistrationDateTime DESC;
```

## Performance by RequestSource

```sql
SELECT TOP (50)
  tr.RequestSource,
  COUNT(DISTINCT tr.Id) AS RequestCount,
  SUM(CASE WHEN t.Id IS NOT NULL AND t.Status <> 2 THEN 1 ELSE 0 END) AS TxCount,
  SUM(CASE WHEN t.Status <> 2 THEN t.Commission ELSE 0 END) AS SumCommission,
  SUM(CASE WHEN t.Status <> 2 THEN t.OurEarning ELSE 0 END) AS SumOurEarning
FROM dbo.TroopRequests tr WITH (NOLOCK)
INNER JOIN dbo.Campaigns c WITH (NOLOCK) ON c.Id = tr.CampaignId
LEFT JOIN dbo.Transactions t WITH (NOLOCK) ON t.TroopRequestId = tr.Id
WHERE c.ShopId = @shopId
  AND tr.CreateDateTime >= @start
  AND tr.CreateDateTime < @end
GROUP BY tr.RequestSource
ORDER BY SumCommission DESC;
```

## Script → recipe map

| db-chat script | Recipe |
|----------------|--------|
| `nespresso-performance-report.ts` | Shop `2412`; monthly by request; by source/status |
| `zooplus-revenue-report.ts` | Shop `182`; dual dating (request vs registration) |
| `explore-bolcom-batch.ts` | Platform `8`; Stripe batch → linked txs |
| `cj-*-breakdown.ts` | Platform `5`; payable/paid date axes |
| `top100-source-conversion.ts` | Rank shops by non-rejected commission |
