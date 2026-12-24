// Server-only. Each successful creation produces exactly one notification per audience.
const site = "https://nisha-makeover-5nd1.onrender.com/";
const endpoint = "https://api.brevo.com/v3/smtp/email";

export function address(value) {
  if (typeof value !== "string" || value.length > 200 || /[\r\n]/.test(value))
    return "";
  const email = value.trim().toLowerCase();
  return /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(
    email,
  )
    ? email
    : "";
}

function config() {
  const key = process.env.BREVO_API_KEY?.trim();
  const owner = address(process.env.OWNER_EMAIL);
  const from = address(process.env.BREVO_FROM_EMAIL || owner);
  return { key, from, owner, enabled: Boolean(key && from && owner) };
}
const recent = [];
export function mailStatus() {
  return { configured: config().enabled, recent: recent.slice() };
}
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

function message(subject, lines, owner = false) {
  const link = owner ? site + "#account" : site;
  const button = owner ? "Open admin dashboard" : "Visit Nisha Makeover";
  return {
    subject,
    textContent: [
      subject,
      ...lines,
      button + " — " + link,
      "Nisha Makeover",
    ].join("\n\n"),
    htmlContent: `<div style="padding:28px;background:#fff9f2;color:#50232f;font:16px/1.6 Arial"><div style="max-width:520px;margin:auto"><small style="letter-spacing:3px">NISHA MAKEOVER</small><h1 style="font:32px Georgia">${escape(subject)}</h1>${lines.map((l) => "<p style='overflow-wrap:anywhere'>" + escape(l) + "</p>").join("")}<a style="display:inline-block;background:#50232f;color:white;padding:12px 18px;text-decoration:none" href="${link}">${button}</a></div></div>`,
  };
}

async function send(kind, email, body, settings) {
  let status = "failed";
  if (!email) return "missing";
  try {
    const reply = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5500),
      headers: {
        "api-key": settings.key,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: "Nisha Makeover", email: settings.from },
        to: [{ email }],
        tags: [kind],
        ...body,
      }),
    });
    if (reply.status === 201 && (await reply.json()).messageId)
      status = "accepted";
    else status = "failed-" + reply.status;
  } catch {
    // Avoid replaying an uncertain send or exposing private data in logs.
    status = "unknown";
  }
  const event = { kind, status, at: Date.now() };
  recent.unshift(event);
  recent.length = Math.min(recent.length, 30);
  console.info("Transactional mail", event);
  return status;
}

export async function notify(input, result, httpStatus, accountEmail) {
  const registered =
    input?.action === "register" && result?.role === "client" && result.token;
  const booking =
    !input?.action &&
    httpStatus === 201 &&
    result?.status === "Requested" &&
    /^[a-f0-9]{32}$/.test(result.id);
  if (!registered && !booking) return;
  const settings = config();
  if (!settings.enabled) return "disabled";
  if (registered) {
    const [client] = await Promise.all([
      send(
        "welcome",
        address(result.email),
        message("Welcome to Nisha Makeover", [
          "Your account is ready. Explore the looks, choose a service and request a date that works for you.",
          "Sign in to see your appointments and payment updates. Save a recovery code in Account settings to help you regain access later.",
          "If you didn’t create this account, please contact the studio.",
        ]),
        settings,
      ),
      send(
        "owner-registration",
        settings.owner,
        message(
          "New client registration",
          [
            "A new client account was created at Nisha Makeover. No appointment has been requested by this action.",
          ],
          true,
        ),
        settings,
      ),
    ]);
    return client;
  }
  const summary =
    input.service + " · " + input.day + " · " + input.time + " IST";
  const clientEmail = accountEmail
    ? accountEmail().catch(() => "")
    : Promise.resolve(input.email);
  const [client] = await Promise.all([
    clientEmail.then((email) =>
      send(
        "booking-code",
        address(email),
        message("We received your booking request", [
          summary,
          "Your private tracking code",
          result.id,
          "Select My booking on our website and paste this code. Keep it private.",
          "Your request is awaiting studio approval. Your appointment is not confirmed yet. No payment is due now.",
        ]),
        settings,
      ),
    ),
    send(
      "owner-booking",
      settings.owner,
      message(
        "New booking request",
        [
          summary,
          "Quoted amount · ₹" + Number(result.quoted).toLocaleString("en-IN"),
          "Open Appointments in your admin dashboard to review the client’s details and availability before approving.",
        ],
        true,
      ),
      settings,
    ),
  ]);
  return client;
}

export async function testOwnerMail() {
  const settings = config();
  if (!settings.enabled) return "disabled";
  return send(
    "owner-test",
    settings.owner,
    message(
      "Your studio email test",
      [
        "You requested this test from the Nisha Makeover admin dashboard. No booking was created.",
        "If this reached your inbox, the studio can send email to this address.",
      ],
      true,
    ),
    settings,
  );
}
