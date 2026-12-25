const { Sequelize } = require("sequelize");

const storage =
  process.env.DB_STORAGE ||
  (process.env.NODE_ENV === "test" ? ":memory:" : "./database.sqlite");

const sequelize = new Sequelize({
  dialect: "sqlite",
  storage,
  logging: false,
});

// Enforce foreign key constraints in SQLite on every connection
sequelize.addHook("afterConnect", async (connection) => {
  if (typeof connection.run === "function") {
    await new Promise((resolve, reject) => {
      connection.run("PRAGMA foreign_keys = ON;", (err) =>
        err ? reject(err) : resolve()
      );
    });
  }
});

module.exports = sequelize;
