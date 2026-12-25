const express = require("express");
const router = express.Router();
const auth = require("../middleware/authMiddleware");
const role = require("../middleware/roleMiddleware");
const userController = require("../controllers/userController");

/* Public self-registration (always creates ROLE_USER) */
router.post("/register", userController.register);

/* Login */
router.post("/login", userController.login);

/* User profile lookup with email regex validation */
router.get("/profile", auth, userController.getProfile);

/* Create user (ADMIN only) */
router.post("/", auth, role("ROLE_ADMIN"), userController.createUser);

/* List Users (optional filter ?username=xyz) */
router.get("/", auth, userController.listUsers);

/* Replace entire user object (ADMIN only) */
router.put("/:id", auth, role("ROLE_ADMIN"), userController.replaceUser);

module.exports = router;
