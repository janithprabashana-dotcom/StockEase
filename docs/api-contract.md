# StockEase API Contract

All responses use `{ "data": ..., "meta": ... }` on success and
`{ "error": { "code", "message", "details" } }` on failure.

## Stock (M5)

All stock routes need a staff or admin JWT (`Authorization: Bearer <token>`).
Customers get `403`, missing/invalid tokens get `401`.

### GET /api/stock

Stock overview, sorted by product name.

Query: `page` (default 1), `limit` (default 10, max 100), `lowStock=true` to only show products at or below their reorder level.

```json
{
  "data": [
    {
      "productId": "665f1c...",
      "name": "Green Tea",
      "sku": "TEA-001",
      "quantity": 2,
      "reorderLevel": 5,
      "lowStock": true,
      "active": true
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1 }
}
```

### GET /api/stock/movements

Ledger of stock movements, newest first.

Query: `page`, `limit`, `productId`, `sourceType` (`manual` | `order` | `cancellation`).

```json
{
  "data": [
    {
      "id": "665f2a...",
      "product": { "id": "665f1c...", "name": "Green Tea", "sku": "TEA-001" },
      "delta": -3,
      "reason": "Damaged items removed",
      "sourceType": "manual",
      "sourceId": null,
      "createdBy": "665e90...",
      "createdAt": "2026-12-20T10:15:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1 }
}
```

### POST /api/stock/adjustments

Manual stock change. `createdBy` is taken from the token, anything sent in the body is ignored.

```json
{ "productId": "665f1c...", "delta": -3, "reason": "Damaged items removed" }
```

`201`:

```json
{
  "data": {
    "quantity": 7,
    "movement": { "id": "665f2a...", "delta": -3, "sourceType": "manual", "...": "..." }
  }
}
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | bad productId, delta is zero or not an integer, blank reason |
| 404 | `NOT_FOUND` | product doesn't exist |
| 409 | `INSUFFICIENT_STOCK` | the change would make quantity negative |

### POST /api/stock/movements/:id/reverse

Undo a manual adjustment by writing a compensating movement (`delta` flipped, `sourceId` = original movement id). Nothing is deleted. This is our proposed "delete" for the stock entity, pending tutor confirmation.

| Status | Code | When |
| --- | --- | --- |
| 201 | | reversal created, same shape as an adjustment |
| 404 | `NOT_FOUND` | movement doesn't exist |
| 409 | `NOT_REVERSIBLE` | movement came from an order/cancellation, or is itself a reversal |
| 409 | `ALREADY_REVERSED` | movement was already reversed |
| 409 | `INSUFFICIENT_STOCK` | reversing would make quantity negative |

Movements can't be edited or deleted, there are no PATCH/DELETE routes for them.

### Service functions for orders (M4)

These aren't routes. They're exported from `server/src/services/stock.service.js` and must be called inside the orders transaction, passing its session. They don't start or commit transactions themselves.

```js
const stockService = require('../services/stock.service');

await mongoose.connection.transaction(async (session) => {
  changes = await stockService.decrementForOrder({ items, orderId, session, actorId });
  // create the order with the same orderId and session
});
stockService.emitStockChanged(changes); // only after commit
```

- `decrementForOrder({ items, orderId, session, actorId })` - `items` is `[{ productId, quantity }]`. Throws `INSUFFICIENT_STOCK` (409) if any item can't be covered, which rolls back the whole transaction. Writes one `order` movement per item.
- `restoreForCancellation({ items, orderId, session, actorId })` - adds the quantities back and writes `cancellation` movements. If the order was already restored it does nothing and returns `[]`.
- Both return `[{ productId, quantity }]` with the new quantities, to pass to `emitStockChanged` after commit.

`stock:changed` is emitted to the `staff` room with `{ productId, quantity }`.
