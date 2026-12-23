import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const db = new DatabaseSync(process.env.SQLITE_FILE || ":memory:");
if (!db.prepare("SELECT name FROM sqlite_master WHERE name='bookings'").get())
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
else if (
  !db
    .prepare("SELECT name FROM sqlite_master WHERE name='payment_settings'")
    .get()
)
  db.exec(
    "CREATE TABLE payment_settings(id INTEGER PRIMARY KEY,upi TEXT NOT NULL,payee TEXT NOT NULL)",
  );
if (
  !db
    .prepare("SELECT name FROM sqlite_master WHERE name='studio_records'")
    .get()
)
  db.exec(
    readFileSync(new URL("../migrations/003.sql", import.meta.url), "utf8"),
  );
export const env = {
  DB: {
    prepare(sql: string) {
      const stmt = db.prepare(sql);
      function bind(...args: any[]) {
        return {
          all: () => ({ results: stmt.all(...args) }),
          first: () => stmt.get(...args),
          run: () => ({ meta: stmt.run(...args) }),
        };
      }
      return { bind, ...bind() };
    },
  },
};
