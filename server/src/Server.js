const express = require("express");
const cors = require("cors");
require("dotenv").config();
const supplierRoutes = require("./routes/SupplierRoutes");


const connectDB = require("./config/database");

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/suppliers", supplierRoutes);

app.get("/", (req, res) => {
    res.send("StockEase Server is Running!");
});

const PORT = process.env.PORT || 5000;

connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
});