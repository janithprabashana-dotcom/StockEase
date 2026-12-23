
const Supplier = require("../models/Supplier");

// Add Supplier
exports.addSupplier = async (req, res) => {
  try {
    const { supplierName } = req.body;

    const existingSupplier = await Supplier.findOne({
      supplierName: {
        $regex: "^" + supplierName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$",
        $options: "i",
      },
    });

    if (existingSupplier) {
      return res.status(409).json({
        message: "This supplier already exists",
      });
    }

    const supplier = new Supplier(req.body);
    await supplier.save();

    res.status(201).json({
      message: "Supplier added successfully",
      supplier,
    });

  } catch (error) {
    const statusCode =
      error.name === "ValidationError" ? 400 : 500;

    res.status(statusCode).json({
      message: error.message,
    });
  }
};

// Get All Suppliers
exports.getSuppliers = async (req, res) => {
  try {
    const suppliers = await Supplier.find();

    res.status(200).json(suppliers);

  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

// Update Supplier
exports.updateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true, runValidators: true }
    );

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    res.status(200).json({
      message: "Supplier updated successfully",
      supplier,
    });

  } catch (error) {
    const statusCode =
      error.name === "ValidationError" ||
      error.name === "CastError" ? 400 : 500;

    res.status(statusCode).json({
      message: error.message,
    });
  }
};

// Delete Supplier
exports.deleteSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByIdAndDelete(req.params.id);

    if (!supplier) {
      return res.status(404).json({
        message: "Supplier not found",
      });
    }

    res.status(200).json({
      message: "Supplier deleted successfully",
    });

  } catch (error) {
    const statusCode =
      error.name === "CastError" ? 400 : 500;

    res.status(statusCode).json({
      message: error.message,
    });
  }
};

