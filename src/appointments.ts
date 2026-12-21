import { env } from "./storage.ts";
import { menu, times, today } from "./menu.ts";
export const dynamic = "force-dynamic";
const out = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => out({ error }, status);
async function owner(r: Request) {
  const key = r.headers.get("x-studio-key");
  if (!key) return false;
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  return hash === process.env.OWNER_HASH;
}
export async function GET(r: Request) {
  const db = env.DB!;
  const q = new URL(r.url).searchParams;
  if (q.has("admin")) {
    if (!(await owner(r))) return fail("Check your studio key.", 403);
    return out(
      (
        await db
          .prepare("SELECT * FROM bookings ORDER BY day,time,created")
          .all()
      ).results,
    );
  }
  const day = q.get("day");
  return out({
    times,
    unavailable: (
      await db
        .prepare("SELECT time FROM bookings WHERE day=? AND slot IS NOT NULL")
        .bind(day || today())
        .all()
    ).results.map((x) => x.time),
  });
}
export async function POST(r: Request) {
  if (!r.headers.get("content-type")?.startsWith("application/json"))
    return fail("JSON required.", 415);
  const db = env.DB!;
  const raw = await r.text();
  if (raw.length > 3000) return fail("Request too large.");
  const b = await Promise.resolve()
    .then(() => JSON.parse(raw))
    .catch(() => null);
  if (!b || typeof b !== "object") return fail("Check your details.");
  const { id, action } = b;
  if (action) {
    if (typeof id !== "string" || !/^([0-9a-f]{32})$/.test(id))
      return fail("Invalid booking code.");
    if (action === "track") {
      const item = await db
        .prepare(
          "SELECT service,day,time,status,amount,link FROM bookings WHERE id=?",
        )
        .bind(id)
        .first();
      return item ? out(item) : fail("Booking not found.", 404);
    }
    if (!(await owner(r))) return fail("Check your studio key.", 403);
    let sql, values;
    if (action === "approve") {
      if (
        !Number.isInteger(b.amount) ||
        b.amount < 1 ||
        b.amount > 1000000 ||
        typeof b.link !== "string" ||
        !/^https:\/\/(?:rzp\.io|rzp\.co|razorpay\.me|pages\.razorpay\.com)\/[a-zA-Z0-9_\/-]+$/.test(
          b.link,
        )
      )
        return fail("Enter a valid advance and Razorpay link.");
      sql =
        "UPDATE bookings SET status='Awaiting payment',link=?,amount=?,slot=day||time WHERE id=? AND status='Requested'";
      values = [b.link, b.amount, id];
    } else if (action === "confirm") {
      sql =
        "UPDATE bookings SET status='Confirmed',link=NULL WHERE id=? AND status='Awaiting payment'";
      values = [id];
    } else if (action === "cancel") {
      sql =
        "UPDATE bookings SET status='Cancelled',slot=NULL,link=NULL WHERE id=? AND status IN ('Requested','Awaiting payment','Confirmed')";
      values = [id];
    } else return fail("Unknown action.");
    try {
      const result = await db
        .prepare(sql)
        .bind(...values)
        .run();
      return result.meta.changes
        ? out({ ok: true })
        : fail("Status changed. Refresh bookings.", 409);
    } catch (e) {
      if (String(e).includes("UNIQUE"))
        return fail("Slot already reserved.", 409);
      throw e;
    }
  }
  const { name, phone, venue, day, time, service } = b;
  if (
    ![name, phone, venue, day, time, service].every(
      (v) => typeof v === "string" && v.trim() && v.length <= 110,
    ) ||
    !/^\d{10}$/.test(phone) ||
    !menu.some((m) => m[0] === service) ||
    !times.includes(time) ||
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day ||
    Date.parse(day + "T" + time + ":00+05:30") <= Date.now()
  )
    return fail(
      "Choose a future slot and enter all details including a 10-digit phone number.",
    );
  const code = crypto.randomUUID().replaceAll("-", "");
  const res = await db
    .prepare(
      "INSERT INTO bookings (id,name,phone,venue,service,day,time,status,created) SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE day=? AND time=? AND (slot IS NOT NULL OR (phone=? AND status=?)))",
    )
    .bind(
      code,
      name.trim(),
      phone,
      venue.trim(),
      service,
      day,
      time,
      "Requested",
      Date.now(),
      day,
      time,
      phone,
      "Requested",
    )
    .run();
  return res.meta.changes
    ? out({ id: code, status: "Requested" }, 201)
    : fail("This slot is reserved or already requested by you.", 409);
}
