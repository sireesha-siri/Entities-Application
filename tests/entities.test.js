process.env.NODE_ENV = "test";
process.env.DB_STORAGE = ":memory:";
process.env.JWT_SECRET = "test-only-secret-key-not-for-prod";
process.env.JWT_EXPIRES_IN = "1h";

const request = require("supertest");
const { Op } = require("sequelize");
const app = require("../app");
const { sequelize, Company, User, Client, ClientUsers } = require("../models");
const seedDatabase = require("../seed");
const {
  validateEmail,
  validatePhone,
  validateRole,
  validateEmployeeRange,
} = require("../utils/validators");

let adminToken;
let userToken;
let seeded;

beforeEach(async () => {
  seeded = await seedDatabase({ force: true });

  const adminLogin = await request(app)
    .post("/api/users/login")
    .send({ email: "admin@test.com", password: process.env.SEED_ADMIN_PASSWORD || "admin123" });
  adminToken = adminLogin.body.token;

  const userLogin = await request(app)
    .post("/api/users/login")
    .send({ email: "user@test.com", password: process.env.SEED_USER_PASSWORD || "user123" });
  userToken = userLogin.body.token;
});

afterAll(async () => {
  await sequelize.close();
});

describe("Unit Tests: Validators", () => {
  test("validateEmail accepts valid emails and rejects invalid ones", () => {
    expect(validateEmail("alice@example.com")).toBe(true);
    expect(validateEmail("bob.smith+1@sub.domain.co")).toBe(true);
    expect(validateEmail("not-an-email")).toBe(false);
    expect(validateEmail("missing@domain")).toBe(false);
    expect(validateEmail("@example.com")).toBe(false);
    expect(validateEmail("")).toBe(false);
    expect(validateEmail(null)).toBe(false);
    expect(validateEmail(12345)).toBe(false);
  });

  test("validatePhone accepts digits only and rejects non-digits", () => {
    expect(validatePhone("9876543210")).toBe(true);
    expect(validatePhone("0")).toBe(true);
    expect(validatePhone("987-654-3210")).toBe(false);
    expect(validatePhone("+919876543210")).toBe(false);
    expect(validatePhone("123abc")).toBe(false);
    expect(validatePhone("")).toBe(false);
    expect(validatePhone(9876543210)).toBe(false);
  });

  test("validateRole and validateEmployeeRange work correctly", () => {
    expect(validateRole("ROLE_ADMIN")).toBe(true);
    expect(validateRole("ROLE_USER")).toBe(true);
    expect(validateRole("ROLE_SUPERADMIN")).toBe(false);

    expect(validateEmployeeRange("500", "2000")).toEqual({
      valid: true,
      min: 500,
      max: 2000,
    });
    expect(validateEmployeeRange("2000", "500").valid).toBe(false);
    expect(validateEmployeeRange("-1", "100").valid).toBe(false);
    expect(validateEmployeeRange("abc", "100").valid).toBe(false);
    expect(validateEmployeeRange(undefined, "100").valid).toBe(false);
  });
});

describe("Assignment Mandatory Checks (6.1)", () => {
  test("1. Ensures there is only 1 company with more than 200,000 employees", async () => {
    const largeCompanies = await Company.findAll({
      where: { employeeCount: { [Op.gt]: 200000 } },
    });

    expect(largeCompanies).toHaveLength(1);
    expect(largeCompanies[0].name).toBe("Amazon");
  });

  test("2. ROLE_USER cannot create another User", async () => {
    const res = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        username: "newuser",
        email: "newuser@test.com",
        password: "password123",
        role: "ROLE_USER",
      });

    expect(res.statusCode).toBe(403);
  });

  test("3. Client can be created correctly by ROLE_ADMIN", async () => {
    const res = await request(app)
      .post("/api/clients")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Client Two",
        email: "client2@test.com",
        phone: "9123456789",
        CompanyId: seeded.companies.amazon.id,
        UserId: seeded.users.admin.id,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body).toMatchObject({
      name: "Client Two",
      email: "client2@test.com",
      phone: "9123456789",
      CompanyId: seeded.companies.amazon.id,
      UserId: seeded.users.admin.id,
    });
    expect(res.body.id).toBeDefined();
  });

  test("4. Max revenue query contains Amazon and Google and no other E-commerce company", async () => {
    const res = await request(app)
      .get("/api/companies/max-revenue")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.statusCode).toBe(200);
    const names = res.body.map((c) => c.name);
    expect(names).toContain("Amazon");
    expect(names).toContain("Google");

    const ecommerceResults = res.body.filter((c) => c.industry === "E-commerce");
    expect(ecommerceResults).toHaveLength(1);
    expect(ecommerceResults[0].name).toBe("Amazon");

    // Alias endpoint under /api/clients/companies/max-revenue returns the same result
    const aliasRes = await request(app)
      .get("/api/clients/companies/max-revenue")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(aliasRes.statusCode).toBe(200);
    expect(aliasRes.body).toEqual(res.body);
  });
});

describe("Database Schema & Relationships", () => {
  test("Company exposes inverse 'users' relationship and self-referencing 'relatedCompany'", async () => {
    const amazon = await Company.findByPk(seeded.companies.amazon.id, {
      include: [{ model: User, as: "users" }],
    });
    expect(amazon.users).toHaveLength(1);
    expect(amazon.users[0].username).toBe("admin");
    expect(amazon.users[0].password).toBeUndefined();

    const shopEasy = await Company.findByPk(seeded.companies.shopEasy.id, {
      include: [{ model: Company, as: "relatedCompany" }],
    });
    expect(shopEasy.relatedCompany).not.toBeNull();
    expect(shopEasy.relatedCompany.name).toBe("Flipkart");
  });

  test("ClientUsers automatically sets createdAt, updatedAt, active, and deletedAt on delete", async () => {
    const relation = await ClientUsers.create({
      ClientId: seeded.clients.client1.id,
      UserId: seeded.users.admin.id,
      active: true,
    });
    await relation.reload();

    expect(relation.createdAt).toBeInstanceOf(Date);
    expect(relation.updatedAt).toBeInstanceOf(Date);
    expect(relation.active).toBe(true);
    expect(relation.deletedAt).toBeNull();

    await relation.destroy();

    const afterDelete = await ClientUsers.findByPk(relation.id);
    expect(afterDelete).toBeNull();

    const softDeleted = await ClientUsers.findByPk(relation.id, { paranoid: false });
    expect(softDeleted).not.toBeNull();
    expect(softDeleted.deletedAt).toBeInstanceOf(Date);
  });

  test("Client model enforces regex validation on email and phone", async () => {
    await expect(
      Client.create({
        name: "Bad Email Client",
        email: "invalid-email",
        phone: "1234567890",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.admin.id,
      })
    ).rejects.toThrow();

    await expect(
      Client.create({
        name: "Bad Phone Client",
        email: "valid@test.com",
        phone: "123-456",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.admin.id,
      })
    ).rejects.toThrow();
  });
});

describe("Security, Auth & User Endpoints", () => {
  test("Public registration always assigns ROLE_USER and never leaks password", async () => {
    const res = await request(app).post("/api/users/register").send({
      username: "attacker",
      email: "attacker@test.com",
      password: "password123",
      role: "ROLE_ADMIN",
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.role).toBe("ROLE_USER");
    expect(res.body.password).toBeUndefined();
  });

  test("ROLE_ADMIN can create users via POST /api/users", async () => {
    const res = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        username: "manager",
        email: "manager@test.com",
        password: "password123",
        role: "ROLE_ADMIN",
        CompanyId: seeded.companies.google.id,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.role).toBe("ROLE_ADMIN");
    expect(res.body.password).toBeUndefined();
  });

  test("Rejects missing, malformed, and invalid tokens with 401", async () => {
    const r1 = await request(app).get("/api/users");
    const r2 = await request(app)
      .get("/api/users")
      .set("Authorization", "Basic abc");
    const r3 = await request(app)
      .get("/api/users")
      .set("Authorization", "Bearer invalidtoken");

    expect(r1.statusCode).toBe(401);
    expect(r2.statusCode).toBe(401);
    expect(r3.statusCode).toBe(401);
  });

  test("Login rejects invalid credentials with 401", async () => {
    const res = await request(app)
      .post("/api/users/login")
      .send({ email: "admin@test.com", password: "wrongpassword" });

    expect(res.statusCode).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  test("GET /api/users lists users without password and filters by username", async () => {
    const allRes = await request(app)
      .get("/api/users")
      .set("Authorization", `Bearer ${userToken}`);
    expect(allRes.statusCode).toBe(200);
    expect(allRes.body).toHaveLength(2);
    allRes.body.forEach((u) => expect(u.password).toBeUndefined());

    const filteredRes = await request(app)
      .get("/api/users?username=adm")
      .set("Authorization", `Bearer ${userToken}`);
    expect(filteredRes.statusCode).toBe(200);
    expect(filteredRes.body).toHaveLength(1);
    expect(filteredRes.body[0].username).toBe("admin");
  });

  test("PUT /api/users/:id replaces entire user, hashes password, and blocks ROLE_USER", async () => {
    const userId = seeded.users.normalUser.id;

    const forbidden = await request(app)
      .put(`/api/users/${userId}`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        username: "hacked",
        email: "hacked@test.com",
        password: "newpassword123",
        role: "ROLE_ADMIN",
      });
    expect(forbidden.statusCode).toBe(403);

    const updated = await request(app)
      .put(`/api/users/${userId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        username: "userReplaced",
        email: "replaced@test.com",
        password: "newpassword123",
        role: "ROLE_USER",
      });

    expect(updated.statusCode).toBe(200);
    expect(updated.body.username).toBe("userReplaced");
    expect(updated.body.email).toBe("replaced@test.com");
    expect(updated.body.CompanyId).toBeNull(); // omitted field cleared on full replacement
    expect(updated.body.password).toBeUndefined();

    // Verify new password was hashed and works on login
    const loginRes = await request(app)
      .post("/api/users/login")
      .send({ email: "replaced@test.com", password: "newpassword123" });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.body.token).toBeDefined();
  });

  test("GET /user/profile validates email regex and enforces access control", async () => {
    const invalidRes = await request(app)
      .get("/user/profile?email=not-an-email")
      .set("Authorization", `Bearer ${userToken}`);
    expect(invalidRes.statusCode).toBe(400);

    const missingRes = await request(app)
      .get("/user/profile")
      .set("Authorization", `Bearer ${userToken}`);
    expect(missingRes.statusCode).toBe(400);

    const otherProfileForbidden = await request(app)
      .get("/user/profile?email=admin@test.com")
      .set("Authorization", `Bearer ${userToken}`);
    expect(otherProfileForbidden.statusCode).toBe(403);

    const ownProfile = await request(app)
      .get("/user/profile?email=user@test.com")
      .set("Authorization", `Bearer ${userToken}`);
    expect(ownProfile.statusCode).toBe(200);
    expect(ownProfile.body.email).toBe("user@test.com");
    expect(ownProfile.body.password).toBeUndefined();

    const adminLookup = await request(app)
      .get("/user/profile?email=user@test.com")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminLookup.statusCode).toBe(200);
    expect(adminLookup.body.username).toBe("user");

    const notFound = await request(app)
      .get("/user/profile?email=nobody@test.com")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(notFound.statusCode).toBe(404);
  });
});

describe("Client CRUD & Custom SQL Queries", () => {
  test("POST /api/clients enforces ROLE_ADMIN, uniqueness, and regex validation", async () => {
    const forbidden = await request(app)
      .post("/api/clients")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        name: "Unauthorized",
        email: "unauth@test.com",
        phone: "9876543210",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.admin.id,
      });
    expect(forbidden.statusCode).toBe(403);

    const duplicateCompany = await request(app)
      .post("/api/clients")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Duplicate Co",
        email: "dup@test.com",
        phone: "9876543210",
        CompanyId: seeded.companies.flipkart.id, // already assigned to Client One
        UserId: seeded.users.admin.id,
      });
    expect(duplicateCompany.statusCode).toBe(409);

    const badEmail = await request(app)
      .post("/api/clients")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Bad Email",
        email: "bad-email",
        phone: "9876543210",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.admin.id,
      });
    expect(badEmail.statusCode).toBe(400);

    const badPhone = await request(app)
      .post("/api/clients")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Bad Phone",
        email: "good@test.com",
        phone: "987-654",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.admin.id,
      });
    expect(badPhone.statusCode).toBe(400);
  });

  test("PATCH and PUT /api/clients/:id allow partial/full updates by ROLE_ADMIN only", async () => {
    const clientId = seeded.clients.client1.id;

    const forbidden = await request(app)
      .patch(`/api/clients/${clientId}`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ phone: "1112223333" });
    expect(forbidden.statusCode).toBe(403);

    const singleField = await request(app)
      .patch(`/api/clients/${clientId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ phone: "1112223333" });
    expect(singleField.statusCode).toBe(200);
    expect(singleField.body.phone).toBe("1112223333");
    expect(singleField.body.name).toBe("Client One");

    const invalidPhone = await request(app)
      .patch(`/api/clients/${clientId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ phone: "abc123" });
    expect(invalidPhone.statusCode).toBe(400);

    const fullUpdate = await request(app)
      .put(`/api/clients/${clientId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Client One Updated",
        email: "updated@test.com",
        phone: "9998887776",
        CompanyId: seeded.companies.google.id,
        UserId: seeded.users.normalUser.id,
      });
    expect(fullUpdate.statusCode).toBe(200);
    expect(fullUpdate.body.name).toBe("Client One Updated");
    expect(fullUpdate.body.CompanyId).toBe(seeded.companies.google.id);

    const notFound = await request(app)
      .patch("/api/clients/99999")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ phone: "1234567890" });
    expect(notFound.statusCode).toBe(404);
  });

  test("Custom query: Companies by employee range", async () => {
    const res = await request(app)
      .get("/api/companies/range?min=500&max=2000")
      .set("Authorization", `Bearer ${userToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe("ShopEasy");

    const badRange = await request(app)
      .get("/api/companies/range?min=5000&max=100")
      .set("Authorization", `Bearer ${userToken}`);
    expect(badRange.statusCode).toBe(400);
  });

  test("Custom query: Clients by user (direct & ClientUsers) and by company name", async () => {
    // admin owns Client One directly; normalUser is linked via active ClientUsers
    const byAdmin = await request(app)
      .get(`/api/clients/user/${seeded.users.admin.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(byAdmin.statusCode).toBe(200);
    expect(byAdmin.body).toHaveLength(1);
    expect(byAdmin.body[0].name).toBe("Client One");

    const byUserQuery = await request(app)
      .get(`/api/clients?userId=${seeded.users.normalUser.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(byUserQuery.statusCode).toBe(200);
    expect(byUserQuery.body).toHaveLength(1);
    expect(byUserQuery.body[0].companyName).toBe("Flipkart");

    // Soft-deleting the ClientUsers link removes normalUser's association
    await ClientUsers.destroy({
      where: {
        ClientId: seeded.clients.client1.id,
        UserId: seeded.users.normalUser.id,
      },
    });
    const afterSoftDelete = await request(app)
      .get(`/api/clients/user/${seeded.users.normalUser.id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(afterSoftDelete.statusCode).toBe(200);
    expect(afterSoftDelete.body).toHaveLength(0);

    // Search clients by company name (case-insensitive substring)
    const byCompany = await request(app)
      .get("/api/clients/search?companyName=flip")
      .set("Authorization", `Bearer ${userToken}`);
    expect(byCompany.statusCode).toBe(200);
    expect(byCompany.body).toHaveLength(1);
    expect(byCompany.body[0].companyName).toBe("Flipkart");

    const noMatch = await request(app)
      .get("/api/clients?companyName=nonexistent")
      .set("Authorization", `Bearer ${userToken}`);
    expect(noMatch.statusCode).toBe(200);
    expect(noMatch.body).toHaveLength(0);
  });

  test("GET /api/companies returns companies with relatedCompany and users", async () => {
    const res = await request(app)
      .get("/api/companies")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.statusCode).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(4);
    const amazon = res.body.find((c) => c.name === "Amazon");
    expect(amazon.users).toHaveLength(1);
    const shopEasy = res.body.find((c) => c.name === "ShopEasy");
    expect(shopEasy.relatedCompany.name).toBe("Flipkart");
  });

  test("Error handling: unknown route returns 404", async () => {
    const res = await request(app).get("/api/does-not-exist");
    expect(res.statusCode).toBe(404);
  });
});
