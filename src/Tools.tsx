import React, { useState } from "react";
import { today, starts } from "./menu";
export const cash = (x: number) => "₹" + Number(x || 0).toLocaleString("en-IN");
export const received = (x: any) =>
  x.paid ?? (x.status === "Confirmed" ? x.amount : 0);
export const ist = (x: number) =>
  new Date(x).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
export async function call(action: string, data: any = {}, token = "") {
  if (import.meta.env.VITE_STUDIO_DEMO === "true")
    throw Error("Available on the live site.");
  const res = await fetch("/api/appointments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token
        ? {
            [token.startsWith("admin_")
              ? "x-studio-key"
              : "x-customer-session"]: token,
          }
        : {}),
    },
    body: JSON.stringify({ ...data, action }),
  });
  const d: any = await res.json();
  if (!res.ok) throw Error(d.error || "Please retry");
  return d;
}
export function Send({
  action,
  token,
  id,
  label,
  children,
  done,
  resize,
  transform = (x: any) => x,
}: any) {
  const [msg, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <form
      className="send"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        wait(true);
        set("");
        try {
          const data: any = Object.fromEntries(new FormData(e.currentTarget));
          if (data.image)
            data.image = data.image.size ? await resize(data.image) : null;
          const response = await call(
            action,
            { ...transform(data), id },
            token,
          );
          set("Saved · " + label);
          await done?.(response);
        } catch (err: any) {
          set(err.message);
        } finally {
          wait(false);
        }
      }}
    >
      {children}
      <button disabled={busy} className="solid">
        {busy ? "Please wait…" : label}
      </button>
      <div role="status">{msg}</div>
    </form>
  );
}
export function History({ x, token, cfg, refresh, resize }: any) {
  const paid = received(x);
  return (
    <>
      <p>{x.packageInfo}</p>
      <div className="trail">
        {(x.status === "Cancelled"
          ? ["Cancelled"]
          : ["Requested", "Awaiting payment", "Confirmed", "Completed"]
        ).map((k) => (
          <b key={k} aria-current={k === x.status}>
            {k}
          </b>
        ))}
      </div>
      <p>
        Quoted {cash(x.quoted)} · Received {cash(paid)} · Refunded{" "}
        {cash(x.refunded)}
        {x.status !== "Cancelled" &&
          " · Balance " + cash(Math.max(0, x.quoted - paid))}
      </p>
      {JSON.parse(x.ledger || "[]").map((z: any) => (
        <p key={z.at}>
          {ist(z.at)} · {z.kind} {cash(z.amount)}
        </p>
      ))}
      {x.due && x.status === "Awaiting payment" && (
        <p>Advance due by {ist(x.due)} IST</p>
      )}
      {x.rejection && <p>Payment note · {x.rejection}</p>}
      {x.status === "Awaiting payment" &&
        (x.reference || x.submitted ? (
          <p>Transaction submitted for manual verification.</p>
        ) : (
          <details>
            <summary>Submit payment reference</summary>
            <Send
              action="submit-proof"
              token={token}
              id={x.id}
              resize={resize}
              label="Send for verification"
              done={refresh}
            >
              <label>
                Transaction reference
                <input
                  name="reference"
                  pattern={"[a-zA-Z0-9\\-]{6,40}"}
                  required
                />
              </label>
              <label>
                Optional screenshot · crop out private information
                <input type="file" accept="image/*" name="image" />
              </label>
            </Send>
          </details>
        ))}
      {x.change && <p>Pending request · {x.change}</p>}
      {!["Completed", "Cancelled"].includes(x.status) && (
        <details>
          <summary>Change or cancel</summary>
          <Send
            action="change"
            id={x.id}
            token={token}
            label="Request new time"
            done={refresh}
          >
            <input required type="date" name="day" min={today()} />
            <select name="time">
              {starts(cfg).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Send>
          <Send
            action="change"
            token={token}
            id={x.id}
            label="Request cancellation"
            done={refresh}
          >
            <input type="hidden" name="type" value="cancel" />
          </Send>
        </details>
      )}
      {x.status === "Completed" && (
        <Send
          token={token}
          id={x.id}
          label="Submit verified review"
          action="review"
          transform={(d: any) => ({ ...d, rating: Number(d.rating) })}
        >
          <label>
            Rating out of five
            <select name="rating">
              {[5, 4, 3, 2, 1].map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
          <label>
            Public review
            <textarea name="text" required maxLength={500} />
          </label>
        </Send>
      )}
      <button
        className="line"
        onClick={() => {
          const w = window.open("", "_blank");
          if (!w) return;
          w.opener = null;
          w.document.title = "Nisha Makeover · Receipt";
          const paper = w.document.createElement("div");
          paper.style.cssText =
            "white-space:pre-line;padding:50px;color:#50232F;font:20px/1.8 Georgia";
          paper.textContent = [
            "NISHA MAKEOVER",
            "Booking and payment statement",
            x.service,
            x.day + " · " + x.time + " IST",
            x.status,
            "Quoted " + cash(x.quoted),
            "Verified receipts " + cash(paid),
            "Refunds " + cash(x.refunded),
            ...JSON.parse(x.ledger || "[]").map(
              (z: any) => ist(z.at) + " " + z.kind + " " + cash(z.amount),
            ),
          ].join("\n");
          w.document.body.appendChild(paper);
          w.print();
        }}
      >
        Print / save PDF
      </button>
    </>
  );
}
