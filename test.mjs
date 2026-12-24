import { randomBytes, pbkdf2Sync } from "node:crypto";
import { readFileSync } from "node:fs";
import newman from "newman";
const password = randomBytes(24).toString("hex");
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
process.env.TEST_RUN = "yes";
delete process.env.BREVO_API_KEY;
delete process.env.BOOKING_ORIGIN;
delete process.env.SQLITE_FILE;
delete process.env.RENDER;
const app = (await import("./server.mjs")).default;
const server = app.listen(0, "127.0.0.1", async () => {
  const login = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/appointments",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", email: "admin", password }),
    },
  );
  const { token: key } = await login.json();
  const seed = await fetch(
    "http://127.0.0.1:" + server.address().port + "/api/appointments",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-studio-key": key },
      body: JSON.stringify({
        action: "save-upi",
        upi: "test@invalid",
        payee: "Test Only",
      }),
    },
  );
  if (!seed.ok) {
    server.close();
    throw Error("Unable to configure temporary UPI test account");
  }
  newman.run(
    {
      collection: JSON.parse(readFileSync("Nisha.postman_collection.json")),
      envVar: [
        { key: "baseUrl", value: "http://127.0.0.1:" + server.address().port },
        { key: "ownerKey", value: key },
      ],
      reporters: ["cli"],
      color: "off",
    },
    (err, summary) => {
      server.close();
      if (err || summary.run.failures.length) process.exitCode = 1;
    },
  );
});
