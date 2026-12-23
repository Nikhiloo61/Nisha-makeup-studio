import { env } from "./storage.ts";
import { menu, times, today, starts, mins, options } from "./menu.ts";
export const dynamic = "force-dynamic";
const out = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => out({ error }, status);
async function owner(r: Request) {
  const key = r.headers.get("x-studio-key");
  if (!key) return false;
  if (!/^admin_[a-f0-9]{64}$/.test(key)) return false;
  const row = await env
    .DB!.prepare(
      "SELECT id FROM sessions WHERE id=? AND customer=? AND expires>?",
    )
    .bind(
      hex(await crypto.subtle.digest("SHA-256", encode(key))),
      adminId,
      Date.now(),
    )
    .first();
  return !!row;
}
const adminId = "admin-v2";
async function ownerPassword(password: string) {
  const salt = process.env.ADMIN_SALT,
    expected = process.env.ADMIN_DIGEST;
  if (!salt || !expected || password.length > 128) return false;
  return (await digest(password, salt)) === expected;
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
    .first() as any;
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
    if (
      typeof b.password !== "string" ||
      !b.password ||
      !(await ownerPassword(b.password))
    )
      return fail("Check your username and password.", 401);
    return startSession(adminId, "Nisha Makeover", "");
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
  const isAdmin = id === adminId;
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
  if (b.photo && !jpeg(b.photo)) return fail("Use a valid JPEG.");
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

const getRecord = async (id: string) =>
  JSON.parse(
    (
      (await env
        .DB!.prepare("SELECT data FROM studio_records WHERE id=?")
        .bind(id)
        .first()) as any
    )?.data || "{}",
  );
async function saveRecord(id: string, kind: string, value: any) {
  await env
    .DB!.prepare(
      "INSERT OR REPLACE INTO studio_records(id,kind,data,created) VALUES(?,?,?,?)",
    )
    .bind(id, kind, JSON.stringify(value), Date.now())
    .run();
}
async function records(kind: string) {
  return (
    await env
      .DB!.prepare(
        "SELECT id,data,created FROM studio_records WHERE kind=? ORDER BY created DESC LIMIT 100",
      )
      .bind(kind)
      .all()
  ).results.map((x: any) => ({
    ...JSON.parse(x.data),
    id: x.id,
    created: x.created,
  }));
}
const num = (n: any, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const str = (v: any, n = 180) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= n;
const jpeg = (v: any) => {
  try {
    if (!str(v, 390000) || !v.startsWith("data:image/jpeg;base64,/9j/"))
      return false;
    const d = atob(v.slice(23));
    return (
      d.length > 100 && d.endsWith("\xff\xd9") && /\xff[\xc0\xc1\xc2]/.test(d)
    );
  } catch {
    return false;
  }
};
const validDate = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
function allowed(c: any, d: string, t: string, m: number) {
  return (
    str(d, 10) &&
    str(t, 5) &&
    validDate(d) &&
    validTime(t) &&
    starts(c).includes(t) &&
    !c.blocked?.split(/[,\s]+/).includes(d) &&
    Date.parse(d + "T" + t + ":00+05:30") > Date.now() &&
    mins(t) + m <= 1440
  );
}
const startSQL =
  "(CAST(substr(time,1,2) AS INTEGER)*60+CAST(substr(time,4,2) AS INTEGER))";
const availableSQL =
  "NOT EXISTS (SELECT 1 FROM bookings WHERE day=? AND id<>? AND slot IS NOT NULL AND " +
  startSQL +
  "<? AND " +
  startSQL +
  "+minutes>?)";
function range(day: string, id: string, time: string, minutes: number) {
  return [day, id, mins(time) + minutes, mins(time)];
}
async function extra(r: Request, b: any) {
  const db = env.DB!,
    { action, id } = b;
  const cfg = await getRecord("site");
  if (action === "recovery") {
    const u = await customer(r);
    if (!u) return fail("Sign in first.", 401);
    const row: any = await db
      .prepare("SELECT salt,digest FROM customers WHERE id=?")
      .bind(u.id)
      .first();
    if (!str(b.old, 128) || (await digest(b.old, row.salt)) !== row.digest)
      return fail("Check current password.");
    const code = random();
    await saveRecord("reset:" + u.id, "reset", {
      hash: hex(await crypto.subtle.digest("SHA-256", encode(code))),
    });
    return out({ code });
  }
  if (action === "reset") {
    if (
      !str(b.email, 200) ||
      !str(b.next, 128) ||
      b.next.length < 10 ||
      !str(b.code, 32)
    )
      return fail("Check your details.");
    const u: any = await db
      .prepare("SELECT id FROM customers WHERE email=?")
      .bind(b.email.trim().toLowerCase())
      .first();
    const hash = hex(await crypto.subtle.digest("SHA-256", encode(b.code)));
    const del = await db
      .prepare("DELETE FROM studio_records WHERE id=? AND data=? AND created>?")
      .bind(
        "reset:" + (u?.id || ""),
        JSON.stringify({ hash }),
        Date.now() - 30 * 86400000,
      )
      .run();
    if (!del.meta.changes || !u)
      return fail("Invalid or expired recovery code.");
    const salt = random();
    await db
      .prepare("DELETE FROM studio_records WHERE id=?")
      .bind("reset:" + u.id)
      .run();
    await db
      .prepare("UPDATE customers SET salt=?,digest=? WHERE id=?")
      .bind(salt, await digest(b.next, salt), u.id)
      .run();
    await db.prepare("DELETE FROM sessions WHERE customer=?").bind(u.id).run();
    return out({ ok: true });
  }
  if (action === "studio") {
    const images = (
      await db
        .prepare("SELECT id,created FROM studio_records WHERE kind='image'")
        .all()
    ).results;
    for (const x of images as any[])
      cfg[x.id] = "/api/appointments?image=" + x.id + "&v=" + x.created;
    const reviews = (await records("published")).map(
      ({ text, rating, service }) => ({ text, rating, service }),
    );
    const { couponCode, couponLimit, couponEnd, couponRate, ...site } = cfg;
    return out({ ...site, reviews });
  }
  if (action === "preferences" || action === "password") {
    const u = await customer(r);
    if (!u) return fail("Please sign in.", 401);
    if (action === "password") {
      const row: any = await db
        .prepare("SELECT salt,digest FROM customers WHERE id=?")
        .bind(u.id)
        .first();
      if (
        !str(b.old, 128) ||
        !str(b.next, 128) ||
        b.next.length < 10 ||
        (await digest(b.old, row.salt)) !== row.digest
      )
        return fail(
          "Check your password and enter at least ten new characters.",
        );
      const salt = random();
      await db
        .prepare("DELETE FROM studio_records WHERE id=?")
        .bind("reset:" + u.id)
        .run();
      await db
        .prepare("UPDATE customers SET salt=?,digest=? WHERE id=?")
        .bind(salt, await digest(b.next, salt), u.id)
        .run();
      await db
        .prepare("DELETE FROM sessions WHERE customer=?")
        .bind(u.id)
        .run();
      return out({ ok: true });
    }
    const before = await getRecord("client:" + u.id);
    if (b.image && !jpeg(b.image)) return fail("Invalid reference photo.");
    const data = {
      notes: String(b.notes || "").slice(0, 400),
      looks: Array.isArray(b.looks)
        ? b.looks.filter((i: any) => num(i, 0, 3)).slice(0, 4)
        : [],
      reference: b.remove ? null : b.image || before.reference || null,
    };
    await saveRecord("client:" + u.id, "private", data);
    return out(data);
  }
  if (action === "enquire") {
    if (!str(b.name, 80) || !/^\d{10}$/.test(b.phone) || !str(b.text, 500))
      return fail("Include a name, phone and message.");
    await saveRecord(random(), "enquiry", {
      name: b.name,
      phone: b.phone,
      text: b.text,
    });
    return out({ ok: true });
  }
  if (["change", "review", "submit-proof"].includes(action)) {
    if (!str(id, 32)) return fail("Missing private code");
    const row: any = await db
      .prepare("SELECT * FROM bookings WHERE id=?")
      .bind(id)
      .first();
    if (!row) return fail("Unknown booking.", 404);
    if (row.customer && row.customer !== (await customer(r))?.id)
      return fail("Sign in to your booking account.", 403);
    if (action === "review") {
      if (
        row.status !== "Completed" ||
        !num(b.rating, 1, 5) ||
        !str(b.text, 500)
      )
        return fail("Only completed appointments can be reviewed.");
      const res = await db
        .prepare("INSERT OR IGNORE INTO studio_records VALUES(?,?,?,?)")
        .bind(
          "review:" + id,
          "review",
          JSON.stringify({
            text: b.text,
            rating: b.rating,
            service: row.service,
          }),
          Date.now(),
        )
        .run();
      return res.meta.changes
        ? out({ ok: true })
        : fail("Already reviewed.", 409);
    }
    if (action === "change") {
      if (b.type !== "cancel" && !allowed(cfg, b.day, b.time, row.minutes))
        return fail("Select a valid appointment time.");
      const request = b.type === "cancel" ? "Cancel" : b.day + " " + b.time;
      const res = await db
        .prepare(
          "UPDATE bookings SET change=? WHERE id=? AND status NOT IN ('Cancelled','Completed')",
        )
        .bind(request, id)
        .run();
      return res.meta.changes
        ? out({ ok: true })
        : fail("Appointment closed.", 409);
    }
    if (
      !/^[a-zA-Z0-9-]{6,40}$/.test(b.reference) ||
      typeof b.reference !== "string" ||
      (b.image && !jpeg(b.image))
    )
      return fail("Use a valid transaction reference and JPEG.");
    try {
      const res = await db
        .prepare(
          "UPDATE bookings SET reference=?,proof=?,rejection=NULL WHERE id=? AND status='Awaiting payment' AND reference IS NULL",
        )
        .bind(b.reference.toUpperCase(), b.image || null, id)
        .run();
      return res.meta.changes
        ? out({ ok: true })
        : fail("Already submitted or payment unavailable.", 409);
    } catch {
      return fail("Reference already used.", 409);
    }
  }
  if (!(await owner(r))) return fail("Sign in as admin.", 403);
  if (action === "business")
    return out({
      cfg,
      reviews: [
        ...(await records("review")),
        ...(await records("published")).map((r: any) => ({ ...r, show: true })),
      ],
      enquiries: await records("enquiry"),
      audit: await records("audit"),
    });
  if (action === "proof")
    return out(
      await db
        .prepare("SELECT proof FROM bookings WHERE id=?")
        .bind(id)
        .first(),
    );
  if (action === "publish") {
    await db
      .prepare(
        "UPDATE studio_records SET kind=? WHERE id=? AND kind IN ('review','published')",
      )
      .bind(b.show ? "published" : "review", id)
      .run();
  } else if (action === "image") {
    if (!/^(look|before)[0-3]$/.test(id) || !jpeg(b.image))
      return fail("Invalid photo");
    await saveRecord(id, "image", b.image);
  } else if (action === "configure") {
    const c = b.cfg;
    if (
      !c ||
      typeof c !== "object" ||
      Array.isArray(c) ||
      JSON.stringify(c).length > 25000
    )
      return fail("Check settings.");
    const clean: any = {};
    for (const k of "headline accent intro about address phone instagram whatsapp banner policy faq hours blocked couponCode couponEnd title0 title1 title2 title3 category0 category1 category2 category3".split(
      " ",
    )) {
      if (c[k] && !str(c[k], k === "faq" ? 3000 : 700))
        return fail("Check " + k);
      clean[k] = c[k]?.trim() || "";
    }
    if (
      !starts(clean).every(validTime) ||
      starts(clean).length > 30 ||
      clean.blocked.split(/[,\s]+/).some((x: string) => x && !validDate(x)) ||
      !/^([0-9]{10,15})?$/.test(clean.whatsapp) ||
      !/^\+?[0-9 ]*$/.test(clean.phone) ||
      !/^[\w.]*$/.test(clean.instagram)
    )
      return fail("Check hours, blocked dates or contact details.");
    for (const [k, max] of Object.entries({
      travel: 100000,
      buffer: 360,
      advance: 1000000,
      deadline: 720,
      couponRate: 95,
      couponLimit: 10000,
    })) {
      if (!num(Number(c[k] || 0), 0, max)) return fail("Check " + k);
      clean[k] = Number(c[k] || 0);
    }
    if (
      clean.couponCode &&
      (!validDate(clean.couponEnd) || !clean.couponLimit || !clean.couponRate)
    )
      return fail("Set expiry, discount and usage limit.");
    clean.percent = !!c.percent;
    clean.guide = !!c.guide;
    if (clean.percent && clean.advance > 100)
      return fail("Percentage exceeds 100.");
    for (const x of await catalog()) {
      const p = c[x.id];
      if (!p) continue;
      if (
        !num(Number(p.minutes || 240), 15, 720) ||
        !num(Number(p.addPrice || 0), 0, 100000)
      )
        return fail("Check package duration and add-on.");
      clean[x.id] = {
        category: String(p.category || "").slice(0, 40),
        includes: String(p.includes || "").slice(0, 400),
        minutes: Number(p.minutes || 240),
        add: String(p.add || "").slice(0, 80),
        addPrice: Number(p.addPrice || 0),
        featured: !!p.featured,
      };
    }
    await saveRecord("site", "config", clean);
  } else return fail("Unknown operation.");
  await saveRecord(random(), "audit", { action });
  return out({ ok: true });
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
    const image = q.get("image") || "";
    const pic: any = /^(look|before)[0-3]$/.test(image)
      ? { photo: await getRecord(image) }
      : await db
          .prepare("SELECT photo FROM services WHERE id=?")
          .bind(q.get("image"))
          .first();
    if (typeof pic?.photo !== "string") return fail("Image not found.", 404);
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
      preferences: await getRecord("client:" + u.id),
      name: u.name,
      email: u.email,
      bookings: (
        await db
          .prepare(
            "SELECT id,service,day,time,status,amount,link,venue,quoted,change,reference,rejection,paid,refunded,ledger,due,packageInfo FROM bookings WHERE customer=? ORDER BY created DESC",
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
    if (!(await owner(r))) return fail("Please sign in again as admin.", 403);
    return out(
      (
        await db
          .prepare(
            "SELECT id,name,phone,venue,day,time,service,status,amount,quoted,created,minutes,change,reference,rejection,paid,refunded,ledger,due,packageInfo,coupon FROM bookings ORDER BY day,time,created",
          )
          .all()
      ).results,
    );
  }
  const day = q.get("day");
  const cfg = await getRecord("site"),
    minutes = Number(q.get("minutes") || 1);
  const rows = (
    await db
      .prepare(
        "SELECT time,minutes FROM bookings WHERE day=? AND slot IS NOT NULL",
      )
      .bind(day || today())
      .all()
  ).results;
  return out({
    times: starts(cfg),
    unavailable: starts(cfg).filter(
      (t) =>
        !allowed(cfg, day || today(), t, minutes) ||
        rows.some(
          (x: any) =>
            mins(t) < mins(x.time) + x.minutes &&
            mins(t) + minutes > mins(x.time),
        ),
    ),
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
  if (
    ["login", "reset", "register"].includes(action) &&
    r.headers.get("cf-connecting-ip")
  ) {
    const bucket = Math.floor(Date.now() / 60000);
    const ip = hex(
      await crypto.subtle.digest(
        "SHA-256",
        encode(bucket + ":" + r.headers.get("cf-connecting-ip")),
      ),
    );
    const result = await db
      .prepare(
        "INSERT INTO studio_records VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=CAST(data AS INTEGER)+1 WHERE CAST(data AS INTEGER)<18",
      )
      .bind("rate:" + ip, "rate", "1", Date.now())
      .run();
    if (!result.meta.changes) return fail("Please try again in a minute.", 429);
    await db
      .prepare("DELETE FROM studio_records WHERE kind='rate' AND created<?")
      .bind(Date.now() - 120000)
      .run();
  }
  if (action === "save-service") {
    const result = await saveService(r, b);
    if (result.ok) await saveRecord(random(), "audit", { action });
    return result;
  }
  if (
    [
      "reset",
      "recovery",
      "studio",
      "configure",
      "change",
      "review",
      "publish",
      "enquire",
      "image",
      "preferences",
      "password",
      "business",
      "submit-proof",
      "proof",
    ].includes(action)
  )
    return extra(r, b);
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
    await saveRecord(random(), "audit", { action });
    return out({ payment: { upi, payee } });
  }
  if (action) {
    if (typeof id !== "string" || !/^([0-9a-f]{32})$/.test(id))
      return fail("Invalid booking code.");
    if (action === "track") {
      const item = await db
        .prepare(
          "SELECT service,day,time,status,amount,link,quoted,change,rejection,reference IS NOT NULL AS submitted,due,paid,refunded FROM bookings WHERE id=?",
        )
        .bind(id)
        .first();
      return item
        ? out(await customerBooking(item))
        : fail("Booking not found.", 404);
    }
    if (!(await owner(r))) return fail("Please sign in again as admin.", 403);
    const row: any = await db
      .prepare("SELECT * FROM bookings WHERE id=?")
      .bind(id)
      .first();
    if (!row) return fail("Unknown booking.", 404);
    const cfg = await getRecord("site");
    let sql, values;
    const entry = (kind: string, amount: number) =>
      JSON.stringify({ kind, amount, at: Date.now() });
    const paid = row.paid ?? (row.status === "Confirmed" ? row.amount : 0);
    if (action === "reject") {
      if (!str(b.reason, 200)) return fail("Provide a rejection reason.");
      sql =
        "UPDATE bookings SET reference=NULL,proof=NULL,rejection=? WHERE id=? AND status='Awaiting payment' AND reference IS NOT NULL";
      values = [b.reason, id];
    } else if (action === "complete") {
      sql =
        "UPDATE bookings SET status='Completed' WHERE id=? AND status='Confirmed' AND datetime(day||' '||time,'+'||minutes||' minutes')<=datetime(?)";
      values = [id, new Date(Date.now() + 19800000).toISOString().slice(0, 19)];
    } else if (action === "balance" || action === "refund") {
      const refund = action === "refund";
      if (
        !str(b.receipt, 48) ||
        JSON.parse(row.ledger).some((z: any) => z.receipt === b.receipt)
      )
        return fail("Provide a unique receipt reference.");
      if (
        !num(b.amount, 1, refund ? paid - row.refunded : row.quoted - paid) ||
        (!refund && !["Confirmed", "Completed"].includes(row.status))
      )
        return fail("Invalid payment amount.");
      sql =
        "UPDATE bookings SET paid=?,refunded=?,ledger=json_insert(ledger,'$[#]',json(?)) WHERE id=? AND ledger=? AND status=?";
      values = [
        paid + (refund ? 0 : b.amount),
        row.refunded + (refund ? b.amount : 0),
        JSON.stringify({
          kind: action,
          amount: b.amount,
          at: Date.now(),
          receipt: b.receipt,
        }),
        id,
        row.ledger,
        row.status,
      ];
    } else if (action === "move") {
      if (
        !str(b.day, 10) ||
        !str(b.time, 5) ||
        !allowed(cfg, b.day, b.time, row.minutes)
      )
        return fail("Select a valid future time.");
      sql =
        "UPDATE bookings SET day=?,time=?,change=NULL,slot=CASE WHEN slot IS NULL THEN NULL ELSE ? END WHERE id=? AND status NOT IN ('Cancelled','Completed') AND " +
        availableSQL;
      values = [
        b.day,
        b.time,
        b.day + b.time,
        id,
        ...range(b.day, id, b.time, row.minutes),
      ];
    } else if (action === "dismiss") {
      sql = "UPDATE bookings SET change=NULL WHERE id=?";
      values = [id];
    } else if (action === "approve") {
      if (
        !Number.isSafeInteger(b.amount) ||
        b.amount < 1 ||
        b.amount > (row.quoted || 1000000) ||
        !allowed(cfg, row.day, row.time, row.minutes) ||
        b.link !== undefined
      )
        return fail("Enter an advance in whole rupees without a payment link.");
      if (!(await paymentDetails()))
        return fail(
          "Open UPI settings and save the studio’s payment details before approving.",
        );
      sql =
        "UPDATE bookings SET status='Awaiting payment',link=NULL,amount=?,due=?,slot=day||time WHERE id=? AND status='Requested' AND day=? AND time=? AND " +
        availableSQL;
      values = [
        b.amount,
        cfg.deadline ? Date.now() + cfg.deadline * 3600000 : null,
        id,
        row.day,
        row.time,
        ...range(row.day, id, row.time, row.minutes),
      ];
    } else if (action === "confirm") {
      sql =
        "UPDATE bookings SET status='Confirmed',paid=amount,ledger=json_insert(ledger,'$[#]',json(?)),link=NULL WHERE id=? AND status='Awaiting payment' AND reference IS ?";
      values = [entry("advance", row.amount), id, row.reference];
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
      if (result.meta.changes)
        await saveRecord(random(), "audit", { action, id });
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
  const cfg = await getRecord("site"),
    group = b.group ?? 1;
  if (!selected || !num(group, 1, 12) || (b.extra && !cfg[selected.id]?.add))
    return fail("Check package.");
  const { price, minutes } = options(cfg, selected, group, b.extra);
  const coupon = String(b.coupon || "")
    .trim()
    .toUpperCase();
  if (
    coupon &&
    (coupon !== cfg.couponCode?.toUpperCase() || cfg.couponEnd < today())
  )
    return fail("Invalid or expired coupon.");
  const total = coupon
    ? Math.max(1, Math.round((price * (100 - cfg.couponRate)) / 100))
    : price;
  if (b.total !== undefined && b.total !== price)
    return fail("Package changed. Please refresh.", 409);
  const info = [
    group + " guest(s)",
    b.extra ? cfg[selected.id].add : "",
    minutes + " min incl. buffer",
    coupon,
  ]
    .filter(Boolean)
    .join(" · ");

  if (
    ![name, phone, venue, day, time, service].every(
      (v) => typeof v === "string" && v.trim() && v.length <= 110,
    ) ||
    !/^\d{10}$/.test(phone) ||
    !selected ||
    !allowed(cfg, day, time, minutes) ||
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
      "INSERT INTO bookings (id,name,phone,venue,service,day,time,status,created,customer,quoted,minutes,packageInfo,coupon) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE " +
        availableSQL +
        " AND NOT EXISTS (SELECT 1 FROM bookings WHERE day=? AND time=? AND phone=? AND status='Requested') AND (?='' OR (SELECT COUNT(*) FROM bookings WHERE coupon=? AND status!='Cancelled')<?)",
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
      total,
      minutes,
      info,
      coupon,
      ...range(day, code, time, minutes),
      day,
      time,
      phone,
      coupon,
      coupon,
      cfg.couponLimit || 0,
    )
    .run();
  return res.meta.changes
    ? out({ id: code, status: "Requested", quoted: total }, 201)
    : fail("Slot unavailable, duplicate request or coupon limit reached.", 409);
}
