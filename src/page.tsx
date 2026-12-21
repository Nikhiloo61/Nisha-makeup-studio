import React from "react";
("use client");
import { useRef, useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  CalendarDays,
  MapPin,
  X,
  Menu,
  Clipboard,
  BookOpen,
} from "lucide-react";
import { menu, times, today } from "./menu";
const titles = ["Rose bridal", "Bronze satin", "Classic ruby", "Peach glow"];
const api = "/api/appointments";
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
type Row = {
  name: string;
  phone: string;
  venue: string;
  id: string;
  service: string;
  day: string;
  time: string;
  status: string;
  link: string;
  amount: number;
};
export default function Home() {
  const [slide, s] = useState(0),
    [view, V] = useState(""),
    [nav, N] = useState(false),
    [service, S] = useState("Bridal"),
    [day, D] = useState(""),
    [blocked, B] = useState<string[]>([]),
    [error, E] = useState(""),
    [busy, W] = useState(false),
    [items, I] = useState<Row[]>([]),
    [code, C] = useState(""),
    [key, K] = useState(""),
    [filter, F] = useState(""),
    [notice, A] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  function open(v: string, i = 0) {
    N(false);
    E("");
    A("");
    S(menu[i][0]);
    V(v);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!day || view !== "book") return;
    let live = true;
    B(times);
    fetch(api + "?day=" + day)
      .then((r) => r.json())
      .then((d: any) => {
        if (live) B(d.unavailable);
      })
      .catch(() => {
        if (live) E("Unable to load times. Please try again.");
      });
    return () => {
      live = false;
    };
  }, [day, view]);
  async function run(mode: string, data: any = {}) {
    W(true);
    E("");
    A("");
    const token = data.key || key;
    async function req(list = false) {
      const r = await fetch(api + (list ? "?admin=1" : ""), {
        method: list ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token && ["admin", "update"].includes(mode)
            ? { "x-studio-key": token }
            : {}),
        },
        body: list ? undefined : JSON.stringify(data),
      });
      const d: any = await r.json();
      if (!r.ok) throw Error(d.error);
      return d;
    }
    try {
      if (mode === "book") {
        const d = await req();
        C(d.id);
        V("saved");
        D("");
      }
      if (mode === "track") {
        I([await req()]);
        V("result");
      }
      if (mode === "admin" || mode === "update") {
        if (mode === "update") await req();
        I(await req(true));
        K(token);
        V("desk");
        if (mode === "update") A("Booking updated.");
      }
      dialog.current?.scrollTo(0, 0);
    } catch (e: any) {
      E(e.message || "Please try again.");
    } finally {
      W(false);
    }
  }
  const values = (e: any) => {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget));
  };
  const photo = (i: number) => (
    <img src={"/look" + i + ".webp"} alt={titles[i] + " makeup"} />
  );
  return (
    <>
      <header>
        <a className="logo" href="#home">
          NISHA<small>MAKEOVER</small>
        </a>
        <nav className={nav ? "show" : ""} onClick={() => N(false)}>
          <a href="#home">Home</a>
          <a href="#services">Services</a>
          <a href="#portfolio">Portfolio</a>
          <a href="#about">About</a>
          <button onClick={() => open("track")}>My booking</button>
        </nav>
        <button className="solid" onClick={() => open("book")}>
          Book now <ArrowUpRight />
        </button>
        <button className="mobile" aria-label="Menu" onClick={() => N(!nav)}>
          {nav ? <X /> : <Menu />}
        </button>
      </header>
      <main id="home">
        <section className="hero">
          <div className="intro">
            <small>
              <span /> BRIDAL & OCCASION MAKEUP
            </small>
            <h1>
              Soft glam.
              <br />
              <em>All you.</em>
            </h1>
            <p>
              Skin-first makeup for weddings, celebrations and every moment in
              between.
            </p>
            <div className="actions">
              <button className="solid" onClick={() => open("book")}>
                <CalendarDays />
                Book appointment
              </button>
              <a className="line" href="#portfolio">
                View portfolio <ArrowUpRight />
              </a>
            </div>
            <div className="location">
              <MapPin /> Chandigarh, India <b>·</b> Available for travel
            </div>
          </div>
          <div className="feature">
            {photo(slide)}
            <div className="controls">
              <small>
                0{slide + 1} <span /> 04
              </small>
              <button
                aria-label="Previous look"
                onClick={() => s((slide + 3) % 4)}
              >
                <ArrowLeft />
              </button>
              <button aria-label="Next look" onClick={() => s((slide + 1) % 4)}>
                <ArrowRight />
              </button>
            </div>
          </div>
        </section>
        <section className="wrap" id="services">
          <small>THE SERVICE MENU</small>
          <h2>
            Signature <em>looks</em>
          </h2>
          <div className="cards">
            {menu.map(([name, price], i) => (
              <button key={name} onClick={() => open("book", i)}>
                {photo(i)}
                <strong>
                  {name}
                  <ArrowUpRight />
                </strong>
                From ₹{price}
              </button>
            ))}
          </div>
        </section>
        <section id="portfolio" className="wrap">
          <small>PORTFOLIO</small>
          <h2>
            Beauty <em>up close</em>
          </h2>
          <div className="gallery">
            {[2, 3, 1, 0].map((i) => (
              <button
                key={i}
                onClick={() => {
                  s(i);
                  open("light", i);
                }}
              >
                {photo(i)}
                {titles[i]}
              </button>
            ))}
          </div>
          <p>AI-generated inspiration images · Sample pricing</p>
        </section>
        <section id="about" className="wrap">
          <small>ABOUT NISHA MAKEOVER</small>
          <h2>
            In the <em>studio</em>
          </h2>
          <p>
            Bring your outfit, jewellery and a few favourite references. We’ll
            choose a finish together, from barely there to bold, and plan around
            your ready-by time.
          </p>
          <button className="solid" onClick={() => open("book")}>
            Request a date <ArrowRight />
          </button>
        </section>
      </main>
      <footer>
        Nisha Makeover
        <button onClick={() => open("login")}>Studio login</button>
      </footer>
      <dialog
        ref={dialog}
        onClose={() => {
          K("");
          I([]);
          V("");
          F("");
        }}
      >
        <button
          className="close"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <small>NISHA MAKEOVER</small>
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {view === "light" && (
          <>
            <h3>{titles[slide]}</h3>
            {photo(slide)}
            <button className="solid" onClick={() => open("book", slide)}>
              Book this look
            </button>
          </>
        )}
        {view === "book" && (
          <form onSubmit={(e) => run("book", values(e))}>
            <h3>Request appointment</h3>
            <label>
              Makeup service
              <select
                name="service"
                value={service}
                onChange={(e) => S(e.target.value)}
              >
                {menu.map(([n, p]) => (
                  <option key={n} value={n}>
                    {n} · from ₹{p}
                  </option>
                ))}
              </select>
            </label>
            <p>{menu.find((m) => m[0] === service)?.[2]}</p>
            <div className="pair">
              <label>
                Event date
                <input
                  type="date"
                  required
                  name="day"
                  min={today()}
                  value={day}
                  onChange={(e) => D(e.target.value)}
                />
              </label>
              <label>
                Start time (IST)
                <select
                  key={day + blocked.join()}
                  required
                  name="time"
                  defaultValue=""
                >
                  <option value="">Select time</option>
                  {times.map((t) => (
                    <option
                      disabled={
                        !day ||
                        blocked.includes(t) ||
                        Date.parse(day + "T" + t + ":00+05:30") <= Date.now()
                      }
                      key={t}
                    >
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Full name
              <input required name="name" maxLength={80} />
            </label>
            <label>
              Mobile number (+91)
              <input
                required
                name="phone"
                type="tel"
                pattern="[0-9]{10}"
                placeholder="10 digits"
              />
            </label>
            <label>
              Venue and city
              <input required name="venue" maxLength={110} />
            </label>
            <p>
              Preview only. Use test details. The studio reviews each request
              before sharing an advance payment link.
            </p>
            <button disabled={busy} className="solid">
              Send request <ArrowRight />
            </button>
          </form>
        )}
        {view === "saved" && (
          <>
            <h3>Request received</h3>
            <p>
              Keep this private code to check your status and payment link under
              My booking.
            </p>
            <code>{code}</code>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(code);
                  A("Copied");
                } catch {
                  A("Select the code to copy it.");
                }
              }}
            >
              <Clipboard /> Copy code
            </button>
          </>
        )}
        {view === "track" && (
          <form
            onSubmit={(e) => run("track", { ...values(e), action: "track" })}
          >
            <h3>My booking</h3>
            <label>
              Private booking code
              <input name="id" required defaultValue={code} />
            </label>
            <button className="solid" disabled={busy}>
              Check status
            </button>
          </form>
        )}
        {view === "login" && (
          <form onSubmit={(e) => run("admin", values(e))}>
            <h3>Studio login</h3>
            <label>
              Owner key
              <input name="key" type="password" required />
            </label>
            <button disabled={busy} className="solid">
              Manage bookings
            </button>
          </form>
        )}
        {view === "desk" && (
          <>
            <h3>Studio bookings</h3>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">All bookings ({items.length})</option>
              {["Requested", "Awaiting payment", "Confirmed", "Cancelled"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
            <button disabled={busy} onClick={() => run("admin")}>
              Refresh
            </button>
            {!items.some((x) => !filter || x.status === filter) && (
              <p>No appointments here yet.</p>
            )}
          </>
        )}
        {(view === "result" || view === "desk") &&
          items
            .filter((x) => view === "result" || !filter || filter === x.status)
            .map((x) => (
              <article key={x.id || "status"}>
                <small>{x.status}</small>
                <h3>{x.service}</h3>
                {x.day} · {x.time} IST
                {view === "desk" && (
                  <>
                    <p>
                      {x.name} · {x.phone}
                      <br />
                      {x.venue}
                    </p>
                    {x.status === "Requested" && (
                      <form
                        onSubmit={(e) => {
                          const d = values(e);
                          run("update", {
                            ...d,
                            id: x.id,
                            action: "approve",
                            amount: Number(d.amount),
                          });
                        }}
                      >
                        <label>
                          Advance (₹)
                          <input name="amount" required type="number" min="1" />
                        </label>
                        <label>
                          Razorpay payment link
                          <input name="link" type="url" required />
                        </label>
                        <button disabled={busy} className="solid">
                          Approve & share in My booking
                        </button>
                      </form>
                    )}
                    {x.status === "Awaiting payment" && (
                      <button
                        className="solid"
                        disabled={busy}
                        onClick={() =>
                          confirm("Verified the advance in Razorpay?") &&
                          run("update", { action: "confirm", id: x.id })
                        }
                      >
                        Confirm verified payment
                      </button>
                    )}
                    {x.status !== "Cancelled" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Cancel this request? Disable any payment link in Razorpay first.",
                          ) && run("update", { action: "cancel", id: x.id })
                        }
                      >
                        Cancel request
                      </button>
                    )}
                  </>
                )}
                {x.link && (
                  <a
                    className="line"
                    href={x.link}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Pay advance {money(x.amount)} <ArrowUpRight />
                  </a>
                )}
                {x.status === "Confirmed" && (
                  <p>Advance verified · {money(x.amount)}</p>
                )}
              </article>
            ))}
      </dialog>
    </>
  );
}
