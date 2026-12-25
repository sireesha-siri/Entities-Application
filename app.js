require("dotenv").config();
const express = require("express");

const auth = require("./middleware/authMiddleware");
const loggerMiddleware = require("./middleware/loggerMiddleware");
const { notFoundHandler, errorHandler } = require("./middleware/errorMiddleware");

const userRoutes = require("./routes/userRoutes");
const clientRoutes = require("./routes/clientRoutes");
const companyRoutes = require("./routes/companyRoutes");
const userController = require("./controllers/userController");

const app = express();

app.use(express.json());
app.use(loggerMiddleware);

app.get("/health", (req, res) => res.json({ status: "ok" }));

/* Assignment endpoint: GET /user/profile with email regex validation */
app.get("/user/profile", auth, userController.getProfile);

/* API Routes */
app.use("/api/users", userRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/companies", companyRoutes);

/* Error Handling */
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
