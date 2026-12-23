
const express = require("express");
const router = express.Router();

const {
  addSupplier,
  getSuppliers,
  updateSupplier,
  deleteSupplier
} = require("../controllers/SupplierController");

// Add Supplier
router.post("/", addSupplier);

// Get All Suppliers
router.get("/", getSuppliers);

// Update Supplier
router.put("/:id", updateSupplier);

// Delete Supplier
router.delete("/:id", deleteSupplier);

module.exports = router;
