# credit

Prepaid credit and saved cards. Owns `CreditPack`, `CreditTransaction` (the credit ledger), `PaymentMethod` and their
repositories, and the (mocked) `gateway.PaymentGateway`, also used by `booking`.

Base path: `/api/v1`.

| Use case | Class | Endpoint | Access |
|---|---|---|---|
| List credit packs | `ListCreditPacksUseCase` | `GET /credit-packs` | OWNER, CLIENT |
| Update a pack's price | `UpdateCreditPackPriceUseCase` | `PATCH /credit-packs/{id}` | OWNER |
| Buy a pack | `PurchaseCreditsUseCase` | `POST /credit/purchases` | CLIENT |
| Get balance | `GetCreditBalanceUseCase` | `GET /credit/balance` | CLIENT |
| List transactions | `ListCreditTransactionsUseCase` | `GET /credit/transactions` (paged) | CLIENT |
| Add, list, set default, remove cards | `*PaymentMethod(s)UseCase` | `/payment-methods` | CLIENT |

Rules:
- Packs and credits belong to one club; their use cases take the active club (`X-Club-Id`) and a pack of another club is
  **404**. A purchase records the club of its pack.
- The balance is never stored: it is the sum of the client's transactions in the club. `booking` writes the
  `CONSUMPTION` and `REFUND` ones, in the club of the booking's court.
- Saved cards belong to the client, not to a club.

Contract details: `docs/api.md`.
