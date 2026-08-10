# MSSQL enums

Integer codes stored on rows. Source of truth: `trooper-backend-project/Trooper.Core/Enums`
and `db-chat/src/enums/*`.

## `Transactions.Status` (`TransactionStatus`)

| Code | Name | NL description |
|------|------|----------------|
| 0 | Pending | Onder beoordeling |
| 1 | Accepted | Goedgekeurd |
| 2 | Rejected | Afgekeurd |
| 3 | ToBePaid | Klaar om uit te betalen |
| 4 | Paid | Uitbetaald |

**Performance convention (db-chat scripts):** treat “good” volume as
`Status <> 2` (everything except Rejected). That includes Pending through Paid.

## `Transactions.TransactionType`

| Code | Name |
|------|------|
| 0 | Sale |
| 101 | Bonus |
| 200 | StartupCost |
| 201 | StartupCostRefund |
| 300 | MarketingEarning |
| 400 | MissedSale |
| 500 | UnclaimedSale |
| 600 | ReclaimedSale |
| 700 | InternalFixLoss |
| 800 | InternalNettoMargeStunt |

Most shop GMV reports filter to sales (`TransactionType = 0`) or leave type open
and rely on `Status <> 2`. Confirm with the question before excluding bonuses.

## `Shops.MarketingPlatform` / `Transactions.MarketingPlatform`

| Code | Name | Notes |
|------|------|--------|
| 0 | TradeTracker | |
| 1 | Zanox | Dead |
| 2 | PerformanceHorizon | |
| 3 | AWIN | Zooplus |
| 4 | Netaffiliation | Dead |
| 5 | CJAffiliate | |
| 6 | Kadonation | Dead |
| 7 | TradeDoubler | |
| **8** | **BolCom** | **Bol.com** |
| 9 | Daisicon | |
| 10 | KBC | Dead |
| 11 | Trooper | Dead |
| 12 | ASAdventure | |
| 13 | Delhaize | |
| 14 | Streamz | Dead |
| 15 | Bookspot | Dead |
| 16 | Kwanko | |
| 17 | WebGains | |
| 18 | Effi | |
| 19 | Amazon | |
| 100 | Internal | Internal platform |

## `TroopRequests.RequestSource`

| Code | Name |
|------|------|
| 0 | WebBrowser |
| 1 | ChromeExtension |
| 2 | FirefoxExtension |
| 3 | SafariExtension |
| 4 | ExternalApi |
| 5 | BlogProductRedirection |
| 6 | ProductSearch *(obsolete)* |
| 10 | MarketingEmailRedirection |
| 20 | PromotionCodeEmail |
| 30 | MissedSale |
| 40 | Bonus |
| 50 | ProductStunt *(obsolete)* |
| 60 | InternalFixLoss *(obsolete)* |
| 70 | InternalNettoMargeStunt *(obsolete)* |
| 80 | Upthrust |
| 90 | BrowserAndroid |
| 91 | BrowserIOS |
| 92 | BrowserMacOS |
| 93 | BrowserWindows |
| 94 | Pwa |
| 95 | Bookmark |

## `Campaigns.CampaignType`

| Code | Name |
|------|------|
| 0 | Regular |
| 1 | PromotedSlot |
| 2 | Patat |
| 3 | MarketingEmail |
| 4 | SubPage |
| 5 | FollowUpEmail |
| 6 | TrooperBot |
| 7 | BlogProductLink |
| 8 | Coupon |
| 9 | ProductSearch |
| 10 | Sales |
| 11 | ProductStuntCornet |
| 12 | ProductStunt |
| 13 | ExtraCommissionPatat |

## Other

| Field | Codes |
|-------|--------|
| `StripeTransfers.Recipient` | 0=Association, 1=Trooper |
| `StripeEvents.ProcessingStatus` | 0=Scheduled, 1=Finished, 2=Rejected, 3=Processing |
| `Invoices.InvoiceStatus` | 0=Rejected, 1=Proposal(obsolete), 2=Corrected, 3=Accepted, 4=Paid |
| `Campaigns.TargetLanguage` | 0=fr, 1=nl, 2=en, 100=multi |
