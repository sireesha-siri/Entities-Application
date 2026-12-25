const sequelize = require("../config/database");
const User = require("./User");
const Company = require("./Company");
const Client = require("./Client");
const ClientUsers = require("./ClientUsers");

// Company self-reference (relatedCompany)
Company.belongsTo(Company, {
  as: "relatedCompany",
  foreignKey: "relatedCompanyId",
});

// Company <-> User (inverse side named "users")
Company.hasMany(User, { as: "users", foreignKey: "CompanyId" });
User.belongsTo(Company, { as: "company", foreignKey: "CompanyId" });

// Company <-> Client (one company can belong to at most one client)
Company.hasOne(Client, { foreignKey: "CompanyId" });
Client.belongsTo(Company, { foreignKey: "CompanyId" });

// User <-> Client (primary owner)
User.hasMany(Client, { foreignKey: "UserId" });
Client.belongsTo(User, { foreignKey: "UserId" });

// Client <-> User many-to-many through ClientUsers
Client.belongsToMany(User, {
  through: ClientUsers,
  as: "users",
  foreignKey: "ClientId",
  otherKey: "UserId",
});
User.belongsToMany(Client, {
  through: ClientUsers,
  as: "clients",
  foreignKey: "UserId",
  otherKey: "ClientId",
});

// Direct associations on ClientUsers
Client.hasMany(ClientUsers, { foreignKey: "ClientId" });
ClientUsers.belongsTo(Client, { as: "client", foreignKey: "ClientId" });
User.hasMany(ClientUsers, { foreignKey: "UserId" });
ClientUsers.belongsTo(User, { as: "user", foreignKey: "UserId" });

module.exports = {
  sequelize,
  User,
  Company,
  Client,
  ClientUsers,
};
