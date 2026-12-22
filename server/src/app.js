const express = require('express');
const stockRoutes = require('./routes/stock.routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ data: { status: 'ok' } });
});

app.use('/api/stock', stockRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
