import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
for (const k of ["BOOKING_ORIGIN", "SQLITE_FILE", "RENDER", "BREVO_FROM_EMAIL"])
  delete process.env[k];
Object.assign(process.env, {
  TEST_RUN: "1",
  BREVO_API_KEY: "mock-only",
  OWNER_EMAIL: "owner@example.invalid",
});
const adminPassword = randomUUID();
const { pbkdf2Sync } = await import("node:crypto");
process.env.ADMIN_SALT = randomUUID();
let hash = Buffer.from(adminPassword);
for (let i = 0; i < 6; i++)
  hash = pbkdf2Sync(
    hash,
    process.env.ADMIN_SALT + ":" + i,
    100000,
    32,
    "sha256",
  );
process.env.ADMIN_DIGEST = hash.toString("hex");
const app = (await import("./server.mjs")).default;
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const api = "http://127.0.0.1:" + server.address().port + "/api/appointments";
const local = globalThis.fetch;
const sends = [];
let outage = false;
globalThis.fetch = async (url, opts) => {
  assert.equal(url, "https://api.brevo.com/v3/smtp/email");
  assert.equal(opts.headers["api-key"], "mock-only");
  const body = JSON.parse(opts.body);
  sends.push(body);
  if (outage) throw Error("offline");
  return Response.json({ messageId: randomUUID() }, { status: 201 });
};
async function post(data, status = 200, token = "") {
  const r = await local(api, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { "x-customer-session": token } : {}),
    },
    body: JSON.stringify(data),
  });
  assert.equal(r.status, status);
  return r.json();
}
try {
  assert.equal((await post({ action: "studio" })).emailEnabled, true);
  await post({ action: "business", testOwnerMail: true }, 403);
  assert.equal(sends.length, 0);
  const admin = await post({
    action: "login",
    email: "admin",
    password: adminPassword,
  });
  const test = await local(api, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-studio-key": admin.token,
    },
    body: JSON.stringify({
      action: "business",
      testOwnerMail: true,
      email: "wrong@example.invalid",
    }),
  });
  assert.equal((await test.json()).testResult, "accepted");
  assert.equal(sends.length, 1);
  assert.equal(sends.pop().to[0].email, process.env.OWNER_EMAIL);
  const reg = {
    action: "register",
    email: "client@example.invalid",
    name: "Test",
    password: randomUUID(),
  };
  const user = await post(reg);
  assert.equal(user.emailStatus, "accepted");
  assert.deepEqual(
    sends.map((x) => x.tags[0]),
    ["welcome", "owner-registration"],
  );
  assert.equal(sends[1].to[0].email, process.env.OWNER_EMAIL);
  await post(reg, 409);
  await post({ ...reg, action: "login" });
  assert.equal(sends.length, 2);
  const booking = {
    name: "Guest",
    service: "Bridal",
    venue: "Venue",
    day: "2036-01-01",
    time: "10:00",
    phone: "0000000000",
    email: "guest@example.invalid",
  };
  const guest = await post(booking, 201);
  const code = sends.find((x) => x.tags[0] === "booking-code");
  assert.equal(code.to[0].email, booking.email);
  assert.ok(
    code.textContent.includes(guest.id) && code.htmlContent.includes(guest.id),
  );
  assert.ok(
    !sends
      .find((x) => x.tags[0] === "owner-booking")
      .textContent.includes(guest.id),
  );
  await post(booking, 409);
  await post(
    { ...booking, email: "bad@example.com\nBcc: test@example.org" },
    400,
  );
  assert.equal(sends.length, 4);
  const signed = await post({ ...booking, day: "2036-02-01" }, 201, user.token);
  assert.equal(
    sends.find((x) => x.textContent.includes(signed.id)).to[0].email,
    reg.email,
  );
  assert.equal(sends.length, 6);
  outage = true;
  const saved = await post({ ...booking, day: "2036-03-01" }, 201);
  assert.equal(saved.emailStatus, "unknown");
  assert.equal(
    (await post({ action: "track", id: saved.id })).status,
    "Requested",
  );
  delete process.env.BREVO_API_KEY;
  assert.equal(
    (await post({ ...booking, day: "2036-04-01" }, 201)).emailStatus,
    "disabled",
  );
  assert.equal(sends.length, 8);
  assert.ok(!JSON.stringify(sends).includes(reg.password));
  console.log("Email checks passed · mock provider only");
} finally {
  globalThis.fetch = local;
  server.close();
}
