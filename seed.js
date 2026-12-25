require("dotenv").config();
const bcrypt = require("bcryptjs");
const { sequelize, Company, User, Client, ClientUsers } = require("./models");

async function seedDatabase({ force = true } = {}) {
  await sequelize.sync({ force });

  // Companies (only Amazon has > 200,000 employees)
  const amazon = await Company.create({
    name: "Amazon",
    industry: "E-commerce",
    employeeCount: 1600000,
    revenue: 500,
  });

  const google = await Company.create({
    name: "Google",
    industry: "Technology",
    employeeCount: 200000,
    revenue: 400,
  });

  const flipkart = await Company.create({
    name: "Flipkart",
    industry: "E-commerce",
    employeeCount: 15000,
    revenue: 200,
  });

  const shopEasy = await Company.create({
    name: "ShopEasy",
    industry: "E-commerce",
    employeeCount: 1200,
    revenue: 50,
    relatedCompanyId: flipkart.id,
  });

  // Users
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "admin123";
  const userPassword = process.env.SEED_USER_PASSWORD || "user123";

  const admin = await User.create({
    username: "admin",
    email: "admin@test.com",
    password: await bcrypt.hash(adminPassword, 10),
    role: "ROLE_ADMIN",
    CompanyId: amazon.id,
  });

  const normalUser = await User.create({
    username: "user",
    email: "user@test.com",
    password: await bcrypt.hash(userPassword, 10),
    role: "ROLE_USER",
    CompanyId: google.id,
  });

  // Client (assigned to Flipkart)
  const client1 = await Client.create({
    name: "Client One",
    email: "client1@test.com",
    phone: "9876543210",
    CompanyId: flipkart.id,
    UserId: admin.id,
  });

  // ClientUsers relation
  await ClientUsers.create({
    ClientId: client1.id,
    UserId: normalUser.id,
    active: true,
  });

  return {
    companies: { amazon, google, flipkart, shopEasy },
    users: { admin, normalUser },
    clients: { client1 },
  };
}

if (require.main === module) {
  seedDatabase({ force: true })
    .then(() => {
      console.log("Database seeded completely");
      return sequelize.close();
    })
    .catch((err) => {
      console.error("Failed to seed database:", err.message);
      process.exit(1);
    });
}

module.exports = seedDatabase;
