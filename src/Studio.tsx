import React, { useState, useEffect } from "react";
import { cash, received, Send, ist, call } from "./Tools";
import { starts, today } from "./menu";
const tabs = [
  "Overview",
  "Appointments",
  "Calendar",
  "Customers",
  "Services",
  "Packages",
  "Portfolio",
  "Payments",
  "UPI settings",
  "Reviews",
  "Offers",
  "Website content",
  "Analytics",
  "Notifications",
  "Settings",
];
export function Sidebar({ panel, select, view, switchView, reload }: any) {
  return (
    <aside>
      {tabs.map((x) => (
        <button
          key={x}
          aria-pressed={panel === x}
          onClick={() => {
            select(x);
            switchView(
              x === "Services"
                ? "manage"
                : x === "UPI settings"
                  ? "upi"
                  : "desk",
            );
            if (x === "Services") reload();
          }}
        >
          {x}
        </button>
      ))}
    </aside>
  );
}
const fields: any = {
  "Website content": {
    headline: "Headline",
    accent: "Accent line",
    intro: "Introduction",
    about: "Artist biography",
    address: "Address for Maps",
    phone: "Contact phone",
    instagram: "Instagram username",
    whatsapp: "WhatsApp with country code, digits only",
    faq: "FAQs · one question|answer per line",
    policy: "Booking and cancellation policies",
    guide: "Show look finder",
  },
  Settings: {
    hours: "Start times IST · comma-separated HH:MM",
    blocked: "Days off · YYYY-MM-DD separated by commas",
    buffer: "Travel buffer in minutes",
    travel: "Flat travel fee ₹",
    advance: "Suggested advance",
    percent: "Calculate as a percentage",
    deadline: "Payment deadline in hours · 0 for none",
  },
  Offers: {
    banner: "Seasonal banner",
    couponCode: "Coupon code · clear to disable",
    couponRate: "Discount %",
    couponLimit: "Usage limit",
    couponEnd: "Expiry date",
  },
  Packages: {
    category: "Category",
    minutes: "Minutes per person",
    includes: "Package inclusions",
    add: "Optional add-on",
    addPrice: "Add-on price ₹",
    featured: "Feature first",
  },
};
const dateStr = (d: Date) => d.toISOString().slice(0, 10);
function Calendar({ items, open, c }: any) {
  const [date, set] = useState(today()),
    [mode, range] = useState("Month");
  const start = new Date(date);
  if (mode === "Month") start.setUTCDate(1);
  if (mode === "Week")
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const count =
    mode === "Month"
      ? new Date(
          Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
        ).getUTCDate()
      : mode === "Week"
        ? 7
        : 1;
  return (
    <>
      <div className="row">
        <input
          type="date"
          value={date}
          onChange={(e) => set(e.target.value || today())}
        />
        {["Month", "Week", "Day"].map((x) => (
          <button key={x} aria-pressed={mode === x} onClick={() => range(x)}>
            {x}
          </button>
        ))}
      </div>
      <div className={"calendar " + mode}>
        {Array.from({ length: count }, (_, i) => {
          const day = dateStr(new Date(+start + i * 86400000));
          return (
            <div
              key={day}
              style={
                i === 0 && mode === "Month"
                  ? { gridColumnStart: ((start.getUTCDay() + 6) % 7) + 1 }
                  : {}
              }
            >
              <b>
                {new Date(day).toLocaleDateString("en-IN", {
                  weekday: "short",
                  day: "numeric",
                  timeZone: "UTC",
                })}
              </b>
              {c.blocked?.split(/[,\s]+/).includes(day) && <p>Closed</p>}
              {items
                .filter((x: any) => x.day === day)
                .map((x: any) => (
                  <button
                    data-status={x.status}
                    key={x.id}
                    onClick={() => open(x.id)}
                  >
                    {x.time} {x.name} · {x.status}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
export default function Studio({
  panel,
  items,
  services,
  token,
  resize,
  reload,
  open,
}: any) {
  const [data, set] = useState<any>(),
    [testing, test] = useState(false),
    [msg, tell] = useState(""),
    [from, f] = useState(""),
    [to, t] = useState(""),
    [which, pick] = useState("base0");
  function load() {
    return call("business", {}, token)
      .then(set)
      .catch((e) => tell(e.message));
  }
  useEffect(() => {
    load();
  }, [panel]);
  if (!data) return <p>{msg || "Loading studio…"}</p>;
  const c = data.cfg,
    pack = panel === "Packages",
    v = pack ? c[which] || {} : c;
  const rows = items.filter(
    (x: any) => (!from || x.day >= from) && (!to || x.day <= to),
  );
  const sum = (fn: any) => rows.reduce((n: number, x: any) => n + fn(x), 0);
  const ledger = items.flatMap((x: any) =>
    JSON.parse(x.ledger || "[]").map((z: any) => ({
      ...z,
      service: x.service,
    })),
  );
  const month = ledger.reduce(
    (n: number, z: any) =>
      n +
      (dateStr(new Date(z.at + 19800000)).slice(0, 7) === today().slice(0, 7)
        ? (z.kind === "refund" ? -1 : 1) * z.amount
        : 0),
    0,
  );
  const names = [...new Set<string>(rows.map((x: any) => x.service))];
  async function refresh() {
    await load();
    await reload();
  }
  return (
    <section className="studio">
      <h3>{panel}</h3>
      {panel === "Calendar" && <Calendar items={items} open={open} c={c} />}
      {["Overview", "Analytics", "Payments", "Customers"].includes(panel) && (
        <>
          <div className="row">
            <label>
              From appointment
              <input
                type="date"
                value={from}
                onChange={(e) => f(e.target.value)}
              />
            </label>
            <label>
              To appointment
              <input
                type="date"
                value={to}
                onChange={(e) => t(e.target.value)}
              />
            </label>
          </div>
          <div className="metrics">
            {Object.entries({
              Bookings: rows.length,
              Upcoming: sum((x: any) =>
                Number(x.day >= today() && x.status === "Confirmed"),
              ),
              ...Object.fromEntries(
                [
                  "Requested",
                  "Awaiting payment",
                  "Confirmed",
                  "Cancelled",
                  "Completed",
                ].map((status) => [
                  status,
                  rows.filter((x: any) => x.status === status).length,
                ]),
              ),
              Received: cash(sum(received)),
              Refunds: cash(sum((x: any) => x.refunded)),
              Outstanding: cash(
                sum((x: any) =>
                  ["Confirmed", "Completed", "Awaiting payment"].includes(
                    x.status,
                  )
                    ? Math.max(0, x.quoted - received(x))
                    : 0,
                ),
              ),
            }).map(([k, n]) => (
              <div key={k}>
                {k}
                <strong>{String(n)}</strong>
              </div>
            ))}
          </div>
          <p>
            This month · net recorded transactions across all dates{" "}
            {cash(month)}
          </p>
          {["Analytics", "Overview"].includes(panel) && (
            <>
              {[
                ...names,
                ...new Set<string>(rows.map((x: any) => x.day.slice(0, 7))),
              ].map((k) => {
                const n = rows.filter(
                  (x: any) => x.service === k || x.day.slice(0, 7) === k,
                ).length;
                return (
                  <div key={k} className="row">
                    <meter min={0} max={rows.length} value={n} />
                    {k} · {n}
                  </div>
                );
              })}
            </>
          )}
          {["Payments", "Customers"].includes(panel) &&
            rows.map((x: any) => (
              <article key={x.id}>
                <button onClick={() => open(x.id)}>
                  {x.name} · {x.phone} · {x.day} · {x.service} ↗
                </button>
                <p>
                  {x.status} · {cash(received(x))} received · {cash(x.refunded)}{" "}
                  refunded
                </p>
                {JSON.parse(x.ledger).map((z: any) => (
                  <p key={z.at}>
                    {ist(z.at)} · {z.kind} {cash(z.amount)}
                  </p>
                ))}
              </article>
            ))}
        </>
      )}
      {panel === "Notifications" && data.mail && (
        <section>
          <h4>Email notifications</h4>
          <p>
            {data.mail.configured
              ? "Email settings saved. Check the provider’s logs for delivery."
              : "Email is off. Configure Brevo and the owner address in Render."}
          </p>
          {data.mail.configured && (
            <button
              className="line"
              disabled={testing}
              onClick={async () => {
                test(true);
                tell("");
                try {
                  const result = await call(
                    "business",
                    { testOwnerMail: true },
                    token,
                  );
                  set(result);
                  tell(
                    result.testResult === "accepted"
                      ? "Test accepted. Check your inbox and spam folder."
                      : "Email not confirmed. Check sender verification and Brevo logs.",
                  );
                } catch {
                  tell(
                    "Unable to confirm test. Check the provider logs before retrying.",
                  );
                } finally {
                  test(false);
                }
              }}
            >
              {testing ? "Sending…" : "Send test email to owner"}
            </button>
          )}
          <p role="status">{msg}</p>
          {data.mail.recent.length > 0 && (
            <>
              <small>Recent attempts since server startup</small>
              {data.mail.recent.map((e: any, i: number) => (
                <p key={i}>
                  {ist(e.at)} · {e.kind} · {e.status}
                </p>
              ))}
            </>
          )}
        </section>
      )}
      {["Overview", "Notifications"].includes(panel) && (
        <>
          <h4>Enquiries and activity</h4>
          {data.enquiries.map((x: any) => (
            <article key={x.id}>
              {x.name} · {x.phone}
              <p>{x.text}</p>
            </article>
          ))}
          {items
            .filter(
              (x: any) =>
                x.change ||
                x.status === "Requested" ||
                (x.reference && x.status === "Awaiting payment"),
            )
            .map((x: any) => (
              <p key={x.id}>
                <button onClick={() => open(x.id)}>
                  {x.name} · {x.change || x.status} ↗
                </button>
              </p>
            ))}
          {data.audit.slice(0, 20).map((x: any) => (
            <p key={x.id}>
              {ist(x.created)} · {x.action}
            </p>
          ))}
        </>
      )}
      {panel === "Reviews" && (
        <>
          {!data.reviews.length && <p>No reviews yet.</p>}
          {data.reviews.map((r: any) => (
            <article key={r.id}>
              {r.rating}/5 · {r.service}
              <p>{r.text}</p>
              <Send
                action="publish"
                id={r.id}
                token={token}
                label={r.show ? "Unpublish" : "Publish"}
                transform={() => ({ show: !r.show })}
                done={refresh}
              />
            </article>
          ))}
        </>
      )}
      {pack && (
        <select value={which} onChange={(e) => pick(e.target.value)}>
          {services.map((x: any) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      )}
      {fields[panel] && (
        <Send
          key={panel + which}
          action="configure"
          token={token}
          label="Save settings"
          done={refresh}
          transform={(d: any) => {
            for (const k of ["featured", "percent", "guide"])
              if (fields[panel][k]) d[k] = !!d[k];
            return { cfg: pack ? { ...c, [which]: d } : { ...c, ...d } };
          }}
        >
          {Object.entries(fields[panel]).map(([k, label]) => (
            <label key={k}>
              {String(label)}
              {["guide", "featured", "percent"].includes(k) ? (
                <input name={k} type="checkbox" defaultChecked={!!v[k]} />
              ) : ["intro", "about", "policy", "faq", "includes"].includes(
                  k,
                ) ? (
                <textarea name={k} defaultValue={v[k]} />
              ) : (
                <input
                  name={k}
                  type={k === "couponEnd" ? "date" : "text"}
                  defaultValue={v[k] ?? ""}
                />
              )}
            </label>
          ))}
        </Send>
      )}
      {panel === "Portfolio" &&
        [0, 1, 2, 3].map((i) => (
          <article key={i}>
            <b>Carousel and portfolio · {i + 1}</b>
            <Send
              action="configure"
              label="Save caption"
              token={token}
              transform={(d: any) => ({ cfg: { ...c, ...d } })}
              done={refresh}
            >
              <label>
                Caption
                <input name={"title" + i} defaultValue={c["title" + i]} />
              </label>
              <label>
                Category
                <input name={"category" + i} defaultValue={c["category" + i]} />
              </label>
            </Send>
            {["look", "before"].map((k) => (
              <Send
                key={k}
                action="image"
                id={k + i}
                token={token}
                resize={resize}
                done={refresh}
                label={
                  k === "look"
                    ? "Upload finished look"
                    : "Upload matching before photo"
                }
              >
                <input type="file" required accept="image/*" name="image" />
              </Send>
            ))}
          </article>
        ))}
    </section>
  );
}
export function Manage({ x, token, cfg, refresh }: any) {
  const [proof, show] = useState(""),
    [err, fail] = useState("");
  const req = x.change?.split(" ") || [];
  const props = { id: x.id, token, done: refresh };
  return (
    <>
      <p>
        {x.packageInfo} {x.change && " · Requested " + x.change}
      </p>
      {x.reference && (
        <>
          <p>Reference · {x.reference}</p>
          <button
            className="line"
            onClick={() =>
              call("proof", { id: x.id }, token)
                .then((d) =>
                  d.proof ? show(d.proof) : fail("No screenshot attached"),
                )
                .catch((e) => fail(e.message))
            }
          >
            View proof
          </button>
          {proof && <img width="100%" src={proof} alt="Payment proof" />}
          {err}
        </>
      )}
      {x.status === "Awaiting payment" && x.reference && (
        <Send {...props} label="Reject proof" action="reject">
          <input required name="reason" placeholder="Reason for rejection" />
        </Send>
      )}
      {!["Completed", "Cancelled"].includes(x.status) && (
        <details>
          <summary>Reschedule or review changes</summary>
          <Send {...props} action="move" label="Save new time">
            <input
              name="day"
              type="date"
              required
              defaultValue={req[1] ? req[0] : x.day}
            />
            <select name="time" defaultValue={req[1] || x.time}>
              {starts(cfg).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Send>
          {x.change && (
            <Send {...props} action="dismiss" label="Decline change" />
          )}
        </details>
      )}
      {x.status === "Confirmed" && (
        <Send {...props} label="Mark completed" action="complete" />
      )}
      {received(x) > 0 && (
        <details>
          <summary>Record payment or refund</summary>
          <p>
            Received {cash(received(x))} · Refunded {cash(x.refunded)}. Verify
            funds first. Entries only record transfers.
          </p>
          {["balance", "refund"].map((k) => (
            <Send
              key={k}
              {...props}
              action={k}
              label={"Record " + k}
              transform={(d: any) => ({
                amount: Number(d.amount),
                receipt: d.receipt.trim(),
              })}
            >
              <input
                name="receipt"
                required
                maxLength={48}
                placeholder="Receipt or transfer reference"
              />
              <input type="number" name="amount" min={1} required />
              <label>
                <input type="checkbox" required /> Transfer verified
              </label>
            </Send>
          ))}
        </details>
      )}
    </>
  );
}
