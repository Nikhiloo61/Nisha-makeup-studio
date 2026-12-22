import { practice, practiceMenu, liveSite } from "./practice";
import { Booking, demo } from "./Booking";
import { Heart } from "lucide-react";
import React from "react";

import { Advance, Settings } from "./Upi";
import { QrCode } from "lucide-react";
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
  ImagePlus,
  LogOut,
  Pencil,
} from "lucide-react";
import { menu } from "./menu";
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
  payment?: { upi: string; payee: string } | null;
  amount: number;
  quoted?: number;
};
type Service = {
  id: string;
  name: string;
  price: number;
  description: string;
  image: string;
  revision: string;
};
const defaults: Service[] = menu.map(([name, p, description], i) => ({
  id: "base" + i,
  name,
  price: Number(p.replaceAll(",", "")),
  description,
  image: "/look" + i + ".webp",
  revision: "initial",
}));
async function resize(file: File) {
  if (!file || file.size > 15000000)
    throw Error("Choose an image under 15 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error("Choose a JPEG, PNG or WebP photo.");
  });
  const canvas = document.createElement("canvas");
  for (const edge of [1100, 850, 620, 450]) {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.84);
    if (data.length < 380000) {
      bitmap.close();
      return data;
    }
  }
  bitmap.close();
  throw Error("Try a smaller photo.");
}
function ServiceForm({
  item,
  save,
  back,
  busy,
}: {
  item?: Service;
  save: (v: any) => void;
  back: () => void;
  busy: boolean;
}) {
  const [photo, set] = useState(""),
    [err, warn] = useState(""),
    [pending, load] = useState(false);
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save({
          action: "save-service",
          id: item?.id,
          revision: item?.revision,
          name: f.get("name"),
          price: Number(f.get("price")),
          description: f.get("description"),
          photo: photo || null,
        });
      }}
    >
      <button type="button" onClick={back}>
        <ArrowLeft /> All services
      </button>
      <h3>{item ? "Edit service" : "New service"}</h3>
      <div className="editgrid">
        <div>
          {photo || item ? (
            <img
              className="sample"
              src={photo || item?.image}
              alt="Service preview"
            />
          ) : (
            <div className="blank">
              <ImagePlus /> Service photo
            </div>
          )}
          <label>
            {item ? "Replace image" : "Upload image"}
            <input
              type="file"
              required={!item}
              disabled={pending}
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                warn("");
                load(true);
                try {
                  set(await resize(f));
                } catch (e: any) {
                  warn(e.message);
                } finally {
                  load(false);
                }
              }}
            />
          </label>
          {err && <p role="alert">{err}</p>}
        </div>
        <div>
          <label>
            Service name
            <input
              name="name"
              maxLength={55}
              required
              defaultValue={item?.name}
            />
          </label>
          <label>
            Starting price (₹)
            <input
              name="price"
              type="number"
              required
              min={1}
              max={1000000}
              defaultValue={item?.price}
            />
          </label>
          <label>
            Description
            <textarea
              name="description"
              maxLength={260}
              rows={4}
              defaultValue={item?.description}
            />
          </label>
          <button
            className="solid"
            disabled={busy || pending || !!err || (!item && !photo)}
          >
            {pending
              ? "Preparing photo…"
              : busy
                ? "Saving…"
                : item
                  ? "Save changes"
                  : "Publish service"}
          </button>
        </div>
      </div>
    </form>
  );
}

export default function Home() {
  const [slide, s] = useState(0),
    [view, V] = useState(""),
    [nav, N] = useState(false),
    [service, S] = useState("Bridal"),
    [error, E] = useState(""),
    [busy, W] = useState(false),
    [items, I] = useState<Row[]>([]),
    [code, C] = useState(""),
    [key, K] = useState(""),
    [filter, F] = useState(""),
    [notice, A] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [services, setServices] = useState(defaults),
    [edit, setEdit] = useState<Service>(),
    [client, setClient] = useState<any>(null),
    [auth, setAuth] = useState(""),
    [catalogError, warn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saved, save] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("nisha-hearts") || "[]");
    } catch {
      return [];
    }
  });
  const [only, filterSaved] = useState(false),
    [order, sort] = useState("featured"),
    [budget, limit] = useState("");
  const touch = useRef(0);
  const visible = services
    .filter(
      (x) =>
        (!only || saved.includes(x.id)) &&
        (!budget || x.price <= Number(budget)),
    )
    .sort((a, b) =>
      order === "featured"
        ? 0
        : order === "low"
          ? a.price - b.price
          : b.price - a.price,
    );
  function toggle(id: string) {
    const next = saved.includes(id)
      ? saved.filter((k) => k !== id)
      : [...saved, id];
    save(next);
    try {
      localStorage.setItem("nisha-hearts", JSON.stringify(next));
    } catch {}
  }
  const [active, setActive] = useState("home");
  useEffect(() => {
    if (view) return;
    const timer = setInterval(() => {
      if (!document.hidden) s((i) => (i + 1) % 4);
    }, 5000);
    return () => clearInterval(timer);
  }, [view, slide]);
  useEffect(() => {
    function update() {
      const line = (document.querySelector("header")?.offsetHeight || 86) + 24;
      let current = "home";
      for (const id of ["services", "portfolio", "about"]) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= line) current = id;
      }
      if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2)
        current = "about";
      setActive(current);
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  async function reload() {
    if (demo) {
      setLoading(false);
      setServices(practiceMenu(defaults));
      return practiceMenu(defaults);
    }
    try {
      const r = await fetch(api + "?catalog=1");
      const result: any = await r.json();
      if (!Array.isArray(result)) throw Error();
      setServices(result);
      warn(false);
      return result;
    } catch {
      warn(true);
      return [];
    } finally {
      setLoading(false);
    }
  }
  const accountView = (v: string) => ["signin", "register", "mine"].includes(v);
  const ownerView = (v: string) =>
    ["login", "desk", "manage", "edit", "upi"].includes(v);
  useEffect(() => {
    reload();
    const token =
      sessionStorage.getItem(demo ? "practiceSession" : "nishaSession") || "";
    if (token) setAuth(token);
    const route = () => {
      if (demo && location.hash === "#owner") open("login");
      else if (["#account", "#owner"].includes(location.hash)) {
        open("signin");
        const saved = sessionStorage.getItem(
          demo ? "practiceSession" : "nishaSession",
        );
        if (saved) run("mine", {}, saved);
      } else if (dialog.current?.open) dialog.current.close();
    };
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  function portal(which: string) {
    history.pushState(null, "", "#" + which);
    if (demo && which === "owner") open("login");
    else {
      open("signin");
      if (auth) run("mine");
    }
  }
  function switchView(v: string) {
    E("");
    A("");
    V(v);
    dialog.current?.scrollTo(0, 0);
  }
  function dashboard() {
    if (auth) {
      V("mine");
      run("mine");
    } else switchView("signin");
  }

  function open(v: string, i = 0) {
    N(false);
    E("");
    A("");
    S(services[i]?.name || services[0].name);
    V(v);
    dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  async function run(mode: string, data: any = {}, session = auth) {
    const isAdmin = session.startsWith("admin_");
    if (isAdmin && mode === "mine") mode = "admin";
    W(true);
    E("");
    A("");
    const token = isAdmin ? session : data.key || key;
    async function req(list = false, mine = false) {
      if (demo) return practice(mode, data, list, mine, services, !!session);
      const r = await fetch(api + (mine ? "?mine=1" : list ? "?admin=1" : ""), {
        method: list || mine ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session && (mine || mode === "logout" || (mode === "book" && !isAdmin))
            ? { "x-customer-session": session }
            : {}),
          ...(token && ["admin", "update", "save"].includes(mode)
            ? { "x-studio-key": token }
            : {}),
        },
        body: list || mine ? undefined : JSON.stringify(data),
      });
      const d: any = await r.json();
      if (!r.ok) {
        if (session && (r.status === 401 || (r.status === 403 && isAdmin))) {
          sessionStorage.removeItem(demo ? "practiceSession" : "nishaSession");
          setAuth("");
          setClient(null);
          K("");
          I([]);
          V("signin");
        }
        throw Error(d.error || "Please try again.");
      }
      return d;
    }
    try {
      if (mode === "save") {
        const result = await req();
        setServices(result.services);
        switchView("manage");
        A("Service saved. The public menu is updated.");
      }
      if (mode === "logout") {
        await req();
        sessionStorage.removeItem(demo ? "practiceSession" : "nishaSession");
        setAuth("");
        setClient(null);
        C("");
        K("");
        I([]);
        switchView("signin");
      }
      if (["signin", "register", "mine"].includes(mode)) {
        if (mode !== "mine") {
          const result = await req();
          session = result.token;
          sessionStorage.setItem(
            demo ? "practiceSession" : "nishaSession",
            session,
          );
          setAuth(session);
          if (result.role === "admin") {
            setClient(null);
            return await run("admin", {}, session);
          }
        }
        setClient(await req(false, true));
        V("mine");
      }
      if (mode === "book") {
        data.price = services.find((x) => x.name === data.service)?.price;
        const d = await req();
        C(d.id);
        V("saved");
      }
      if (mode === "track") {
        I([await req()]);
        V("result");
      }
      if (mode === "admin" || mode === "update") {
        if (mode === "update") await req();
        I(await req(true));
        K(token);
        reload();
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
      {demo && (
        <div className="demo">
          Interactive portfolio · Changes reset on refresh.{" "}
          <a href={liveSite}>
            Open live website <ArrowUpRight />
          </a>
        </div>
      )}
      <header>
        <a className="logo" href="#home">
          NISHA<small>MAKEOVER</small>
        </a>
        <nav className={nav ? "show" : ""} onClick={() => N(false)}>
          {["Home", "Services", "Portfolio", "About"].map((label) => {
            const id = label.toLowerCase();
            return (
              <a key={id} href={"#" + id}
                aria-current={active === id ? "location" : undefined}
                onClick={() => { N(false); setActive(id); }}>
                {label}
              </a>
            );
          })}
          {
            <>
              {" "}
              <button onClick={() => open("track")}>My booking</button>
              <button onClick={() => portal("account")}>
                {auth.startsWith("admin_") ? "Admin dashboard" : auth ? "Dashboard" : "Sign in"}
              </button>
            </>
          }{" "}
        </nav>
        {demo ? (
          <a className="solid" href={liveSite}>
            Open live website <ArrowUpRight />
          </a>
        ) : (
          <button className="solid" onClick={() => open("book")}>
            Book now <ArrowUpRight />
          </button>
        )}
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
              {demo ? (
                <>
                  <a className="solid" href={liveSite}>
                    Open live website <ArrowUpRight />
                  </a>
                  <button className="line" onClick={() => open("book")}>
                    Try booking demo
                  </button>
                </>
              ) : (
                <>
                  {" "}
                  <button className="solid" onClick={() => open("book")}>
                    <CalendarDays />
                    Book appointment
                  </button>
                  <a className="line" href="#portfolio">
                    View portfolio <ArrowUpRight />
                  </a>
                </>
              )}{" "}
            </div>
            <div className="location">
              <MapPin /> Chandigarh, India <b>·</b> Available for travel
            </div>
          </div>
          <div
            className="feature"
            onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              const dx = e.changedTouches[0].clientX - touch.current;
              if (Math.abs(dx) > 60) s((slide + (dx < 0 ? 1 : 3)) % 4);
            }}
          >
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
          {catalogError && (
            <button onClick={reload}>Prices unavailable. Retry</button>
          )}
          <div className="explore">
            <div>
              <button
                className={!only ? "active" : ""}
                onClick={() => filterSaved(false)}
              >
                All services
              </button>
              <button
                className={only ? "active" : ""}
                onClick={() => filterSaved(true)}
              >
                <Heart /> Saved ({saved.length})
              </button>
            </div>
            <div>
              <select
                aria-label="Maximum starting price"
                value={budget}
                onChange={(e) => limit(e.target.value)}
              >
                <option value="">All budgets</option>
                {[5000, 10000, 15000, 20000, 30000].map((n) => (
                  <option key={n} value={n}>
                    Up to {money(n)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Sort services"
                value={order}
                onChange={(e) => sort(e.target.value)}
              >
                <option value="featured">Featured</option>
                <option value="low">Price: low to high</option>
                <option value="high">Price: high to low</option>
              </select>
            </div>
          </div>
          {!visible.length && (
            <div className="empty">
              <Heart />
              <p>
                {only && !saved.length
                  ? "Tap a heart to save a look on this device."
                  : "No services match your selection."}
              </p>
              <button
                className="line"
                onClick={() => {
                  limit("");
                  filterSaved(false);
                }}
              >
                See all services
              </button>
            </div>
          )}
          <div className="cards">
            {visible.map((item) => (
              <div key={item.id} className="look">
                <button
                  className="selectlook"
                  onClick={() => open("book", services.indexOf(item))}
                >
                  <div className="frame">
                    <img
                      loading="lazy"
                      src={item.image}
                      alt={item.name + " makeup"}
                    />
                    <div>
                      Choose this look <ArrowUpRight />
                    </div>
                  </div>
                  <strong>
                    {item.name}
                    <ArrowUpRight />
                  </strong>
                  From {money(item.price)}
                </button>
                <button
                  aria-label={"Save " + item.name}
                  className="heart"
                  aria-pressed={saved.includes(item.id)}
                  onClick={() => toggle(item.id)}
                >
                  <Heart />
                </button>
              </div>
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
          <p>AI-generated inspiration images</p>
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
        {demo && <button onClick={() => portal("owner")}>Owner demo</button>}
      </footer>
      <dialog
        ref={dialog}
        className={accountView(view) || ownerView(view) ? "portal" : ""}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          if (["#owner", "#account"].includes(location.hash))
            history.replaceState(null, "", location.pathname);
          K("");
          I([]);
          V("");
          F("");
        }}
      >
        <button
          className="close"
          disabled={busy}
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {!accountView(view) && !ownerView(view) && (
          <small>NISHA MAKEOVER</small>
        )}
        {demo && (
          <div className="practiceNote">
            Practice mode only ·{" "}
            <a
              href={
                liveSite +
                (ownerView(view)
                  ? "#owner"
                  : accountView(view)
                    ? "#account"
                    : "")
              }
            >
              Open live website <ArrowUpRight />
            </a>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        {view === "light" && (
          <>
            <h3>{titles[slide]}</h3>
            <div className="zoom">
              {photo(slide)}
              <button
                aria-label="Previous photo"
                onClick={() => s((slide + 3) % 4)}
              >
                <ArrowLeft />
              </button>
              <button
                aria-label="Next photo"
                onClick={() => s((slide + 1) % 4)}
              >
                <ArrowRight />
              </button>
            </div>
            <button className="solid" onClick={() => open("book", slide)}>
              Book this look
            </button>
          </>
        )}
        {view === "book" && (
          <Booking
            services={services}
            initial={service}
            client={client}
            auth={auth}
            onSubmit={(data: any) => run("book", data)}
            busy={busy}
            onSignIn={() => switchView("signin")}
            loading={loading}
            failed={catalogError}
            retry={reload}
          />
        )}
        {view === "saved" && (
          <>
            <h3>Request received</h3>
            <p>
              {demo
                ? "Use this code under My booking in this tab. No live appointment was made."
                : "Keep this private code to check your status and UPI payment details under My booking."}
            </p>
            <code>{code}</code>
            {auth && (
              <button className="solid" onClick={dashboard}>
                View dashboard
              </button>
            )}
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
              {demo ? "Practice booking code" : "Private booking code"}
              <input name="id" required defaultValue={code} />
            </label>
            <button className="solid" disabled={busy}>
              Check status
            </button>
          </form>
        )}
        {demo && view === "signin" && (
          <>
            <h3>Client dashboard</h3>
            <p>Explore sample bookings without entering a password.</p>
            <button className="solid" onClick={() => run("signin")}>
              Try client dashboard
            </button>
            <a className="line" href={liveSite + "#account"}>
              Live sign-in or registration <ArrowUpRight />
            </a>
          </>
        )}
        {!demo && (view === "signin" || view === "register") && (
          <div className="access" key={view}>
            <div className="portrait">
              <img src="/look3.webp" alt="Peach glow makeup" />
            </div>
            <form
              onSubmit={(e) =>
                run(view, {
                  ...values(e),
                  action: view === "signin" ? "login" : "register",
                })
              }
            >
              <small>{view === "signin" ? "NISHA MAKEOVER" : "CLIENT AREA"}</small>
              <h3>{view === "register" ? "Create account" : "Welcome back"}</h3>
              <p>{view === "signin" ? "Use your client email or admin username." : "Manage your appointments and find your UPI payment details."}</p>
              {view === "register" && (
                <label>
                  Full name
                  <input
                    name="name"
                    required
                    autoComplete="name"
                    maxLength={80}
                  />
                </label>
              )}
              <label>
                {view === "signin" ? "Email or username" : "Email address"}
                <input
                  type={view === "signin" ? "text" : "email"}
                  autoCapitalize="none"
                  required
                  name="email"
                  autoComplete={view === "signin" ? "username" : "email"}
                  maxLength={200}
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  required
                  minLength={10}
                  maxLength={128}
                  placeholder="At least 10 characters"
                  autoComplete={
                    view === "signin" ? "current-password" : "new-password"
                  }
                />
              </label>
              <button className="solid" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : view === "register"
                    ? "Create account"
                    : "Sign in"}{" "}
                <ArrowRight />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  switchView(view === "register" ? "signin" : "register")
                }
              >
                {view === "signin"
                  ? "New here? Create an account"
                  : "Already registered? Sign in"}
              </button>
            </form>
          </div>
        )}
        {view === "mine" && (
          <>
            <div className="dashboardHead">
              <div>
                <small>CLIENT DASHBOARD</small>
                <h3>Hi, {client?.name}</h3>
                <p>{client?.email}</p>
              </div>
              <button
                disabled={busy}
                onClick={() => run("logout", { action: "logout" })}
              >
                Sign out <LogOut />
              </button>
            </div>
            <div className="tools">
              <button className="solid" onClick={() => open("book")}>
                <CalendarDays />
                {demo ? "Try booking" : "Book appointment"}
              </button>
              <button disabled={busy} onClick={dashboard}>
                Refresh
              </button>
            </div>
            <h3>My appointments</h3>
            {!client?.bookings?.length && (
              <p>
                Appointments made while signed in will appear here. For guest
                bookings, use your private code.
              </p>
            )}
            {client?.bookings?.map((x: any) => (
              <article key={x.id}>
                <small>{x.status}</small>
                <h3>{x.service}</h3>
                {x.day} · {x.time} IST · {x.venue}
                <p>Starting price at booking {money(x.quoted)}</p>
                {demo && x.status === "Awaiting payment" && (
                  <p>
                    Practice advance {money(x.amount)} · No payment required
                  </p>
                )}
                {!demo && x.status === "Awaiting payment" && (
                  <Advance payment={x.payment} amount={x.amount} />
                )}
                {x.status === "Confirmed" && (
                  <p>Advance verified · {money(x.amount)}</p>
                )}
              </article>
            ))}
            <button className="line" onClick={() => switchView("track")}>
              Track a guest booking
            </button>
          </>
        )}
        {demo && view === "login" && (
          <>
            <h3>Owner dashboard</h3>
            <p>
              Practise adding services and approving requests in this tab. Use
              sample images only.
            </p>
            <button className="solid" onClick={() => run("admin")}>
              Try owner dashboard
            </button>
            <a className="line" href={liveSite + "#owner"}>
              Live owner login <ArrowUpRight />
            </a>
          </>
        )}
        {["desk", "manage", "edit", "upi"].includes(view) && (
          <>
            <div className="dashboardHead">
              <div>
                <small>ADMIN · FULL ACCESS</small>
                <h3>Nisha Makeover</h3>
              </div>
              <button disabled={busy} onClick={() => demo ? dialog.current?.close() : run("logout", { action: "logout" })}>
                Sign out <LogOut />
              </button>
            </div>
            <div className="tabs">
              <button
                disabled={busy}
                className={view === "desk" ? "chosen" : ""}
                onClick={() => switchView("desk")}
              >
                <CalendarDays /> Bookings
              </button>
              <button
                disabled={busy}
                className={["manage", "edit"].includes(view) ? "chosen" : ""}
                onClick={() => {
                  switchView("manage");
                  reload();
                }}
              >
                <ImagePlus /> Services
              </button>
              <button
                disabled={busy}
                className={view === "upi" ? "chosen" : ""}
                onClick={() => switchView("upi")}
              >
                <QrCode /> UPI settings
              </button>
            </div>
          </>
        )}
        {view === "upi" && <Settings ownerKey={key} demo={demo} />}
        {view === "manage" && (
          <>
            <div className="tools">
              <h3>Services</h3>
              <button
                className="solid"
                onClick={() => {
                  setEdit(undefined);
                  switchView("edit");
                }}
              >
                + Add service
              </button>
            </div>
            {catalogError ? (
              <button onClick={reload}>Couldn’t load services. Retry</button>
            ) : (
              services.map((x) => (
                <div className="listing" key={x.id}>
                  <img src={x.image} alt="" />
                  <div>
                    <b>{x.name}</b>
                    <p>From {money(x.price)}</p>
                  </div>
                  <button
                    className="line"
                    onClick={() => {
                      setEdit(x);
                      switchView("edit");
                    }}
                  >
                    Edit <Pencil />
                  </button>
                </div>
              ))
            )}
          </>
        )}
        {view === "edit" && (
          <ServiceForm
            item={edit}
            back={() => switchView("manage")}
            busy={busy}
            save={(d) => run("save", d)}
          />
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
                      {x.venue} {x.quoted && " · From " + money(x.quoted)}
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
                        <p>
                          {demo
                            ? "Practice only. No money moves."
                            : "Your saved UPI details will appear after approval."}
                        </p>
                        <button disabled={busy} className="solid">
                          Approve & share UPI details
                        </button>
                      </form>
                    )}
                    {x.status === "Awaiting payment" && (
                      <button
                        className="solid"
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            demo
                              ? "Simulate payment confirmation?"
                              : "Have you verified the credited amount in your bank or UPI app?",
                          ) && run("update", { action: "confirm", id: x.id })
                        }
                      >
                        Confirm receipt of {money(x.amount)}
                      </button>
                    )}
                    {x.status !== "Cancelled" && (
                      <button
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            "Cancel this request? Check for any received payment first. Cancellation does not issue refunds.",
                          ) && run("update", { action: "cancel", id: x.id })
                        }
                      >
                        Cancel request
                      </button>
                    )}
                  </>
                )}
                {demo && x.status === "Awaiting payment" && (
                  <p>
                    Practice advance {money(x.amount)} · No payment required
                  </p>
                )}
                {!demo &&
                  view !== "desk" &&
                  x.status === "Awaiting payment" && (
                    <Advance payment={x.payment} amount={x.amount} />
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
