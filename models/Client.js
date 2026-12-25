const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");
const { emailRegex, phoneRegex } = require("../utils/validators");

const Client = sequelize.define("Client", {
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: { msg: "Client name is required" },
    },
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: { msg: "Email is required" },
      isValidEmail(value) {
        if (typeof value !== "string" || !emailRegex.test(value.trim())) {
          throw new Error("Invalid email address");
        }
      },
    },
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      notEmpty: { msg: "Phone is required" },
      isValidPhone(value) {
        if (typeof value !== "string" || !phoneRegex.test(value.trim())) {
          throw new Error("Phone must contain only numbers");
        }
      },
    },
  },
  UserId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  CompanyId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    unique: true,
  },
});

module.exports = Client;
