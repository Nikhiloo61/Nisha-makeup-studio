import assert from "node:assert/strict";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { once } from "node:events";
const password = randomBytes(24).toString("hex");
process.env.TEST_RUN = "1";
delete process.env.BREVO_API_KEY;
process.env.ADMIN_SALT = randomBytes(16).toString("hex");
let hash = Buffer.from(password);
for (let i = 0; i < 6; i++)
  hash = pbkdf2Sync(
    hash,
    process.env.ADMIN_SALT + ":" + i,
    100000,
    32,
    "sha256",
  );
process.env.ADMIN_DIGEST = hash.toString("hex");
for (const k of ["BOOKING_ORIGIN", "RENDER", "SQLITE_FILE"])
  delete process.env[k];
const app = (await import("./server.mjs")).default;
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port + "/api/appointments";
let owner;
async function api(body, token, status = 200, q = "") {
  const res = await fetch(url + q, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? {
            [token === owner && body?.action !== "logout"
              ? "x-studio-key"
              : "x-customer-session"]: token,
          }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.equal(res.status, status, body?.action || q);
  return res.json();
}
try {
  const reg = {
    action: "register",
    name: "Example",
    email: "demo@example.invalid",
    password: randomBytes(20).toString("hex"),
  };
  const login = { action: "login", email: "admin", password };
  await api({ ...login, password: "wrong-password" }, null, 401);
  await api({ ...reg, email: "admin", role: "admin" }, null, 400);
  const profile = await api(login);
  assert.equal(profile.role, "admin");
  owner = password;
  await api(null, owner, 403, "?admin=1");
  owner = profile.token;
  assert.notEqual(owner, password);
  await api(null, owner, 200, "?admin=1");
  const first = await api({ ...reg, role: "admin" });
  assert.equal(first.role, "client");
  await api(reg, null, 409);
  await api({ ...reg, action: "login", password: "bad-password" }, null, 401);
  const second = await api({ ...reg, email: "second@example.invalid" });
  await api(null, first.token, 403, "?admin=1");
  const svc = {
    action: "save-service",
    name: "Wedding trial",
    description: "Sample session",
    price: 1500,
    photo:
      "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==",
  };
  await api(svc, first.token, 403);
  const created = await api(svc, owner);
  const item = created.services.at(-1);
  assert.equal(item.name, svc.name);
  assert.equal(
    (await fetch(new URL(item.image, url))).headers.get("content-type"),
    "image/jpeg",
  );
  const booking = {
    name: "Demo",
    phone: "0000000000",
    venue: "Test",
    service: svc.name,
    day: "2035-12-21",
    time: "10:00",
    price: 1500,
  };
  const { id } = await api(booking, first.token, 201);
  const request = { action: "approve", id, amount: 400 };
  const data = { action: "save-upi", upi: "test@invalid", payee: "Studio QA" };
  await api(request, owner, 400);
  await api(data, first.token, 403);
  await api({ action: "get-upi" }, second.token, 403);
  await api({ ...data, upi: "bad id" }, owner, 400);
  await api(data, owner);
  assert.equal((await api({ action: "get-upi" }, owner)).payment.upi, data.upi);
  assert.equal((await api({ action: "track", id })).payment, null);
  await api(request, owner);
  assert.equal(
    (await api(null, first.token, 200, "?mine=1")).bookings[0].payment.upi,
    data.upi,
  );
  assert.equal((await api({ action: "track", id })).amount, 400);
  await api({ action: "confirm", id }, first.token, 403);
  await api({ action: "confirm", id }, owner);
  assert.equal((await api({ action: "track", id })).payment, null);
  await api(
    { ...svc, id: item.id, revision: item.revision, price: 2000, photo: null },
    owner,
  );
  await api(
    { ...svc, id: item.id, revision: item.revision, price: 3000 },
    owner,
    409,
  );
  await api({ ...booking, day: "2035-12-22" }, first.token, 409);
  const catalog = await api(null, null, 200, "?catalog=1");
  assert.equal(catalog.at(-1).price, 2000);
  const old = catalog[0];
  await api({ ...old, action: "save-service", price: 19500 }, owner);
  assert.equal((await api(null, null, 200, "?catalog=1"))[0].price, 19500);
  assert.equal(
    (await api(null, second.token, 200, "?mine=1")).bookings.length,
    0,
  );
  await api({ action: "logout" }, first.token);
  await api(null, first.token, 401, "?mine=1");
  const logged = await api({ ...reg, action: "login" });
  assert.equal(
    (await api(null, logged.token, 200, "?mine=1")).bookings[0].quoted,
    1500,
  );
  await api({ action: "logout" }, owner);
  await api(null, owner, 403, "?admin=1");
  await api({ action: "get-upi" }, owner, 403);
  console.log(
    "Passed account isolation, service uploads, pricing, booking history and logout.",
  );
} finally {
  server.close();
}
