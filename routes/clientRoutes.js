const express = require("express");
const router = express.Router();
const auth = require("../middleware/authMiddleware");
const role = require("../middleware/roleMiddleware");
const clientController = require("../controllers/clientController");
const companyController = require("../controllers/companyController");

/* Custom Queries (declared before /:id routes) */
router.get("/companies/range", auth, companyController.employeeRange);
router.get("/companies/max-revenue", auth, companyController.maxRevenueIndustry);
router.get("/search", auth, clientController.searchClientsByCompanyName);
router.get("/user/:userId", auth, clientController.getClientsByUser);

/* List / Filter Clients (?userId=&companyName=) */
router.get("/", auth, clientController.listClients);

/* Create Client (ADMIN only) */
router.post("/", auth, role("ROLE_ADMIN"), clientController.createClient);

/* Update Client fields — partial or full (ADMIN only) */
router.patch("/:id", auth, role("ROLE_ADMIN"), clientController.updateClient);
router.put("/:id", auth, role("ROLE_ADMIN"), clientController.updateClient);

module.exports = router;
