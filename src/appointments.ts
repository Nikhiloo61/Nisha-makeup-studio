import { env } from "./storage.ts";
import { menu, times, today } from "./menu.ts";
export const dynamic = "force-dynamic";
const out = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => out({ error }, status);
async function owner(r: Request) {
  const key = r.headers.get("x-studio-key");
  if (!key) return false;
  if (/^admin_[a-f0-9]{64}$/.test(key)) {
    const row = await env.DB!.prepare(
      "SELECT id FROM sessions WHERE id=? AND customer=? AND expires>?",
    ).bind(hex(await crypto.subtle.digest("SHA-256", encode(key))), "admin", Date.now()).first();
    return !!row;
  }
  return ownerPassword(key);
}
async function ownerPassword(key: string) {
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
    ),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  return hash === process.env.OWNER_HASH;
}
const random = () => crypto.randomUUID().replaceAll("-", "");
const encode = (s: string) => new TextEncoder().encode(s);
function hex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
async function digest(password: string, salt: string) {
  let bytes: BufferSource = encode(password);
  // Workers caps each PBKDF2 call at 100,000 rounds.
  for (let i = 0; i < 6; i++) {
    const key = await crypto.subtle.importKey("raw", bytes, "PBKDF2", false, [
      "deriveBits",
    ]);
    bytes = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: encode(salt + ":" + i),
        iterations: 100000,
      },
      key,
      256,
    );
  }
  return hex(bytes as ArrayBuffer);
}
async function sessionId(r: Request) {
  return hex(
    await crypto.subtle.digest(
      "SHA-256",
      encode(r.headers.get("x-customer-session") || ""),
    ),
  );
}
async function customer(r: Request) {
  if (!r.headers.has("x-customer-session")) return null;
  return env
    .DB!.prepare(
      "SELECT c.id,c.name,c.email FROM customers c JOIN sessions s ON s.customer=c.id WHERE s.id=? AND s.expires>?",
    )
    .bind(await sessionId(r), Date.now())
    .first() as Promise<any>;
}
async function account(r: Request, b: any) {
  const db = env.DB!;
  if (b.action === "logout") {
    await db
      .prepare("DELETE FROM sessions WHERE id=?")
      .bind(await sessionId(r))
      .run();
    return out({ ok: true });
  }
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const name = typeof b.name === "string" ? b.name.trim() : "";
  // Customer IDs are random hex. The reserved admin principal cannot be registered.
  if (email === "admin" && b.action === "login") {
    if (typeof b.password !== "string" || !b.password || !(await ownerPassword(b.password)))
      return fail("Check your username and password.", 401);
    return startSession("admin", "Nisha Makeover", "");
  }
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 200 ||
    typeof b.password !== "string" ||
    b.password.length < 10 ||
    b.password.length > 128
  )
    return fail("Enter a valid email and a password of 10–128 characters.");
  let u: any;
  if (b.action === "register") {
    if (!name || name.length > 80) return fail("Enter your name.");
    const salt = random();
    u = { id: random(), name, email };
    const result = await db
      .prepare(
        "INSERT OR IGNORE INTO customers(id,name,email,salt,digest) VALUES (?,?,?,?,?)",
      )
      .bind(u.id, name, email, salt, await digest(b.password, salt))
      .run();
    if (!result.meta.changes)
      return fail("This email is already registered. Please sign in.", 409);
  } else {
    u = await db
      .prepare("SELECT * FROM customers WHERE email=?")
      .bind(email)
      .first();
    const d = await digest(b.password, u?.salt || random());
    if (!u || d !== u.digest)
      return fail("Check your email and password.", 401);
  }
  return startSession(u.id, u.name, email);
}
async function startSession(id: string, name: string, email: string) {
  const db = env.DB!;
  const isAdmin = id === "admin";
  const token = (isAdmin ? "admin_" : "") + random() + random();
  await db
    .prepare("DELETE FROM sessions WHERE expires<=?")
    .bind(Date.now())
    .run();
  await db
    .prepare("INSERT INTO sessions(id,customer,expires) VALUES (?,?,?)")
    .bind(
      hex(await crypto.subtle.digest("SHA-256", encode(token))),
      id,
      Date.now() + (isAdmin ? 8 : 24) * 3600000,
    )
    .run();
  return out({ token, name, email, role: isAdmin ? "admin" : "client" });
}
async function catalog() {
  const overrides: any[] = (
    await env
      .DB!.prepare(
        "SELECT id,name,price,description,revision,photo IS NOT NULL AS uploaded FROM services ORDER BY created",
      )
      .all()
  ).results;
  const all = new Map<string, any>(
    menu.map(([name, p, description], i) => [
      "base" + i,
      {
        id: "base" + i,
        name,
        price: Number(p.replaceAll(",", "")),
        description,
        image: "/look" + i + ".webp",
        revision: "initial",
      },
    ]),
  );
  for (const x of overrides)
    all.set(x.id, {
      ...x,
      image: x.uploaded
        ? "/api/appointments?image=" + x.id + "&v=" + x.revision
        : all.get(x.id)?.image,
    });
  return Array.from(all.values());
}
async function saveService(r: Request, b: any) {
  if (!(await owner(r))) return fail("Owner sign-in required.", 403);
  const list = await catalog();
  const prev = list.find((x) => x.id === b.id);
  if (b.id && !prev) return fail("Unknown service.", 404);
  if (prev && prev.revision !== b.revision)
    return fail("Service changed. Refresh before editing.", 409);
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (
    !name ||
    name.length > 55 ||
    !Number.isSafeInteger(b.price) ||
    b.price < 1 ||
    b.price > 1000000 ||
    typeof b.description !== "string" ||
    b.description.length > 260
  )
    return fail("Check service name, price and description.");
  if (
    list.some(
      (x) => x.id !== b.id && x.name.toLowerCase() === name.toLowerCase(),
    )
  )
    return fail("This service name is already used.", 409);
  if (!prev && !b.photo) return fail("Choose a service image.");
  if (
    b.photo &&
    (typeof b.photo !== "string" ||
      b.photo.length > 390000 ||
      !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(b.photo))
  )
    return fail("Please choose a smaller image.");
  const id = prev?.id || random();
  const result = await env
    .DB!.prepare(
      "INSERT INTO services (id,name,price,description,photo,created,revision) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, description=excluded.description, photo=COALESCE(excluded.photo,services.photo),revision=excluded.revision WHERE services.revision=?",
    )
    .bind(
      id,
      name,
      b.price,
      b.description.trim(),
      b.photo || null,
      Date.now(),
      random(),
      prev?.revision || "",
    )
    .run();
  if (!result.meta.changes)
    return fail("Refresh to see the latest service.", 409);
  return out({ id, services: await catalog() });
}

async function paymentDetails() {
  return await env
    .DB!.prepare("SELECT upi,payee FROM payment_settings WHERE id=1")
    .first();
}
async function customerBooking(item: any) {
  const { link, ...safe } = item;
  return {
    ...safe,
    payment: item.status === "Awaiting payment" ? await paymentDetails() : null,
  };
}
export async function GET(r: Request) {
  const db = env.DB!;
  const q = new URL(r.url).searchParams;
  if (q.has("catalog")) return out(await catalog());
  if (q.has("image")) {
    const pic: any = await db
      .prepare("SELECT photo FROM services WHERE id=?")
      .bind(q.get("image"))
      .first();
    if (!pic?.photo) return fail("Image not found.", 404);
    const data = Uint8Array.from(atob(pic.photo.split(",")[1]), (x) =>
      x.charCodeAt(0),
    );
    return new Response(data, {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }
  if (q.has("mine")) {
    const u = await customer(r);
    if (!u) return fail("Please sign in again.", 401);
    const pay = await paymentDetails();
    return out({
      name: u.name,
      email: u.email,
      bookings: (
        await db
          .prepare(
            "SELECT id,service,day,time,status,amount,link,venue,quoted FROM bookings WHERE customer=? ORDER BY created DESC",
          )
          .bind(u.id)
          .all()
      ).results.map((item: any) => {
        const { link, ...safe } = item;
        return {
          ...safe,
          payment: item.status === "Awaiting payment" ? pay : null,
        };
      }),
    });
  }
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
  if (raw.length > 400000) return fail("Request too large.");
  const b = await Promise.resolve()
    .then(() => JSON.parse(raw))
    .catch(() => null);
  if (!b || typeof b !== "object") return fail("Check your details.");
  const { id, action } = b;
  if (action === "save-service") return saveService(r, b);
  if (raw.length > 3000) return fail("Request too large.");
  if (["login", "register", "logout"].includes(action)) return account(r, b);
  if (action === "get-upi" || action === "save-upi") {
    if (!(await owner(r))) return fail("Owner login required.", 403);
    if (action === "get-upi") return out({ payment: await paymentDetails() });
    const upi = typeof b.upi === "string" ? b.upi.trim().toLowerCase() : "";
    const payee = typeof b.payee === "string" ? b.payee.trim() : "";
    if (
      !/^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$/.test(upi) ||
      !payee ||
      payee.length > 80 ||
      /[\x00-\x1f<>]/.test(payee)
    )
      return fail("Check your UPI ID and account name.");
    await db
      .prepare(
        "INSERT INTO payment_settings(id,upi,payee) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET upi=excluded.upi,payee=excluded.payee",
      )
      .bind(upi, payee)
      .run();
    return out({ payment: { upi, payee } });
  }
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
      return item
        ? out(await customerBooking(item))
        : fail("Booking not found.", 404);
    }
    if (!(await owner(r))) return fail("Check your studio key.", 403);
    let sql, values;
    if (action === "approve") {
      if (
        !Number.isSafeInteger(b.amount) ||
        b.amount < 1 ||
        b.amount > 1000000 ||
        b.link !== undefined
      )
        return fail("Enter an advance in whole rupees without a payment link.");
      if (!(await paymentDetails()))
        return fail(
          "Open UPI settings and save the studio’s payment details before approving.",
        );
      sql =
        "UPDATE bookings SET status='Awaiting payment',link=NULL,amount=?,slot=day||time WHERE id=? AND status='Requested'";
      values = [b.amount, id];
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
  const user = await customer(r);
  if (r.headers.has("x-customer-session") && !user)
    return fail("Session expired. Sign in again.", 401);
  const selected = (await catalog()).find((x) => x.name === b.service);
  if (selected && b.price !== undefined && b.price !== selected.price)
    return fail("Price changed. Refresh the page before booking.", 409);
  const { name, phone, venue, day, time, service } = b;
  if (
    ![name, phone, venue, day, time, service].every(
      (v) => typeof v === "string" && v.trim() && v.length <= 110,
    ) ||
    !/^\d{10}$/.test(phone) ||
    !selected ||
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
      "INSERT INTO bookings (id,name,phone,venue,service,day,time,status,created,customer,quoted) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM bookings WHERE day=? AND time=? AND (slot IS NOT NULL OR (phone=? AND status=?)))",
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
      user?.id || null,
      selected.price,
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
