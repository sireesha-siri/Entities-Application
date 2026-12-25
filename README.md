# Entities Application — RESTful API

A secure, tested RESTful API built with **Node.js**, **Express 5**, **SQLite**, and **Sequelize ORM** to manage `User`, `Company`, `Client`, and `ClientUsers` entities with JWT authentication, role-based access control (RBAC), regex input validation, custom SQL queries, and automated Jest/Supertest tests.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Setup & Environment Configuration](#setup--environment-configuration)
- [Running Tests](#running-tests)
- [Database Schema & ER Diagram](#database-schema--er-diagram)
- [Security & Validation Summary](#security--validation-summary)
- [API Endpoint Summary](#api-endpoint-summary)
- [API Documentation & Examples](#api-documentation--examples)

---

## Tech Stack

- **Runtime:** Node.js (v18+ recommended; tested on v24.14.1)
- **Framework:** Express `^5.2.1`
- **Database:** SQLite (`sqlite3 ^5.1.7`) with foreign keys enabled (`PRAGMA foreign_keys = ON`)
- **ORM:** Sequelize `^6.37.7`
- **Authentication:** JWT (`jsonwebtoken ^9.0.3`) + `bcryptjs ^3.0.3`
- **Configuration:** `dotenv ^17.3.1`
- **Testing:** Jest `^30.2.0` + Supertest `^7.2.2`

---

## Project Structure

```text
.
├── config/
│   └── database.js          # SQLite/Sequelize setup with DB_STORAGE & PRAGMA foreign_keys
├── controllers/
│   ├── clientController.js  # Client CRUD & custom search SQL queries
│   ├── companyController.js # Company listing & custom raw SQL queries
│   └── userController.js    # Auth, user CRUD, full replacement & profile lookup
├── middleware/
│   ├── authMiddleware.js    # Strict Bearer JWT verification
│   ├── errorMiddleware.js   # 404 & centralized Sequelize/JSON error handler
│   ├── loggerMiddleware.js  # HTTP request logger (disabled in test env)
│   └── roleMiddleware.js    # Role-based access control guard
├── models/
│   ├── Client.js            # Client entity (email/phone regex, unique CompanyId)
│   ├── ClientUsers.js       # Join entity (timestamps, paranoid deletedAt, active)
│   ├── Company.js           # Company entity (relatedCompany, indexes)
│   ├── User.js              # User entity (defaultScope excludes password)
│   └── index.js             # Associations & inverse relationships
├── routes/
│   ├── clientRoutes.js      # /api/clients routes
│   ├── companyRoutes.js     # /api/companies routes
│   └── userRoutes.js        # /api/users routes
├── tests/
│   └── entities.test.js     # Unit & functional Jest + Supertest suite
├── utils/
│   └── validators.js        # Email, phone, role, ID & employee range validators
├── .env.example             # Environment variable template
├── .gitignore
├── app.http                 # Ready-to-run REST Client requests
├── app.js                   # Express app wiring
├── seed.js                  # Reusable database seeder
└── server.js                # Entry point
```

---

## Setup & Environment Configuration

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and set a strong secret for `JWT_SECRET`:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `5000` | HTTP server port |
| `JWT_SECRET` | **Yes** | — | Secret key used to sign and verify JWT tokens |
| `JWT_EXPIRES_IN` | No | `1d` | JWT token expiration duration |
| `DB_STORAGE` | No | `./database.sqlite` | SQLite file path (`:memory:` in test mode) |
| `SEED_ADMIN_PASSWORD` | No | `admin123` | Local seed password for `admin@test.com` |
| `SEED_USER_PASSWORD` | No | `user123` | Local seed password for `user@test.com` |

> Never commit `.env` or expose `JWT_SECRET` in source control.

### 3. Seed the database

```bash
node seed.js
```

Seeded sample data:

| Entity | Seeded Records |
| --- | --- |
| **Companies** | `Amazon` (E-commerce, 1,600,000 employees, revenue 500), `Google` (Technology, 200,000, revenue 400), `Flipkart` (E-commerce, 15,000, revenue 200), `ShopEasy` (E-commerce, 1,200, revenue 50, `relatedCompany → Flipkart`) |
| **Users** | `admin` (`admin@test.com`, `ROLE_ADMIN`, Amazon), `user` (`user@test.com`, `ROLE_USER`, Google) |
| **Clients** | `Client One` (`client1@test.com`, `9876543210`, Flipkart, owner: `admin`) |
| **ClientUsers** | `Client One ↔ user` (`active: true`) |

### 4. Start the server

```bash
npm start
# or for development with auto-reload:
npm run dev
```

Health check: `GET http://localhost:5000/health` → `{ "status": "ok" }`

---

## Running Tests

Tests run against an isolated in-memory SQLite database (`DB_STORAGE=:memory:`) so the development database is never modified.

```bash
npm test
```

The test suite verifies all four required assignment checks plus full CRUD, validation, RBAC, soft-delete, and custom SQL query behavior:
1. Only **1** company has more than `200,000` employees (`Amazon`).
2. A `ROLE_USER` cannot create another `User` (`403 Forbidden`).
3. A `Client` can be created correctly by `ROLE_ADMIN` (`201 Created`).
4. The max revenue query contains `Amazon` and `Google` and no other `E-commerce` company.

---

## Database Schema & ER Diagram

```mermaid
erDiagram
    COMPANY ||--o{ COMPANY : "relatedCompany"
    COMPANY ||--o{ USER : "users (inverse)"
    COMPANY ||--o| CLIENT : "assigned to (unique)"
    USER ||--o{ CLIENT : "owns"
    CLIENT ||--o{ CLIENT_USERS : "has"
    USER ||--o{ CLIENT_USERS : "linked via"

    COMPANY {
        int id PK
        string name UK "NOT NULL"
        string industry "NOT NULL"
        int employeeCount "NOT NULL, >= 0"
        float revenue "NOT NULL, >= 0"
        int relatedCompanyId FK "NULLABLE"
        datetime createdAt
        datetime updatedAt
    }

    USER {
        int id PK
        string username "NOT NULL"
        string email UK "NOT NULL, regex validated"
        string password "NOT NULL, bcrypt hashed"
        enum role "ROLE_ADMIN | ROLE_USER"
        int CompanyId FK "NULLABLE"
        datetime createdAt
        datetime updatedAt
    }

    CLIENT {
        int id PK
        string name "NOT NULL"
        string email "NOT NULL, regex validated"
        string phone "NOT NULL, digits-only regex"
        int UserId FK "NOT NULL"
        int CompanyId FK "NOT NULL, UNIQUE"
        datetime createdAt
        datetime updatedAt
    }

    CLIENT_USERS {
        int id PK
        int ClientId FK "NOT NULL"
        int UserId FK "NOT NULL"
        boolean active "NOT NULL, default true"
        datetime createdAt "Auto-set"
        datetime updatedAt "Auto-updated"
        datetime deletedAt "Auto-set on soft delete (paranoid)"
    }
```

### Notable Schema Features
- **Company → `users` inverse relation:** `Company.hasMany(User, { as: "users", foreignKey: "CompanyId" })`.
- **Company → `relatedCompany` self-reference:** `Company.belongsTo(Company, { as: "relatedCompany", foreignKey: "relatedCompanyId" })`.
- **One Client per Company:** Enforced both in controller logic (`409 Conflict`) and at the database level (`CompanyId UNIQUE`).
- **Soft-delete on `ClientUsers`:** Configured with `paranoid: true` so calling `.destroy()` automatically populates `deletedAt`.
- **Indexes:** Composite index on `Companies(industry, revenue)` and index on `Companies(employeeCount)`.
- **Password protection:** `User` `defaultScope` excludes `password`; only login explicitly opts into `User.scope("withPassword")`.

---

## Security & Validation Summary

- **Public registration (`POST /api/users/register`)** always assigns `ROLE_USER` and ignores any `role` supplied in the request body (prevents privilege escalation).
- **Admin-only mutations:** `POST /api/users`, `PUT /api/users/:id`, `POST /api/clients`, `PATCH /api/clients/:id`, and `PUT /api/clients/:id` require `ROLE_ADMIN`.
- **Profile access control:** `GET /user/profile` validates `email` with regex first (`400` on invalid/missing), then permits `ROLE_USER` to read only their own profile (`403` otherwise) while `ROLE_ADMIN` may query any valid email.
- **No credential leakage:** Password hashes are excluded from every API response; `login` uses `bcryptjs.compare` and returns `401` on invalid credentials.
- **SQL injection protection:** All custom SQL queries use parameterized Sequelize replacements (`:min`, `:max`, `:userId`, `:pattern`).
- **Mass assignment protection:** Controllers explicitly whitelist allowed request fields.
- **Regex validation:**
  - Email: `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`
  - Phone: `/^[0-9]+$/`

---

## API Endpoint Summary

| Method | Endpoint | Auth | Role | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | No | Public | Health check |
| `POST` | `/api/users/register` | No | Public | Register a new `ROLE_USER` account |
| `POST` | `/api/users/login` | No | Public | Authenticate and obtain JWT token |
| `POST` | `/api/users` | Yes | `ROLE_ADMIN` | Create a user with specified role |
| `GET` | `/api/users` | Yes | Any | List users (supports `?username=` filter) |
| `PUT` | `/api/users/:id` | Yes | `ROLE_ADMIN` | Replace all fields of a user |
| `GET` | `/user/profile` | Yes | Self / `ROLE_ADMIN` | Get user profile by `?email=` (regex validated) |
| `GET` | `/api/users/profile` | Yes | Self / `ROLE_ADMIN` | Alias for `GET /user/profile` |
| `GET` | `/api/clients` | Yes | Any | List clients (supports `?userId=` & `?companyName=`) |
| `POST` | `/api/clients` | Yes | `ROLE_ADMIN` | Create a client (unique company enforced) |
| `PATCH` | `/api/clients/:id` | Yes | `ROLE_ADMIN` | Update one, multiple, or all client fields |
| `PUT` | `/api/clients/:id` | Yes | `ROLE_ADMIN` | Update one, multiple, or all client fields |
| `GET` | `/api/clients/user/:userId` | Yes | Any | Custom SQL: clients linked to a user |
| `GET` | `/api/clients/search` | Yes | Any | Custom SQL: search clients by `?companyName=` |
| `GET` | `/api/companies` | Yes | Any | List companies with `relatedCompany` & `users` |
| `GET` | `/api/companies/range` | Yes | Any | Custom SQL: companies in `?min=&max=` employee range |
| `GET` | `/api/companies/max-revenue` | Yes | Any | Raw SQL: max-revenue company per industry |
| `GET` | `/api/clients/companies/range` | Yes | Any | Alias for `/api/companies/range` |
| `GET` | `/api/clients/companies/max-revenue` | Yes | Any | Alias for `/api/companies/max-revenue` |

All protected endpoints expect the header:

```http
Authorization: Bearer <JWT_TOKEN>
```

---

## API Documentation & Examples

### 1. Public Registration — `POST /api/users/register`

Always creates a `ROLE_USER` (any supplied `role` field is ignored).

**Request:**
```json
{
  "username": "alice",
  "email": "alice@test.com",
  "password": "password123",
  "CompanyId": 2
}
```

**Response (`201 Created`):**
```json
{
  "id": 3,
  "username": "alice",
  "email": "alice@test.com",
  "role": "ROLE_USER",
  "CompanyId": 2,
  "createdAt": "2026-12-25T10:00:00.000Z",
  "updatedAt": "2026-12-25T10:00:00.000Z"
}
```

---

### 2. Login — `POST /api/users/login`

**Request:**
```json
{
  "email": "admin@test.com",
  "password": "<SEED_ADMIN_PASSWORD>"
}
```

**Response (`200 OK`):**
```json
{
  "token": "<JWT_TOKEN>",
  "user": {
    "id": 1,
    "username": "admin",
    "email": "admin@test.com",
    "role": "ROLE_ADMIN",
    "CompanyId": 1
  }
}
```

---

### 3. Create User (Admin Only) — `POST /api/users`

**Request:**
```json
{
  "username": "manager",
  "email": "manager@test.com",
  "password": "password123",
  "role": "ROLE_ADMIN",
  "CompanyId": 2
}
```

**Responses:** `201 Created`, `400 Bad Request` (validation), `403 Forbidden` (`ROLE_USER`), `404 Not Found` (invalid `CompanyId`), `409 Conflict` (duplicate email).

---

### 4. List Users — `GET /api/users`

Optional query parameter: `username` (case-insensitive substring match).

**Example:** `GET /api/users?username=admin`

**Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "username": "admin",
    "email": "admin@test.com",
    "role": "ROLE_ADMIN",
    "CompanyId": 1,
    "company": {
      "id": 1,
      "name": "Amazon",
      "industry": "E-commerce"
    }
  }
]
```

---

### 5. Replace User Fields (Admin Only) — `PUT /api/users/:id`

Replaces all fields of the user object. Required: `username`, `email`, `password`, `role`. Optional: `CompanyId` (defaults to `null` if omitted). Password is re-hashed with `bcryptjs`.

**Request:**
```json
{
  "username": "userUpdated",
  "email": "userupdated@test.com",
  "password": "newpassword123",
  "role": "ROLE_USER",
  "CompanyId": 2
}
```

**Responses:** `200 OK`, `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `409 Conflict`.

---

### 6. Get User Profile (Email Regex Validation) — `GET /user/profile?email=`

Required query parameter: `email` (must match `/^[^\s@]+@[^\s@]+\.[^\s@]+$/`).

**Example:** `GET /user/profile?email=user@test.com`

**Response (`200 OK`):**
```json
{
  "id": 2,
  "username": "user",
  "email": "user@test.com",
  "role": "ROLE_USER",
  "CompanyId": 2,
  "company": {
    "id": 2,
    "name": "Google",
    "industry": "Technology"
  }
}
```

**Invalid email (`400 Bad Request`):**
```json
{
  "message": "Invalid email address"
}
```

---

### 7. Create Client (Admin Only) — `POST /api/clients`

Required: `name`, `email`, `phone` (digits only), `CompanyId` (must not already be assigned to another client), `UserId`.

**Request:**
```json
{
  "name": "Client Two",
  "email": "client2@test.com",
  "phone": "9123456789",
  "CompanyId": 1,
  "UserId": 1
}
```

**Responses:** `201 Created`, `400 Bad Request`, `403 Forbidden`, `404 Not Found`, `409 Conflict` (`"Company is already assigned to another client"`).

---

### 8. Update Client Fields (Admin Only) — `PATCH /api/clients/:id` or `PUT /api/clients/:id`

Allows updating a single field, multiple fields, or the entire client object.

**Request (partial):**
```json
{
  "phone": "9999999999"
}
```

**Response (`200 OK`):** Returns the updated `Client` record.

---

### 9. Search Clients by User or Company Name

- By user (direct `Clients.UserId` OR active non-deleted `ClientUsers`):
  - `GET /api/clients/user/2`
  - `GET /api/clients?userId=2`
- By company name (case-insensitive substring match):
  - `GET /api/clients/search?companyName=flip`
  - `GET /api/clients?companyName=flip`

**Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "name": "Client One",
    "email": "client1@test.com",
    "phone": "9876543210",
    "UserId": 1,
    "CompanyId": 3,
    "companyName": "Flipkart",
    "companyIndustry": "E-commerce"
  }
]
```

---

### 10. Companies by Employee Range — `GET /api/companies/range?min=500&max=2000`

Returns companies with `employeeCount BETWEEN min AND max` ordered by `employeeCount ASC`.

**Response (`200 OK`):**
```json
[
  {
    "id": 4,
    "name": "ShopEasy",
    "industry": "E-commerce",
    "employeeCount": 1200,
    "revenue": 50,
    "relatedCompanyId": 3
  }
]
```

---

### 11. Max Revenue by Industry — `GET /api/companies/max-revenue`

Raw SQL query returning companies with the maximum revenue in each industry.

**Response (`200 OK`):**
```json
[
  {
    "id": 1,
    "name": "Amazon",
    "industry": "E-commerce",
    "employeeCount": 1600000,
    "revenue": 500,
    "relatedCompanyId": null
  },
  {
    "id": 2,
    "name": "Google",
    "industry": "Technology",
    "employeeCount": 200000,
    "revenue": 400,
    "relatedCompanyId": null
  }
]
```

---

## Error Responses

| Status | Meaning |
| --- | --- |
| `400` | Validation error, malformed JSON, invalid email/phone, invalid query params |
| `401` | Missing, invalid, or expired JWT token; invalid login credentials |
| `403` | Insufficient role permissions (e.g., `ROLE_USER` attempting admin action) |
| `404` | Resource or route not found |
| `409` | Conflict (duplicate email or company already assigned to another client) |
| `500` | Internal server error (stack traces are never exposed) |
