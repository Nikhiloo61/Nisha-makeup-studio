import assert from "node:assert/strict";
import { randomUUID, pbkdf2Sync } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
const db = new DatabaseSync(":memory:");
const schema = readFileSync("schema.sql", "utf8");
db.exec(schema.split("CREATE TABLE `studio_records`")[0]);
db.exec(
  "INSERT INTO bookings(id,name,phone,venue,service,day,time,status,created) VALUES('before','A','0','x','x','2020-01-01','10:00','Requested',0)",
);
db.exec(readFileSync("migrations/003.sql", "utf8"));
assert.equal(
  db.prepare("select minutes from bookings where id='before'").get().minutes,
  240,
);
const password = randomUUID();
let h = Buffer.from(password);
process.env.ADMIN_SALT = randomUUID();
for (let i = 0; i < 6; i++)
  h = pbkdf2Sync(h, process.env.ADMIN_SALT + ":" + i, 100000, 32, "sha256");
process.env.ADMIN_DIGEST = h.toString("hex");
delete process.env.SQLITE_FILE;
const { POST } = await import("./src/appointments.ts");
async function api(action, data = {}, token = "", status = 200) {
  const r = await POST(
    new Request("https://local/", {
      method: "POST",
      headers: { "content-type": "application/json", "x-studio-key": token },
      body: JSON.stringify({ ...data, action }),
    }),
  );
  const d = await r.json();
  assert.equal(r.status, status, action + " " + (d.error || ""));
  return d;
}
const { token } = await api("login", { email: "admin", password });
const admin = (action, data = {}, status = 200) =>
  api(action, data, token, status);
await api("business", {}, "", 403);
await admin("save-upi", { upi: "studio@invalid", payee: "Test" });
await admin("configure", {
  cfg: {
    base0: { minutes: 300 },
    blocked: "2036-01-02",
    couponCode: "YES",
    couponLimit: 1,
    couponRate: 10,
    couponEnd: "2036-01-01",
  },
});
const book = {
  name: "Client",
  service: "Bridal",
  time: "06:00",
  phone: "0000000000",
  day: "2036-01-01",
  venue: "Test",
};
await api("", { ...book, day: "2036-01-02" }, "", 400);
const one = await api("", { ...book, coupon: "yes" }, "", 201);
assert.equal(one.quoted, 16200);
await api("", { ...book, coupon: "yes", time: "10:00" }, "", 409);
const two = await api("", { ...book, time: "10:00" }, "", 201);
const results = await Promise.allSettled(
  [one, two].map((x) => admin("approve", { id: x.id, amount: 200 })),
);
assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
assert.match(
  String(results.find((x) => x.status === "rejected").reason),
  /Slot|Status/,
);
const { id } = [one, two][results.findIndex((x) => x.status === "fulfilled")];
await api("change", { id, day: "2036-01-04", time: "10:00" });
await admin("move", { id, day: "2036-01-04", time: "10:00" });
await api("submit-proof", { id, reference: "UTR123456" });
assert.equal((await api("track", { id })).status, "Awaiting payment");
await admin("reject", { id, reason: "Check reference" });
await api("submit-proof", { id, reference: "UTR1234567" });
await admin("confirm", { id });
await admin("confirm", { id }, 409);
await admin("balance", { id, receipt: "b1", amount: 500 });
await admin("refund", { id, receipt: "r1", amount: 701 }, 400);
await admin("refund", { id, receipt: "r2", amount: 100 });
await api("review", { id, text: "Too soon", rating: 5 }, "", 400);
await api("change", { id, type: "cancel" });
await admin("cancel", { id });
assert.equal((await api("track", { id })).refunded, 100);
console.log(
  "Migration, overlap, coupon, permissions, proof, ledger and requests passed",
);
const email = "reset@example.invalid";
const client = await api("register", { name: "User", email, password });
async function signed(action, data) {
  const res = await POST(
    new Request("https://local/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-customer-session": client.token,
      },
      body: JSON.stringify({ ...data, action }),
    }),
  );
  return res.json();
}
const { code } = await signed("recovery", { old: password });
const next = randomUUID();
await api("reset", { email, code, next });
await api("reset", { email, code, next }, "", 400);
await api("login", { email, password: next });
assert.ok((await signed("preferences", {})).error);
await api("enquire", { name: "A", phone: "0000000000", text: "Trial" });
assert.equal((await admin("business")).enquiries.length, 1);
console.log("Reset, revocation, enquiries passed");
