# StockEase API Contract

Success responses are `{ "data": ..., "meta": ... }` and errors are
`{ "error": { "code", "message", "details" } }`.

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

Category and supplier ids are only checked for format for now. Existence checks will be added once the categories and suppliers modules are merged.

`product:changed` is emitted to everyone with the public product data after create, update and deactivate.

The dashboard Total Products card shows `meta.total` from `GET /api/products?active=true&limit=1`, so it counts active products across all pages. It reloads on `product:changed` and on socket reconnect.
