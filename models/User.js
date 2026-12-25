const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { emailRegex } = require("../utils/validators");

const User = sequelize.define(
  "User",
  {
    username: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notEmpty: { msg: "Username is required" },
      },
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: { msg: "Email is required" },
        isValidEmail(value) {
          if (typeof value !== "string" || !emailRegex.test(value.trim())) {
            throw new Error("Invalid email address");
          }
        },
      },
    },
    password: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notEmpty: { msg: "Password is required" },
      },
    },
    role: {
      type: DataTypes.ENUM("ROLE_ADMIN", "ROLE_USER"),
      allowNull: false,
      defaultValue: "ROLE_USER",
    },
    CompanyId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    defaultScope: {
      attributes: { exclude: ["password"] },
    },
    scopes: {
      withPassword: {
        attributes: { include: ["password"] },
      },
    },
  }
);

module.exports = User;
