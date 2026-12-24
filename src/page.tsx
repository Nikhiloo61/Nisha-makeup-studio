import { Guide, Board } from "./Guide";
import Studio, { Sidebar, Manage } from "./Studio";
import { History, call, Send, cash, received, ist } from "./Tools";
import { today } from "./menu";
import { practice, practiceMenu, liveSite } from "./practice";
import { Booking, demo } from "./Booking";
import { Heart, Pause, Play, MessageCircle } from "lucide-react";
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
  const [recovery, reveal] = useState("");
  const [showCount, more] = useState(20);
  const [panel, selectPanel] = useState("Overview");
  const [past, archive] = useState(false),
    [tracking, track] = useState(""),
    [mail, setMail] = useState(""),
    [quote, setQuote] = useState(0);
  const [cfg, configure] = useState<any>({}),
    [category, cat] = useState(""),
    [gallery, genre] = useState(""),
    [paused, pause] = useState(
      () =>
        typeof window !== "undefined" &&
        !!matchMedia("(prefers-reduced-motion: reduce)").matches,
    ),
    [solid, stick] = useState(false),
    [compare, mark] = useState<string[]>([]);
  const looks = titles.map((title, i) => ({
    title: cfg["title" + i] || title,
    category: cfg["category" + i] || menu[i][0],
    image: cfg["look" + i] || "/look" + i + ".webp",
    before: cfg["before" + i],
  }));
  const selected = services.find((x) => x.name === service) || services[0];
  useEffect(() => {
    document.title =
      (view === "detail"
        ? selected.name
        : view === "light"
          ? looks[slide].title
          : view === "book"
            ? "Request an appointment"
            : view
              ? "Studio"
              : "Bridal & occasion makeup") + " | Nisha Makeover";
    const info = document.createElement("script");
    info.type = "application/ld+json";
    info.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BeautySalon",
      name: "Nisha Makeover",
      url: liveSite,
      address: cfg.address || undefined,
      telephone: cfg.phone || undefined,
      makesOffer: services.map((x) => ({
        "@type": "Offer",
        price: x.price,
        priceCurrency: "INR",
        itemOffered: {
          "@type": "Service",
          name: x.name,
          description: x.description,
        },
      })),
    });
    if (!demo) document.head.appendChild(info);
    return () => {
      info.remove();
    };
  }, [services, cfg, view, slide, service]);
  const touch = useRef(0);
  const visible = services
    .filter(
      (x) =>
        (!category || (cfg[x.id]?.category || x.name) === category) &&
        (!only || saved.includes(x.id)) &&
        (!budget || x.price <= Number(budget)),
    )
    .sort((a, b) =>
      order === "featured"
        ? Number(!!cfg[b.id]?.featured) - Number(!!cfg[a.id]?.featured)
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
    if (view || paused) return;
    const timer = setInterval(() => {
      if (!document.hidden) s((i) => (i + 1) % 4);
    }, 5000);
    return () => clearInterval(timer);
  }, [view, slide, paused]);
  useEffect(() => {
    function update() {
      stick(window.scrollY > 30);
      const line = (document.querySelector("header")?.offsetHeight || 86) + 24;
      let current = "home";
      for (const id of ["services", "portfolio", "about"]) {
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= line)
          current = id;
      }
      if (
        window.scrollY + innerHeight >=
        document.documentElement.scrollHeight - 2
      )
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
    if (!demo)
      call("studio")
        .then(configure)
        .catch(() => {});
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
      const id = location.hash.slice(9);
      const match = result.find((x: any) => x.id === id);
      if (
        location.hash.startsWith("#service-") &&
        match &&
        !dialog.current?.open
      ) {
        open("detail");
        S(match.name);
      }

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
      if (/^#look-[1-4]$/.test(location.hash)) {
        const i = Number(location.hash.slice(-1)) - 1;
        s(i);
        open("light", i);
      } else if (demo && location.hash === "#owner") open("login");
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
          ...(session &&
          (mine || mode === "logout" || (mode === "book" && !isAdmin))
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
          reveal("");
          setClient(null);
          reveal("");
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
        reveal("");
        setClient(null);
        C("");
        K("");
        I([]);
        switchView("signin");
      }
      if (["signin", "register", "mine"].includes(mode)) {
        if (mode !== "mine") {
          const result = await req();
          if (mode === "register" && result.emailStatus === "accepted")
            A("Welcome! Check your inbox for a welcome message.");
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
        setMail(d.emailStatus || "");
        C(d.id);
        setQuote(d.quoted || 0);
        V("saved");
      }
      if (mode === "track") {
        I([await req()]);
        track(data.id);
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
  const desk = view === "desk" && (demo || panel === "Appointments");
  const values = (e: any) => {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget));
  };
  const photo = (i: number) => (
    <img
      key={looks[i].image}
      src={looks[i].image}
      alt={looks[i].title + " makeup"}
      loading={view === "light" || slide === i ? "eager" : "lazy"}
    />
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
      <header className={solid || nav ? "scrolled" : "over"}>
        <a className="logo" href="#home">
          NISHA<small>MAKEOVER</small>
        </a>
        <nav className={nav ? "show" : ""} onClick={() => N(false)}>
          {["Home", "Services", "Portfolio", "About"].map((label) => {
            const id = label.toLowerCase();
            return (
              <a
                key={id}
                href={"#" + id}
                aria-current={active === id ? "location" : undefined}
                onClick={() => {
                  N(false);
                  setActive(id);
                }}
              >
                {label}
              </a>
            );
          })}
          {
            <>
              {" "}
              <button onClick={() => open("track")}>My booking</button>
              <button onClick={() => portal("account")}>
                {auth.startsWith("admin_")
                  ? "Admin dashboard"
                  : auth
                    ? "Dashboard"
                    : "Sign in"}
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
              {cfg.headline || "Soft glam."}
              <br />
              <em>{cfg.accent || "All you."}</em>
            </h1>
            <p>
              {cfg.intro ||
                "Skin-first makeup for weddings, celebrations and every moment in between."}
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
                    Explore portfolio <ArrowUpRight />
                  </a>
                </>
              )}{" "}
            </div>
            <div className="location">
              {cfg.address && (
                <>
                  <MapPin /> {cfg.address}
                </>
              )}
              {cfg.banner}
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
                aria-label={paused ? "Play slideshow" : "Pause slideshow"}
                onClick={() => pause(!paused)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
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
          {cfg.guide && (
            <button className="line" onClick={() => open("guide")}>
              Find your look →
            </button>
          )}
          <div className="row">
            <select
              aria-label="Makeup category"
              value={category}
              onChange={(e) => cat(e.target.value)}
            >
              <option value="">All categories</option>
              {Array.from(
                new Set(services.map((x) => cfg[x.id]?.category || x.name)),
              ).map((x: any) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {compare.length > 0 && (
              <button className="line" onClick={() => open("compare")}>
                Compare ({compare.length})
              </button>
            )}
          </div>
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
                  cat("");
                }}
              >
                See all services
              </button>
            </div>
          )}
          {loading && <p aria-live="polite">Loading packages…</p>}
          <div className="cards">
            {visible.map((item) => (
              <div key={item.id} className="look">
                <button
                  className="selectlook"
                  onClick={() => open("detail", services.indexOf(item))}
                >
                  <div className="frame">
                    <img
                      loading="lazy"
                      src={item.image}
                      alt={item.name + " makeup"}
                    />
                    <div>
                      See package <ArrowUpRight />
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
                <p>{item.description}</p>
                <div className="row">
                  <button
                    className="line"
                    onClick={() => open("book", services.indexOf(item))}
                  >
                    Book now
                  </button>
                  <button
                    aria-pressed={compare.includes(item.id)}
                    onClick={() =>
                      mark(
                        compare.includes(item.id)
                          ? compare.filter((x) => x !== item.id)
                          : [...compare, item.id],
                      )
                    }
                  >
                    {compare.includes(item.id) ? "✓ Added" : "+ Compare"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
        <section id="portfolio" className="wrap">
          <small>PORTFOLIO</small>
          <h2>
            Beauty <em>up close</em>
          </h2>
          <div className="row">
            {["", ...new Set(looks.map((x) => x.category))].map((x) => (
              <button
                key={x}
                aria-pressed={x === gallery}
                onClick={() => genre(x)}
              >
                {x || "All looks"}
              </button>
            ))}
          </div>
          <div className="gallery">
            {[2, 3, 1, 0]
              .filter((i) => !gallery || looks[i].category === gallery)
              .map((i) => (
                <button
                  key={i}
                  onClick={() => {
                    s(i);
                    open("light", i);
                  }}
                >
                  {photo(i)}
                  {looks[i].title}
                </button>
              ))}
          </div>
          {looks.some((x, i) => !cfg["look" + i]) && (
            <p>Includes AI-generated inspiration images.</p>
          )}
        </section>
        <section id="about" className="wrap">
          <small>ABOUT NISHA MAKEOVER</small>
          <h2>
            In the <em>studio</em>
          </h2>
          <p>
            {cfg.about ||
              "Bring your outfit, jewellery and a few favourite references. We’ll choose a finish together, from barely there to bold, and plan around your ready-by time."}
          </p>
          <button className="solid" onClick={() => open("book")}>
            Book a date <ArrowRight />
          </button>
        </section>
        {cfg.reviews?.length > 0 && (
          <section className="wrap">
            <small>VERIFIED APPOINTMENTS</small>
            <h2>Client notes</h2>
            {cfg.reviews.map((r: any, i: number) => (
              <blockquote key={i}>
                {r.text} · {r.service} · {r.rating}/5
              </blockquote>
            ))}
          </section>
        )}
        <section className="wrap faq">
          <small>BRIDAL CONSULTATION</small>
          <h2>
            Plan your <em>look</em>
          </h2>
          <p>
            Share your date, outfit and the looks you love. Ask about a trial or
            makeup for the whole wedding party.
          </p>
          <button className="solid" onClick={() => open("book", 0)}>
            Choose an appointment <ArrowRight />
          </button>
          {!demo && (
            <details>
              <summary>Enquire about a bridal consultation or trial</summary>
              <Send label="Send enquiry" action="enquire">
                <label>
                  Name
                  <input name="name" required maxLength={80} />
                </label>
                <label>
                  Mobile number
                  <input name="phone" type="tel" required pattern="[0-9]{10}" />
                </label>
                <label>
                  Event date, location and question
                  <textarea name="text" required maxLength={500} />
                </label>
              </Send>
            </details>
          )}
          <h3>Often asked</h3>
          {(
            cfg.faq ||
            "How do I reserve a date?|Send a request and keep your booking code. Once approved, pay the requested advance and wait for studio confirmation.\nWhere can I check my booking?|Use My booking with your private code or open your client dashboard."
          )
            .split("\n")
            .map((x: string, i: number) => (
              <details key={i}>
                <summary>{x.split("|")[0]}</summary>
                {x.split("|")[1]}
              </details>
            ))}
          {cfg.policy && <p>{cfg.policy}</p>}
        </section>
      </main>
      {cfg.whatsapp && (
        <a
          className="whats"
          aria-label="WhatsApp enquiry"
          href={
            "https://wa.me/" +
            cfg.whatsapp +
            "?text=Hello%20Nisha%2C%20can%20we%20discuss%20my%20event%3F"
          }
        >
          <MessageCircle />
        </a>
      )}
      {!demo && solid && (
        <button className="solid dock" onClick={() => open("book")}>
          Book appointment <ArrowUpRight />
        </button>
      )}
      <footer>
        <b>Nisha Makeover</b>
        {cfg.address && (
          <a
            href={
              "https://www.google.com/maps/search/?api=1&query=" +
              encodeURIComponent(cfg.address)
            }
          >
            {cfg.address}
          </a>
        )}
        {cfg.instagram && (
          <a href={"https://instagram.com/" + cfg.instagram}>Instagram</a>
        )}
        {cfg.phone && <a href={"tel:" + cfg.phone}>{cfg.phone}</a>}
        <a href="#home">Back to top ↑</a>
        {demo && <button onClick={() => portal("owner")}>Owner demo</button>}
      </footer>
      <dialog
        ref={dialog}
        className={
          view === "light"
            ? "cinema"
            : accountView(view) || ownerView(view)
              ? "portal"
              : ""
        }
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          if (/^#(owner|account|look-|service-)/.test(location.hash))
            history.replaceState(null, "", location.pathname);
          reveal("");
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
        {["detail", "compare"].includes(view) && (
          <>
            <h3>{view === "compare" ? "Compare packages" : selected.name}</h3>
            {services
              .filter((x) =>
                view === "compare"
                  ? compare.includes(x.id)
                  : x.id === selected.id,
              )
              .map((x) => (
                <article key={x.id}>
                  <b>
                    {x.name} · {money(x.price)}
                  </b>
                  <p>{x.description}</p>
                  {cfg[x.id]?.minutes && <p>{cfg[x.id].minutes} min</p>}
                  <p>{cfg[x.id]?.includes}</p>
                  <div className="row">
                    <button
                      className="solid"
                      onClick={() => open("book", services.indexOf(x))}
                    >
                      Build package
                    </button>
                    <button
                      className="line"
                      onClick={() =>
                        navigator.clipboard
                          .writeText(location.origin + "/#service-" + x.id)
                          .then(() => A("Link copied"))
                      }
                    >
                      Copy link
                    </button>
                  </div>
                </article>
              ))}
            <p>Explore other packages</p>
            <div className="row">
              {services
                .filter((x) => x !== selected)
                .map((x) => (
                  <button
                    className="line"
                    key={x.id}
                    onClick={() => open("detail", services.indexOf(x))}
                  >
                    {x.name}
                  </button>
                ))}
            </div>
          </>
        )}
        {view === "guide" && (
          <Guide open={open} services={services} looks={looks} />
        )}
        {view === "light" && (
          <>
            <h3>{looks[slide].title}</h3>
            <button
              className="line"
              onClick={() =>
                navigator.clipboard
                  .writeText(location.origin + "/#look-" + (slide + 1))
                  .then(() => A("Link copied"))
              }
            >
              Copy look link
            </button>
            {looks[slide].before && cfg["look" + slide] && (
              <details>
                <summary>Compare before and after</summary>
                <div className="pair">
                  <img src={looks[slide].before} alt="Before" />
                  <img src={looks[slide].image} alt="After" />
                  <input
                    type="range"
                    aria-label="Reveal transformation"
                    onChange={(e) =>
                      e.currentTarget.parentElement?.style.setProperty(
                        "--cut",
                        e.target.value + "%",
                      )
                    }
                  />
                </div>
              </details>
            )}
            <div
              className="zoom"
              onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
              onTouchEnd={(e) => {
                const d = e.changedTouches[0].clientX - touch.current;
                if (Math.abs(d) > 50) s((slide + (d < 0 ? 1 : 3)) % 4);
              }}
            >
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
            cfg={cfg}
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
            {!demo && mail !== "disabled" && (
              <p role="status">
                {mail === "accepted"
                  ? "Your code has been sent for email delivery. Check your inbox or spam folder."
                  : "Email delivery wasn’t confirmed. Copy your code now so you can track this request."}
              </p>
            )}
            {quote > 0 && <p>Quote · {money(quote)}</p>}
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
              <small>
                {view === "signin" ? "NISHA MAKEOVER" : "CLIENT AREA"}
              </small>
              <h3>{view === "register" ? "Create account" : "Welcome back"}</h3>
              <p>
                {view === "signin"
                  ? "Use your client email or admin username."
                  : "Manage your appointments and find your UPI payment details."}
              </p>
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
              {view === "signin" && (
                <button
                  type="button"
                  className="line"
                  onClick={() => switchView("reset")}
                >
                  Use a recovery code
                </button>
              )}
            </form>
          </div>
        )}
        {view === "reset" && (
          <>
            <h3>Reset client password</h3>
            <p>Use a code previously generated in Account settings.</p>
            <Send
              action="reset"
              label="Reset password"
              done={() => {
                switchView("signin");
                A("Password changed. Sign in again.");
              }}
            >
              <label>
                Email
                <input type="email" name="email" required />
              </label>
              <label>
                Recovery code
                <input required name="code" />
              </label>
              <label>
                New password
                <input type="password" required minLength={10} name="next" />
              </label>
            </Send>
            <button onClick={() => switchView("signin")}>
              Back to sign in
            </button>
          </>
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
            {!demo && (
              <Board
                auth={auth}
                client={client}
                looks={looks}
                resize={resize}
                refresh={dashboard}
                saved={saved}
                services={services}
                open={open}
              />
            )}
            {!demo && (
              <details>
                <summary>Account settings</summary>
                <Send
                  action="recovery"
                  token={auth}
                  label="Generate single-use recovery code"
                  done={(r: any) => reveal(r.code)}
                >
                  <label>
                    Confirm password
                    <input name="old" type="password" required />
                  </label>
                </Send>
                {recovery && (
                  <p>
                    Keep private · expires in 30 days <code>{recovery}</code>
                  </p>
                )}
                <Send
                  action="password"
                  token={auth}
                  label="Change password and sign out"
                  done={() => run("logout", { action: "logout" })}
                >
                  <label>
                    Current password
                    <input type="password" name="old" required />
                  </label>
                  <label>
                    New password
                    <input
                      type="password"
                      name="next"
                      minLength={10}
                      required
                    />
                  </label>
                </Send>
              </details>
            )}
            <h3>My appointments</h3>
            <div className="row">
              <button aria-pressed={!past} onClick={() => archive(false)}>
                Upcoming
              </button>
              <button aria-pressed={past} onClick={() => archive(true)}>
                Previous
              </button>
            </div>
            {!client?.bookings?.length && (
              <p>
                Appointments made while signed in will appear here. For guest
                bookings, use your private code.
              </p>
            )}
            {client?.bookings
              ?.filter(
                (x: any) =>
                  past ===
                  (x.day < today() ||
                    ["Cancelled", "Completed"].includes(x.status)),
              )
              .map((x: any) => (
                <article key={x.id}>
                  <small>{x.status}</small>
                  <h3>{x.service}</h3>
                  {x.day} · {x.time} IST · {x.venue}
                  {!demo && (
                    <History
                      x={x}
                      token={auth}
                      cfg={cfg}
                      resize={resize}
                      refresh={dashboard}
                    />
                  )}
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
              <button
                disabled={busy}
                onClick={() =>
                  demo
                    ? dialog.current?.close()
                    : run("logout", { action: "logout" })
                }
              >
                Sign out <LogOut />
              </button>
            </div>
            {!demo ? (
              <Sidebar
                panel={panel}
                select={selectPanel}
                view={view}
                switchView={switchView}
                reload={reload}
              />
            ) : (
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
            )}
          </>
        )}
        {view === "desk" && !desk && (
          <React.Suspense fallback="Loading…">
            <Studio
              key={panel}
              panel={panel}
              items={items}
              token={key}
              services={services}
              resize={resize}
              reload={reload}
              open={(id: string) => {
                selectPanel("Appointments");
                more(items.length + 20);
                F("");
                setTimeout(
                  () => document.getElementById(id)?.scrollIntoView(),
                  50,
                );
              }}
            />
          </React.Suspense>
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

        {desk && (
          <>
            <h3>Studio bookings</h3>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">All bookings ({items.length})</option>
              {[
                "Requested",
                "Awaiting payment",
                "Confirmed",
                "Completed",
                "Cancelled",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button disabled={busy} onClick={() => run("admin")}>
              Refresh
            </button>
            {!items.some((x) => !filter || x.status === filter) && (
              <p>No appointments here yet.</p>
            )}
          </>
        )}
        {(view === "result" || desk) &&
          items
            .filter((x) => view === "result" || !filter || filter === x.status)
            .slice(0, showCount)
            .map((x) => (
              <article id={x.id} key={x.id || "status"}>
                <small>{x.status}</small>
                <h3>{x.service}</h3>
                {x.day} · {x.time} IST
                {view === "result" && !demo && (
                  <History
                    x={{ ...x, id: tracking }}
                    token={auth}
                    cfg={cfg}
                    resize={resize}
                    refresh={() =>
                      run("track", { id: tracking, action: "track" })
                    }
                  />
                )}
                {view === "desk" && (
                  <>
                    <p>
                      {x.name} · {x.phone}
                      <br />
                      {x.venue} {x.quoted && " · From " + money(x.quoted)}
                    </p>
                    {!demo && (
                      <Manage
                        x={x}
                        token={key}
                        cfg={cfg}
                        refresh={() => run("admin")}
                      />
                    )}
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
                          <input
                            name="amount"
                            required
                            type="number"
                            min="1"
                            max={x.quoted}
                            defaultValue={
                              cfg.advance
                                ? Math.min(
                                    x.quoted || 0,
                                    cfg.percent
                                      ? Math.round(
                                          ((x.quoted || 0) * cfg.advance) / 100,
                                        )
                                      : cfg.advance,
                                  )
                                : undefined
                            }
                          />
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
        {desk &&
          items.filter((x) => !filter || filter === x.status).length >
            showCount && (
            <button className="solid" onClick={() => more(showCount + 20)}>
              More appointments
            </button>
          )}
      </dialog>
    </>
  );
}
