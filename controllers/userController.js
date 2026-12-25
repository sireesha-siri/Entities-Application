const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Op } = require("sequelize");
const { User, Company } = require("../models");
const {
  validateEmail,
  validateRole,
  parsePositiveInt,
} = require("../utils/validators");

const sanitizeUser = (user) => {
  const data = user.toJSON ? user.toJSON() : { ...user };
  delete data.password;
  return data;
};

exports.register = async (req, res, next) => {
  try {
    const { username, email, password, CompanyId } = req.body;

    if (!username || typeof username !== "string" || !username.trim()) {
      return res.status(400).json({ message: "Username is required" });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    let companyId = null;
    if (CompanyId !== undefined && CompanyId !== null) {
      companyId = parsePositiveInt(CompanyId);
      if (!companyId) {
        return res.status(400).json({ message: "Invalid CompanyId" });
      }
      const company = await Company.findByPk(companyId);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Public registration always assigns ROLE_USER (ignores any role in payload)
    const user = await User.create({
      username: username.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: "ROLE_USER",
      CompanyId: companyId,
    });

    return res.status(201).json(sanitizeUser(user));
  } catch (err) {
    return next(err);
  }
};

exports.createUser = async (req, res, next) => {
  try {
    const { username, email, password, role = "ROLE_USER", CompanyId } = req.body;

    if (!username || typeof username !== "string" || !username.trim()) {
      return res.status(400).json({ message: "Username is required" });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }
    if (!validateRole(role)) {
      return res
        .status(400)
        .json({ message: "Role must be ROLE_ADMIN or ROLE_USER" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    let companyId = null;
    if (CompanyId !== undefined && CompanyId !== null) {
      companyId = parsePositiveInt(CompanyId);
      if (!companyId) {
        return res.status(400).json({ message: "Invalid CompanyId" });
      }
      const company = await Company.findByPk(companyId);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      username: username.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      CompanyId: companyId,
    });

    return res.status(201).json(sanitizeUser(user));
  } catch (err) {
    return next(err);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!validateEmail(email) || !password || typeof password !== "string") {
      return res.status(400).json({ message: "Valid email and password are required" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.scope("withPassword").findOne({
      where: { email: normalizedEmail },
    });
    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    if (!process.env.JWT_SECRET) {
      return res
        .status(500)
        .json({ message: "Server authentication is not configured" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
    );

    return res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    return next(err);
  }
};

exports.listUsers = async (req, res, next) => {
  try {
    const { username } = req.query;
    const where = {};

    if (username !== undefined && String(username).trim() !== "") {
      where.username = { [Op.like]: `%${String(username).trim()}%` };
    }

    const users = await User.findAll({
      where,
      include: [{ model: Company, as: "company", attributes: ["id", "name", "industry"] }],
      order: [["id", "ASC"]],
    });

    return res.json(users);
  } catch (err) {
    return next(err);
  }
};

exports.replaceUser = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const user = await User.findByPk(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const { username, email, password, role, CompanyId = null } = req.body;

    if (!username || typeof username !== "string" || !username.trim()) {
      return res.status(400).json({ message: "Username is required" });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }
    if (!validateRole(role)) {
      return res
        .status(400)
        .json({ message: "Role must be ROLE_ADMIN or ROLE_USER" });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const conflict = await User.findOne({
      where: {
        email: normalizedEmail,
        id: { [Op.ne]: id },
      },
    });
    if (conflict) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    let companyId = null;
    if (CompanyId !== null && CompanyId !== undefined) {
      companyId = parsePositiveInt(CompanyId);
      if (!companyId) {
        return res.status(400).json({ message: "Invalid CompanyId" });
      }
      const company = await Company.findByPk(companyId);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Replace all fields of the User record
    await user.update({
      username: username.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role,
      CompanyId: companyId,
    });

    const updated = await User.findByPk(id);
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const { email } = req.query;

    if (!validateEmail(email)) {
      return res.status(400).json({ message: "Invalid email address" });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      req.user.role !== "ROLE_ADMIN" &&
      req.user.email?.toLowerCase() !== normalizedEmail
    ) {
      return res
        .status(403)
        .json({ message: "Forbidden: you can only view your own profile" });
    }

    const user = await User.findOne({
      where: { email: normalizedEmail },
      include: [{ model: Company, as: "company", attributes: ["id", "name", "industry"] }],
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.json(user);
  } catch (err) {
    return next(err);
  }
};
