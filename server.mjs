import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { GET, POST } from "./src/appointments.ts";
const app = express();
if (process.env.RENDER) app.set("trust proxy", 1);
app.use(helmet(), express.static("dist"));
app.get("/health", (_, res) => res.json({ ok: true }));
app.all(
  "/api/appointments",
  rateLimit({ windowMs: 60000, limit: 90 }),
  express.text({ type: "*/*", limit: "410kb" }),
  rateLimit({
    windowMs: 60000,
    limit: 12,
    skip(req) {
      try {
        return !["login", "reset", "register", "enquire"].includes(
          JSON.parse(req.body).action,
        );
      } catch {
        return true;
      }
    },
    message: { error: "Please wait a minute before retrying." },
  }),
  async (req, res) => {
    if (!["GET", "POST"].includes(req.method)) return res.sendStatus(405);
    const headers = {
      "content-type": req.get("content-type") || "",
      "x-studio-key": req.get("x-studio-key") || "",
    };
    if (req.get("x-customer-session"))
      headers["x-customer-session"] = req.get("x-customer-session");
    const url = new URL("http://localhost/api/appointments");
    for (const k of ["catalog", "image", "mine", "v", "minutes"])
      if (typeof req.query[k] === "string")
        url.searchParams.set(k, req.query[k]);
    if (req.query.admin !== undefined) url.searchParams.set("admin", "1");
    if (typeof req.query.day === "string")
      url.searchParams.set("day", req.query.day);
    const options = {
      method: req.method,
      headers,
      body: req.method === "POST" ? req.body : undefined,
    };
    let response;
    if (process.env.BOOKING_ORIGIN) {
      const target = new URL(
        "/api/appointments" + url.search,
        process.env.BOOKING_ORIGIN,
      );
      if (target.protocol !== "https:") return res.sendStatus(503);
      if (process.env.BOOKING_TOKEN)
        headers["OAI-Sites-Authorization"] =
          "Bearer " + process.env.BOOKING_TOKEN;
      response = await fetch(target, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
    } else {
      if (process.env.RENDER)
        return res.status(503).json({ error: "Database not configured" });
      response = await (req.method === "GET" ? GET : POST)(
        new Request(url, options),
      );
    }
    if (response.headers.get("content-type") === "image/jpeg")
      return res
        .set("Cache-Control", "public,max-age=3600")
        .type("image/jpeg")
        .send(Buffer.from(await response.arrayBuffer()));
    res
      .set("Cache-Control", "no-store")
      .status(response.status)
      .json(await response.json());
  },
);
app.use((err, req, res, next) =>
  res.status(503).json({ error: "Service unavailable. Please retry." }),
);
export default app;
if (!process.env.TEST_RUN) app.listen(Number(process.env.PORT || 3000));
