const { Op } = require("sequelize");
const { sequelize, Client, Company, User } = require("../models");
const {
  validateEmail,
  validatePhone,
  parsePositiveInt,
} = require("../utils/validators");

exports.createClient = async (req, res, next) => {
  try {
    const { name, email, phone, CompanyId, UserId } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "Client name is required" });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (!validatePhone(phone)) {
      return res.status(400).json({ message: "Invalid phone: numbers only" });
    }

    const companyId = parsePositiveInt(CompanyId);
    const userId = parsePositiveInt(UserId);
    if (!companyId) {
      return res.status(400).json({ message: "Valid CompanyId is required" });
    }
    if (!userId) {
      return res.status(400).json({ message: "Valid UserId is required" });
    }

    const [company, user] = await Promise.all([
      Company.findByPk(companyId),
      User.findByPk(userId),
    ]);
    if (!company) {
      return res.status(404).json({ message: "Company not found" });
    }
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const existing = await Client.findOne({ where: { CompanyId: companyId } });
    if (existing) {
      return res
        .status(409)
        .json({ message: "Company is already assigned to another client" });
    }

    const client = await Client.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      CompanyId: companyId,
      UserId: userId,
    });

    return res.status(201).json(client);
  } catch (err) {
    return next(err);
  }
};

exports.updateClient = async (req, res, next) => {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid client id" });
    }

    const client = await Client.findByPk(id);
    if (!client) {
      return res.status(404).json({ message: "Client not found" });
    }

    const { name, email, phone, CompanyId, UserId } = req.body;
    const updates = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Client name cannot be empty" });
      }
      updates.name = name.trim();
    }

    if (email !== undefined) {
      if (!validateEmail(email)) {
        return res.status(400).json({ message: "Invalid email" });
      }
      updates.email = email.trim().toLowerCase();
    }

    if (phone !== undefined) {
      if (!validatePhone(phone)) {
        return res.status(400).json({ message: "Invalid phone: numbers only" });
      }
      updates.phone = phone.trim();
    }

    if (CompanyId !== undefined) {
      const companyId = parsePositiveInt(CompanyId);
      if (!companyId) {
        return res.status(400).json({ message: "Invalid CompanyId" });
      }
      const company = await Company.findByPk(companyId);
      if (!company) {
        return res.status(404).json({ message: "Company not found" });
      }
      const existing = await Client.findOne({
        where: { CompanyId: companyId, id: { [Op.ne]: id } },
      });
      if (existing) {
        return res
          .status(409)
          .json({ message: "Company is already assigned to another client" });
      }
      updates.CompanyId = companyId;
    }

    if (UserId !== undefined) {
      const userId = parsePositiveInt(UserId);
      if (!userId) {
        return res.status(400).json({ message: "Invalid UserId" });
      }
      const user = await User.findByPk(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      updates.UserId = userId;
    }

    if (Object.keys(updates).length === 0) {
      return res
        .status(400)
        .json({ message: "Provide at least one valid field to update" });
    }

    await client.update(updates);
    return res.json(client);
  } catch (err) {
    return next(err);
  }
};

exports.listClients = async (req, res, next) => {
  try {
    const { userId, companyName } = req.query;

    if (userId !== undefined) {
      const parsedUserId = parsePositiveInt(userId);
      if (!parsedUserId) {
        return res.status(400).json({ message: "Invalid userId query parameter" });
      }
      const results = await queryClientsByUser(parsedUserId);
      return res.json(results);
    }

    if (companyName !== undefined) {
      if (typeof companyName !== "string" || !companyName.trim()) {
        return res
          .status(400)
          .json({ message: "companyName query parameter cannot be empty" });
      }
      const results = await queryClientsByCompanyName(companyName.trim());
      return res.json(results);
    }

    const clients = await Client.findAll({
      include: [
        { model: Company, attributes: ["id", "name", "industry"] },
        { model: User, attributes: ["id", "username", "email", "role"] },
      ],
      order: [["id", "ASC"]],
    });

    return res.json(clients);
  } catch (err) {
    return next(err);
  }
};

exports.getClientsByUser = async (req, res, next) => {
  try {
    const userId = parsePositiveInt(req.params.userId);
    if (!userId) {
      return res.status(400).json({ message: "Invalid userId" });
    }

    const user = await User.findByPk(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const results = await queryClientsByUser(userId);
    return res.json(results);
  } catch (err) {
    return next(err);
  }
};

exports.searchClientsByCompanyName = async (req, res, next) => {
  try {
    const { companyName } = req.query;
    if (!companyName || typeof companyName !== "string" || !companyName.trim()) {
      return res
        .status(400)
        .json({ message: "companyName query parameter is required" });
    }

    const results = await queryClientsByCompanyName(companyName.trim());
    return res.json(results);
  } catch (err) {
    return next(err);
  }
};

async function queryClientsByUser(userId) {
  const [results] = await sequelize.query(
    `
    SELECT DISTINCT
      c.id,
      c.name,
      c.email,
      c.phone,
      c.UserId,
      c.CompanyId,
      c.createdAt,
      c.updatedAt,
      co.name AS companyName,
      co.industry AS companyIndustry
    FROM Clients c
    LEFT JOIN ClientUsers cu
      ON cu.ClientId = c.id
      AND cu.active = 1
      AND cu.deletedAt IS NULL
    INNER JOIN Companies co
      ON co.id = c.CompanyId
    WHERE c.UserId = :userId OR cu.UserId = :userId
    ORDER BY c.id ASC
    `,
    { replacements: { userId } }
  );
  return results;
}

async function queryClientsByCompanyName(companyName) {
  const [results] = await sequelize.query(
    `
    SELECT
      c.id,
      c.name,
      c.email,
      c.phone,
      c.UserId,
      c.CompanyId,
      c.createdAt,
      c.updatedAt,
      co.name AS companyName,
      co.industry AS companyIndustry
    FROM Clients c
    INNER JOIN Companies co
      ON co.id = c.CompanyId
    WHERE LOWER(co.name) LIKE LOWER(:pattern)
    ORDER BY c.id ASC
    `,
    { replacements: { pattern: `%${companyName}%` } }
  );
  return results;
}
