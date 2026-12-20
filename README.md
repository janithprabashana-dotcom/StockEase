# StockEase
E-commerce Product and Inventory Management System

## Server

```bash
cd server
cp .env.example .env
npm install
npm start
```

MongoDB has to run as a replica set since stock changes use transactions. `MONGODB_URI` should include the replica set name, e.g. `?replicaSet=rs0`.

Tests use an in-memory replica set (mongodb-memory-server), so they don't need a running database:

```bash
npm test
```

### Stock module

Staff/admin routes under `/api/stock` for the stock overview, movement history, manual adjustments and reversals. See [docs/api-contract.md](docs/api-contract.md) for request/response examples.

To try it out, create a product, then send `POST /api/stock/adjustments` with a staff token and check `GET /api/stock` and `GET /api/stock/movements`.
