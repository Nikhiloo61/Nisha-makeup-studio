import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import newman from "newman";
const key = randomBytes(24).toString("hex");
process.env.OWNER_HASH = createHash("sha256").update(key).digest("hex");
process.env.TEST_RUN = "yes";
delete process.env.BOOKING_ORIGIN;
delete process.env.SQLITE_FILE;
delete process.env.RENDER;
const app = (await import("./server.mjs")).default;
const server = app.listen(0, "127.0.0.1", async () => {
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
