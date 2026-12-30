# StockEase
E-commerce Product and Inventory Management System

## Running tests

```bash
cd server && npm test
cd client && npm run test:ci
```

The product and stock tests start an in-memory MongoDB replica set (mongodb-memory-server), so no database needs to be running. The first run downloads the MongoDB binary.

API details are in [docs/api-contract.md](docs/api-contract.md).
