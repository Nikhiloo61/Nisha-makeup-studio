import React, { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Smartphone, Upload } from "lucide-react";
type Pay = { upi: string; payee: string };
const valid = (v: string) =>
  /^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$/i.test(v);
function uri(p: Pay, amount?: number) {
  const enc = encodeURIComponent;
  return (
    "upi://pay?pa=" +
    enc(p.upi) +
    "&pn=" +
    enc(p.payee) +
    (amount ? "&am=" + amount.toFixed(2) : "") +
    "&cu=INR"
  );
}
async function readCode(file: File) {
  if (!file || file.size > 15000000)
    throw Error("Choose a QR image smaller than 15 MB.");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const { default: decode } = await import("jsqr");
  const result = decode(
    ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    canvas.width,
    canvas.height,
  );
  if (!result || !/^upi:\/\/pay\?/i.test(result.data))
    throw Error(
      "Use a clear, standard UPI receive-money QR or type the ID below.",
    );
  const params = new URL(result.data).searchParams;
  const upi = params.get("pa")?.trim() || "";
  if (params.getAll("pa").length !== 1 || !valid(upi))
    throw Error("No valid UPI ID found. Enter it manually.");
  return { upi, payee: params.get("pn")?.trim() || "" };
}
export function Settings({
  ownerKey,
  demo = false,
}: {
  ownerKey: string;
  demo?: boolean;
}) {
  const [upi, id] = useState(""),
    [payee, name] = useState(""),
    [msg, report] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(true),
    [checked, check] = useState(false);
  const data = { upi: upi.trim().toLowerCase(), payee: payee.trim() };
  const ready = valid(data.upi) && !!data.payee && data.payee.length <= 80;
  async function request(action: string) {
    const r = await fetch("/api/appointments", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-studio-key": ownerKey },
      body: JSON.stringify({ action, ...(action === "save-upi" ? data : {}) }),
    });
    const d: any = await r.json();
    if (!r.ok) throw Error(d.error || "Unable to load payment settings.");
    return d.payment;
  }
  useEffect(() => {
    if (demo) {
      wait(false);
      return;
    }
    request("get-upi")
      .then((p) => {
        if (p) {
          id(p.upi);
          name(p.payee);
          report("These details are currently in use.");
        }
      })
      .catch((e) => fail(e.message))
      .finally(() => wait(false));
  }, []);
  function reset() {
    report("");
    fail("");
    check(false);
  }
  if (demo)
    return (
      <section>
        <h3>UPI settings</h3>
        <p>
          QR setup and payments are available only in the live owner dashboard.
          This practice page does not store payment details.
        </p>
        <a
          className="line"
          href="https://nisha-makeover-5nd1.onrender.com/#owner"
        >
          Open live owner login
        </a>
      </section>
    );
  return (
    <form
      className="upiForm"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!checked || !ready || busy) return;
        wait(true);
        reset();
        try {
          await request("save-upi");
          report(
            "Saved. Customers can see these details on approved, unpaid bookings.",
          );
        } catch (e: any) {
          fail(e.message);
        } finally {
          wait(false);
        }
      }}
    >
      <h3>Receive payments</h3>
      <p>
        Import your UPI QR or type the ID. The photo stays on this device. Each
        approved request gets a new QR with its advance amount.
      </p>
      <fieldset disabled={busy}>
        <label>
          <Upload size={16} /> Import UPI QR
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = "";
              wait(true);
              reset();
              id("");
              name("");
              try {
                const p = await readCode(f);
                id(p.upi);
                name(p.payee);
                report("QR read. Check both fields before saving.");
              } catch (e: any) {
                fail(e.message);
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        <label>
          UPI ID
          <input
            autoCapitalize="none"
            spellCheck={false}
            placeholder="yourname@bank"
            value={upi}
            onChange={(e) => {
              reset();
              id(e.target.value);
            }}
            required
          />
        </label>
        <label>
          Account holder or business name
          <input
            value={payee}
            maxLength={80}
            required
            onChange={(e) => {
              reset();
              name(e.target.value);
            }}
          />
        </label>
        {upi && !valid(data.upi) && (
          <p>Enter the full ID including @ and the bank handle.</p>
        )}
        {ready && (
          <div className="upiBox">
            <small>Preview · {data.upi}</small>
            <QRCodeSVG
              value={uri(data)}
              size={160}
              marginSize={4}
              title="UPI preview"
            />
          </div>
        )}
        <label className="verify">
          <input
            type="checkbox"
            required
            checked={checked}
            onChange={(e) => check(e.target.checked)}
          />
          I checked the recipient and ID in my UPI app. Updates apply to all
          unpaid approvals.
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {msg && <p role="status">{msg}</p>}
      <button className="solid" disabled={busy || !ready || !checked}>
        {busy ? "Please wait…" : "Save UPI details"}
      </button>
    </form>
  );
}
export function Advance({
  payment,
  amount,
}: {
  payment?: Pay | null;
  amount: number;
}) {
  const [message, set] = useState("");
  if (!payment || !valid(payment.upi))
    return (
      <p>
        UPI details are not available yet. Contact the studio before paying.
      </p>
    );
  const url = uri(payment, amount);
  return (
    <section className="upiBox">
      <small>Booking advance</small>
      <h3>₹{amount.toLocaleString("en-IN")}</h3>
      <QRCodeSVG
        title="Scan to pay the booking advance"
        value={url}
        level="M"
        size={228}
        marginSize={4}
      />
      <b>{payment.payee}</b>
      <button
        type="button"
        className="copyId"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(payment.upi);
            set("UPI ID copied");
          } catch {
            set("Select the UPI ID to copy it manually.");
          }
        }}
      >
        {payment.upi} <Copy />
      </button>
      <div role="status">{message}</div>
      <a className="solid" href={url}>
        <Smartphone />
        Open UPI app
      </a>
      <p>
        Scan the QR or copy the ID. Check the recipient and amount in your UPI
        app. Already paid? Keep your reference and wait for the studio to
        confirm.
      </p>
    </section>
  );
}
