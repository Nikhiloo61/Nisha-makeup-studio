import { reserved } from "./practice";
import React, { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check } from "lucide-react";
import { times, today, starts, options } from "./menu";
export const demo = import.meta.env.VITE_STUDIO_DEMO === "true";
const fmt = (value: number) => "₹" + value.toLocaleString("en-IN");
const label = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
const clock = (t: string) => Number(t.slice(0, 2)) % 12 || 12;
const timeLabel = (t: string) =>
  clock(t) + t.slice(2) + " " + (Number(t.slice(0, 2)) >= 12 ? "PM" : "AM");
export function Booking({
  cfg,
  services,
  initial,
  client,
  auth,
  onSubmit,
  busy,
  onSignIn,
  loading,
  failed,
  retry,
}: any) {
  const [group, count] = useState(1),
    [extra, add] = useState(false),
    [coupon, discount] = useState("");
  const [step, go] = useState(-1),
    [choice, pick] = useState(initial),
    [day, date] = useState(""),
    [slot, choose] = useState(""),
    [free, setFree] = useState<string[]>([]),
    [status, update] = useState(""),
    [attempt, refresh] = useState(0);
  const [details, set] = useState({
    name: demo ? "Demo client" : client?.name || "",
    email: "",
    phone: demo ? "0000000000" : "",
    venue: demo ? "Demo studio" : "",
  });
  const service = services.find((s: any) => s.name === choice) || services[0];
  const { minutes, price } = options(cfg, service, group, extra);
  const pack = cfg[service.id] || {};
  function move(i: number) {
    go(i);
    document.querySelector("dialog")?.scrollTo(0, 0);
  }
  function setDate(d: string) {
    date(d);
    choose("");
    setFree([]);
    update(d ? "pending" : "");
    refresh((x) => x + 1);
  }
  useEffect(() => {
    if (!day) return;
    const abort = new AbortController();
    async function check() {
      try {
        let taken: string[] = demo ? reserved(day) : [];
        if (!demo) {
          const r = await fetch(
            "/api/appointments?day=" + day + "&minutes=" + minutes,
            {
              signal: abort.signal,
              cache: "no-store",
            },
          );
          if (!r.ok) throw Error();
          taken = ((await r.json()) as any).unavailable;
        }
        const available = starts(cfg).filter(
          (t) =>
            !taken.includes(t) &&
            Date.parse(day + "T" + t + ":00+05:30") > Date.now(),
        );
        if (!abort.signal.aborted) {
          setFree(available);
          update("ready");
        }
      } catch {
        if (!abort.signal.aborted) update("error");
      }
    }
    check();
    return () => abort.abort();
  }, [day, attempt, minutes]);
  const days = Array.from({ length: 7 }, (_, i) =>
    new Date(Date.parse(today()) + 86400000 * i).toISOString().slice(0, 10),
  );
  const valid =
    (step === -1 || (slot && free.includes(slot))) && !loading && !failed;
  return (
    <form
      className="wizard"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || busy) return;
        if (step < 2) {
          move(step + 1);
          return;
        }
        onSubmit({
          ...details,
          group,
          extra,
          coupon,
          total: price,
          day,
          time: slot,
          service: service.name,
          price: service.price,
        });
      }}
    >
      <h3>
        {
          [
            "Build your package",
            "Choose your appointment",
            "Your details",
            "Review your request",
          ][step + 1]
        }
      </h3>
      <div className="progress">
        {["Package", "Time", "Details", "Review"].map((n, i) => {
          const pos = i - 1;
          return (
            <button
              key={n}
              type="button"
              aria-current={step === pos ? "step" : undefined}
              disabled={pos >= step || busy}
              onClick={() => move(pos)}
            >
              {pos < step ? <Check /> : i + 1} {n}
            </button>
          );
        })}
      </div>
      <div className="summary">
        <img src={service.image} alt="" />
        <div>
          <b>{service.name}</b>
          <p>
            {fmt(price)} · {minutes} min incl. buffer
          </p>
          {step > 0 && (
            <div>
              {label(day)} · {timeLabel(slot)} IST
            </div>
          )}
        </div>
      </div>
      {step === -1 && (
        <>
          <label>
            Makeup service
            <select
              value={service.name}
              onChange={(e) => {
                pick(e.target.value);
                add(false);
                setDate("");
              }}
            >
              {services.map((s: any) => (
                <option key={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <p>
            {service.description} {pack.includes}
          </p>
          <label>
            People
            <input
              type="number"
              min="1"
              max="12"
              value={group || ""}
              onChange={(e) => {
                count(Number(e.target.value));
                setDate("");
              }}
              required
            />
          </label>
          {pack.add && (
            <label>
              <input
                type="checkbox"
                checked={extra}
                onChange={(e) => add(e.target.checked)}
              />
              {pack.add} +{fmt(pack.addPrice)} per person
            </label>
          )}
          {cfg.travel > 0 && <p>Includes {fmt(cfg.travel)} travel fee</p>}
        </>
      )}
      {step === 0 && (
        <>
          <label>
            Event date
            <input
              type="date"
              min={today()}
              required
              value={day}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <div className="datebar">
            {days.map((d) => (
              <button
                type="button"
                key={d}
                aria-label={label(d)}
                aria-pressed={d === day}
                onClick={() => setDate(d)}
              >
                {label(d).slice(0, 3)}
                <b>{Number(d.slice(-2))}</b>
              </button>
            ))}
          </div>
          <div aria-live="polite">
            {!day ? (
              "Pick a date to see start times."
            ) : status === "error" ? (
              <button
                type="button"
                className="line"
                onClick={() => setDate(day)}
              >
                Unable to check availability. Retry
              </button>
            ) : status === "pending" ? (
              "Checking availability…"
            ) : free.length ? (
              demo ? (
                "Sample times (IST)"
              ) : (
                "Available start times (IST)"
              )
            ) : (
              "No slots available. Try another date."
            )}
          </div>
          {status === "ready" && (
            <div className="slots">
              {starts(cfg).map((t) => (
                <button
                  type="button"
                  disabled={!free.includes(t)}
                  aria-pressed={slot === t}
                  key={t}
                  onClick={() => choose(t)}
                >
                  {timeLabel(t)}
                </button>
              ))}
            </div>
          )}
          {!auth && (
            <button type="button" className="line" onClick={onSignIn}>
              {demo ? "Try the client dashboard" : "Sign in to save bookings"}
            </button>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <label>
            Full name
            <input
              autoComplete="name"
              required
              maxLength={80}
              readOnly={demo}
              value={details.name}
              onChange={(e) => set({ ...details, name: e.target.value })}
            />
          </label>
          {!demo &&
            cfg.emailEnabled &&
            (auth && !auth.startsWith("admin_") ? (
              <p>Booking email · {client?.email || "Your account email"}</p>
            ) : (
              <label>
                Email for your private booking code
                <input
                  type="email"
                  required
                  maxLength={200}
                  autoComplete="email"
                  value={details.email}
                  onChange={(e) => set({ ...details, email: e.target.value })}
                />
              </label>
            ))}
          <label>
            Mobile number (+91)
            <input
              type="tel"
              inputMode="numeric"
              required
              pattern="[0-9]{10}"
              autoComplete="tel-national"
              placeholder="10 digits"
              readOnly={demo}
              value={details.phone}
              onChange={(e) => set({ ...details, phone: e.target.value })}
            />
          </label>
          <label>
            Venue and city
            <input
              required
              maxLength={110}
              readOnly={demo}
              value={details.venue}
              onChange={(e) => set({ ...details, venue: e.target.value })}
            />
          </label>
        </>
      )}
      {step === 2 &&
        (demo ? (
          <p>Practice only. No appointment or payment will be created.</p>
        ) : (
          <>
            <p>{cfg.policy}</p>
            <label>
              Coupon (optional)
              <input
                value={coupon}
                onChange={(e) => discount(e.target.value)}
                maxLength={40}
              />
            </label>
            <p>Any valid discount applies on submission.</p>
            <p>
              <b>{details.name}</b>
              <br />
              {cfg.emailEnabled && (
                <>
                  {details.email || client?.email || "Your account email"}
                  <br />
                </>
              )}
              +91 {details.phone}
              <br />
              {details.venue}
            </p>
            <p>
              The studio will review your request before sharing UPI payment
              details. No payment is due now.
            </p>
          </>
        ))}
      {failed && (
        <button type="button" onClick={retry}>
          Retry loading services
        </button>
      )}
      <div className="next">
        {step >= 0 && (
          <button type="button" disabled={busy} onClick={() => move(step - 1)}>
            <ArrowLeft /> Back
          </button>
        )}
        <button type="submit" disabled={!valid || busy} className="solid">
          {busy
            ? "Sending…"
            : step === 2
              ? demo
                ? "Simulate request"
                : "Send request"
              : step === 1
                ? "Review"
                : "Continue"}
          <ArrowRight />
        </button>
      </div>
    </form>
  );
}
