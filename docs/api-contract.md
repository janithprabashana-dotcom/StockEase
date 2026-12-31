# StockEase API Contract

Success responses are `{ "data": ..., "meta": ... }` and errors are
`{ "error": { "code", "message", "details" } }`.

## Errors on any route

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_JSON` | the body isn't valid JSON |
| 4xx | `BAD_REQUEST` | other requests Express can't read, like a body that is too large (413) |
| 500 | `INTERNAL` | an unexpected error no route handled |

## Realtime Events

| Event | Sent to | Payload | When |
| --- | --- | --- | --- |
| `category:changed` | `role:staff` and `role:admin` rooms, never customers | the category, same shape as `GET /api/categories/:id` | after a category is created, updated, deactivated or reactivated |

`product:changed` is described under Products.

`category:changed` is sent after the change is saved. The client doesn't apply the payload, it loads the affected data again, and does the same when the socket reconnects.

The dashboard's Active Categories card uses `meta.total` from `GET /api/categories?limit=1`. The total including inactive ones comes from the same request with `includeInactive=true`.

## Categories (M2)

All category routes need a staff or admin token.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/categories` | Active categories, `?includeInactive=true` for all of them |
| GET | `/api/categories/:id` | One category, active or inactive |
| POST | `/api/categories` | Create, body `{ name, description? }` |
| PATCH | `/api/categories/:id` | Change `name` or `description`, or reactivate with `active: true` |
| DELETE | `/api/categories/:id` | Deactivates the category if no product uses it |

### GET /api/categories

Query: `page` (default 1), `limit` (default 10, max 100), `includeInactive` (`true` or `false`, default `false`). Sorted by name.

```json
{
  "data": [
    {
      "_id": "665e10...",
      "name": "Drinks",
      "description": "Hot and cold drinks",
      "active": true,
      "productCount": 3,
      "createdAt": "2026-12-30T10:15:00.000Z",
      "updatedAt": "2026-12-30T10:15:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1 }
}
```

The other routes return one category in the same shape as `{ "data": { ... } }`. `productCount` includes inactive products.

### POST and PATCH

```json
{ "name": "Drinks", "description": "Hot and cold drinks" }
```

`name` is required on create, up to 60 characters. `description` is optional, up to 300 characters, and `""` clears it. Active categories need different names, ignoring case and extra spaces, so `Drinks` and ` drinks ` are the same. Deactivating a category frees its name.

PATCH also takes `{ "active": true }` to reactivate a category. If an active category has taken the name since, it returns `409 DUPLICATE_CATEGORY` and the category stays inactive. Send a new `name` with it to rename and reactivate together. `active: false` is rejected, use DELETE.

### DELETE /api/categories/:id

Sets `active` to `false` and returns the category. The record is kept. If any product (active or inactive) uses the category it returns `409` and changes nothing. Repeating it on an inactive category returns `200` again. (Pending tutor confirmation.)

### Errors

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | blank or too long name, too long description, a field that can't be set, malformed id, bad `includeInactive` |
| 401 | `UNAUTHORIZED` | missing or invalid token |
| 403 | `FORBIDDEN` | logged in as a customer |
| 404 | `NOT_FOUND` | category doesn't exist |
| 409 | `DUPLICATE_CATEGORY` | another active category has that name |
| 409 | `CATEGORY_IN_USE` | products still use the category |

### Used by the product form

`categoryService.getActiveCategories()` in `client/src/services/categoryService.js` returns every active category for a dropdown.

## Products (M1)

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/products` | Public, staff also see inactive products |
| GET | `/api/products/:id` | Public for active products, staff for any |
| POST | `/api/products` | Staff/admin |
| PATCH | `/api/products/:id` | Staff/admin |
| DELETE | `/api/products/:id` | Staff/admin, deactivates the product |

### GET /api/products

Query: `page` (default 1), `limit` (default 10, max 100), `search` (name or SKU), `categoryId`, and for staff `active=true|false`.

```json
{
  "data": [
    {
      "_id": "665f1c...",
      "name": "Green Tea",
      "sku": "TEA-001",
      "categoryId": "665e10...",
      "supplierId": null,
      "price": 450,
      "inStock": true,
      "active": true,
      "createdAt": "2026-12-28T10:15:00.000Z",
      "updatedAt": "2026-12-28T10:15:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1 }
}
```

Staff responses also include `quantity` and `reorderLevel`. Customers only get `inStock`.

### POST /api/products

```json
{
  "name": "Green Tea",
  "sku": "tea-001",
  "categoryId": "665e10...",
  "supplierId": "665e22...",
  "price": 450,
  "reorderLevel": 5
}
```

SKU is trimmed and uppercased before saving. New products start with a quantity of 0, stock is added through the stock module.

### PATCH /api/products/:id

Any of `name`, `sku`, `categoryId`, `supplierId` (`null` removes it), `price`, `reorderLevel`, `active`. Sending `active: true` reactivates a product.

### DELETE /api/products/:id

Sets `active` to `false` instead of deleting, since orders and stock movements reference products. Returns the updated product. (Pending tutor confirmation.)

### Errors

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | missing name/SKU, bad ids, negative price, non integer reorder level, or a field that can't be set like `quantity` |
| 404 | `NOT_FOUND` | product doesn't exist, or is inactive and the user isn't staff |
| 409 | `DUPLICATE_SKU` | another product already has that SKU |
| 422 | `INVALID_CATEGORY` | `categoryId` doesn't exist or is inactive |

`categoryId` must belong to an active category, on create and whenever PATCH includes it. Supplier ids are only checked for format until the suppliers module is merged.

`product:changed` is emitted to everyone with the public product data after create, update and deactivate.

The dashboard Total Products card shows `meta.total` from `GET /api/products?active=true&limit=1`, so it counts active products across all pages. It reloads on `product:changed` and on socket reconnect.

## Stock (M5)

All stock routes need a staff or admin token.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/stock` | Stock levels, `?lowStock=true` for products at or below their reorder level, `?active=true\|false` |
| GET | `/api/stock/summary` | Stock status counts and stock value for the dashboard |
| GET | `/api/stock/trend` | Units in and out per day, `?days=` 1 to 90 (default 14) |
| GET | `/api/stock/movements` | Ledger, filter with `productId` and `sourceType` (`manual`, `order`, `cancellation`) |
| POST | `/api/stock/adjustments` | Manual change, body `{ productId, delta, reason }` |
| POST | `/api/stock/movements/:id/reverse` | Undo a manual adjustment |

All list routes take `page` and `limit`.

### GET /api/stock

```json
{
  "data": [
    {
      "_id": "665f1c...",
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

### GET /api/stock/summary

```json
{
  "data": {
    "products": 42,
    "inStock": 35,
    "lowStock": 5,
    "outOfStock": 2,
    "stockValue": 186500
  }
}
```

Only active products are counted.

- `outOfStock`: quantity is 0
- `lowStock`: quantity is above 0 and at or below `reorderLevel`
- `inStock`: everything else

The three always add up to `products`. `stockValue` is the sum of `price × quantity` in rupees, worked out when the request is made.

Note that the `lowStock` filter on `GET /api/stock` includes out of stock products too, since both need reordering. `lowStock + outOfStock` from the summary matches `meta.total` of `GET /api/stock?lowStock=true&active=true`.

### GET /api/stock/trend

```json
{
  "data": [
    { "date": "2026-12-29", "stockIn": 12, "stockOut": 5 },
    { "date": "2026-12-30", "stockIn": 8, "stockOut": 3 }
  ],
  "meta": { "days": 2 }
}
```

One entry per day, oldest first, ending today. Days use UTC and days with no movements come back as zeros. `stockIn` adds up the positive deltas and `stockOut` the negative ones (as a positive number). All movement types are included: manual changes, orders and cancellations.

### GET /api/stock/movements

```json
{
  "data": [
    {
      "_id": "665f2a...",
      "product": { "_id": "665f1c...", "name": "Green Tea", "sku": "TEA-001" },
      "delta": -3,
      "reason": "Damaged items removed",
      "sourceType": "manual",
      "sourceId": null,
      "createdBy": { "_id": "665e90...", "name": "Sam Staff" },
      "createdAt": "2026-12-28T10:15:00.000Z"
    }
  ],
  "meta": { "page": 1, "limit": 10, "total": 1 }
}
```

### POST /api/stock/adjustments

```json
{ "productId": "665f1c...", "delta": -3, "reason": "Damaged items removed" }
```

`delta` is a non-zero whole number, positive to add stock and negative to remove it. The user is taken from the token. Returns `201` with `{ product, movement }` where `product` is the updated stock entry.

### POST /api/stock/movements/:id/reverse

Writes a new movement with the opposite delta and `sourceId` set to the original movement. Nothing is deleted. Only manual adjustments can be reversed and only once. This is our proposed "delete" for stock, pending tutor confirmation.

Movements can't be edited or deleted, there are no PATCH or DELETE routes.

### Errors

| Status | Code | When |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | bad ids, zero or fractional delta, blank reason, unknown sourceType |
| 404 | `PRODUCT_NOT_FOUND` | product doesn't exist |
| 404 | `NOT_FOUND` | movement doesn't exist |
| 409 | `INSUFFICIENT_STOCK` | the change would make quantity negative |
| 409 | `NOT_REVERSIBLE` | movement came from an order or cancellation, or is itself a reversal |
| 409 | `ALREADY_REVERSED` | movement was already reversed |

`stock:changed` is emitted to the `role:staff` and `role:admin` rooms with the updated stock entry, after the change is committed.

### Used by orders

`server/src/services/stock.service.js` exports two functions for the orders module. They must run inside the orders transaction and never start their own.

- `decrementForOrder({ items, orderId, session, actorId })` takes stock for each item and writes `order` movements. Throws `INSUFFICIENT_STOCK` if any item can't be covered, which rolls back the whole order.
- `restoreForCancellation({ items, orderId, session, actorId })` puts the stock back and writes `cancellation` movements. Does nothing if the order was already restored.

Both return the updated stock entries. Pass them to `emitStockChanged(io, changes)` after the transaction commits.
