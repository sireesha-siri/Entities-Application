const express = require("express");
const router = express.Router();
const auth = require("../middleware/authMiddleware");
const companyController = require("../controllers/companyController");

/* List companies with relatedCompany and users inverse relation */
router.get("/", auth, companyController.listCompanies);

/* Custom Queries */
router.get("/range", auth, companyController.employeeRange);
router.get("/max-revenue", auth, companyController.maxRevenueIndustry);

module.exports = router;
