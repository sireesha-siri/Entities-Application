const { sequelize, Company, User } = require("../models");
const { validateEmployeeRange } = require("../utils/validators");

exports.listCompanies = async (req, res, next) => {
  try {
    const companies = await Company.findAll({
      include: [
        {
          model: Company,
          as: "relatedCompany",
          attributes: ["id", "name", "industry"],
        },
        {
          model: User,
          as: "users",
          attributes: ["id", "username", "email", "role"],
        },
      ],
      order: [["id", "ASC"]],
    });

    return res.json(companies);
  } catch (err) {
    return next(err);
  }
};

exports.employeeRange = async (req, res, next) => {
  try {
    const check = validateEmployeeRange(req.query.min, req.query.max);
    if (!check.valid) {
      return res.status(400).json({ message: check.message });
    }

    const [results] = await sequelize.query(
      `
      SELECT id, name, industry, employeeCount, revenue, relatedCompanyId, createdAt, updatedAt
      FROM Companies
      WHERE employeeCount BETWEEN :min AND :max
      ORDER BY employeeCount ASC
      `,
      { replacements: { min: check.min, max: check.max } }
    );

    return res.json(results);
  } catch (err) {
    return next(err);
  }
};

exports.maxRevenueIndustry = async (req, res, next) => {
  try {
    const [results] = await sequelize.query(`
      SELECT c.id, c.name, c.industry, c.employeeCount, c.revenue, c.relatedCompanyId
      FROM Companies c
      INNER JOIN (
        SELECT industry, MAX(revenue) AS maxRevenue
        FROM Companies
        GROUP BY industry
      ) m
        ON c.industry = m.industry AND c.revenue = m.maxRevenue
      ORDER BY c.industry ASC, c.name ASC
    `);

    return res.json(results);
  } catch (err) {
    return next(err);
  }
};
