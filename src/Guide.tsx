import React, { useState } from "react";
import { cash, Send } from "./Tools";
export function Guide({ services, open, looks }: any) {
  const [occasion, pick] = useState("Bridal"),
    [style, change] = useState("Soft"),
    [finish, choose] = useState("Dewy"),
    [tone, set] = useState("Warm"),
    [limit, budget] = useState("");
  const matches = services
    .filter((x: any) => !limit || x.price <= +limit)
    .sort(
      (a: any, b: any) =>
        Number(b.name === occasion) - Number(a.name === occasion) ||
        a.price - b.price,
    );
  return (
    <>
      <h3>Find your look</h3>
      <p>Studio guide · suggestions based on your selections</p>
      {[
        ["Occasion", services.map((x: any) => x.name), pick],
        ["Style", ["Soft", "Defined"], change],
        ["Outfit palette", ["Warm", "Cool", "Neutral"], set],
        ["Finish", ["Dewy", "Satin", "Matte"], choose],
      ].map(([name, values, fn]: any) => (
        <label key={name}>
          {name}
          <select onChange={(e) => fn(e.target.value)}>
            {values.map((v: string) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      ))}
      <label>
        Maximum budget ₹
        <input
          type="number"
          value={limit}
          onChange={(e) => budget(e.target.value)}
        />
      </label>
      <p>
        {finish} skin with{" "}
        {tone === "Warm"
          ? "copper and peach"
          : tone === "Cool"
            ? "rose and mauve"
            : "taupe and nude"}{" "}
        tones. Try{" "}
        {style === "Soft"
          ? "a loose bun and diffused liner"
          : "a sleek part and a crisp lash line"}
        .
      </p>
      {!matches.length && <p>No package fits this budget.</p>}
      {matches.slice(0, 2).map((x: any) => {
        const i = services.indexOf(x);
        return (
          <article key={x.id}>
            <img width={110} src={x.image} alt={looks[i]?.title || x.name} />
            <p>
              {x.name} · {cash(x.price)}{" "}
              {x.name !== occasion && " · Alternative"}
            </p>
            <button className="solid" onClick={() => open("book", i)}>
              Build package
            </button>
          </article>
        );
      })}
    </>
  );
}
export function Board({
  auth,
  client,
  looks,
  resize,
  refresh,
  saved,
  services,
  open,
}: any) {
  const prefs = client?.preferences || {};
  const [chosen, set] = useState<number[]>(prefs.looks || []);
  return (
    <details>
      <summary>Vision board and beauty preferences</summary>
      <p>Saved services on this device</p>
      <div className="row">
        {services.map(
          (x: any, i: number) =>
            saved.includes(x.id) && (
              <button
                key={x.id}
                className="line"
                onClick={() => open("detail", i)}
              >
                {x.name}
              </button>
            ),
        )}
      </div>
      <div className="row">
        {looks.map((x: any, i: number) => (
          <button
            key={i}
            aria-pressed={chosen.includes(i)}
            onClick={() =>
              set(
                chosen.includes(i)
                  ? chosen.filter((j) => j !== i)
                  : [...chosen, i],
              )
            }
          >
            <img width={78} src={x.image} alt={x.title} />
            {chosen.includes(i) ? "✓" : "+"}
          </button>
        ))}
      </div>
      {prefs.reference && (
        <img width={120} src={prefs.reference} alt="Saved outfit" />
      )}
      <Send
        action="preferences"
        token={auth}
        resize={resize}
        done={refresh}
        label="Save board"
        transform={(d: any) => ({ ...d, looks: chosen })}
      >
        <label>
          Colours, style and hair notes
          <textarea name="notes" maxLength={400} defaultValue={prefs.notes} />
        </label>
        <label>
          Optional private outfit reference · upload only with permission
          <input name="image" type="file" accept="image/*" />
        </label>
        {prefs.reference && (
          <label>
            <input type="checkbox" name="remove" /> Delete reference
          </label>
        )}
      </Send>
    </details>
  );
}
