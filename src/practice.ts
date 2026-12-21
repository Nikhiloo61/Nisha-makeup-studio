// Only loaded into the personal preview. All interactions stay in this tab.
export const liveSite = "https://nisha-makeover-5nd1.onrender.com/";
let requests: any[] = [];
let menu: any[] | undefined;
export const practiceMenu = (original: any[]) => menu || original;
export const reserved = (day: string) =>
  requests
    .filter(
      (b) =>
        b.day === day && ["Awaiting payment", "Confirmed"].includes(b.status),
    )
    .map((b) => b.time);
export function practice(
  mode: string,
  data: any,
  list: boolean,
  mine: boolean,
  services: any[],
  signedIn: boolean,
) {
  if (list) return [...requests];
  if (mine)
    return {
      name: "Demo client",
      email: "Practice account",
      bookings: requests.filter((b) => b.member),
    };
  if (mode === "signin") return { token: "practice" };
  if (mode === "logout") return {};
  if (mode === "save") {
    const name = data.name.trim();
    if (
      !name ||
      services.some(
        (x) => x.id !== data.id && x.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("Choose a unique service name.");
    const current = services.find((x) => x.id === data.id);
    const item = {
      ...data,
      name,
      id: data.id || crypto.randomUUID(),
      image: data.photo || current?.image,
    };
    menu = current
      ? services.map((x) => (x.id === item.id ? item : x))
      : [...services, item];
    return { services: menu };
  }
  if (mode === "book") {
    const id = crypto.randomUUID().slice(0, 8);
    requests = [
      {
        ...data,
        id,
        member: signedIn,
        status: "Requested",
        quoted: data.price,
      },
      ...requests,
    ];
    return { id };
  }
  const row = requests.find((x) => x.id === data.id);
  if (!row) throw Error("Use a practice code created in this tab.");
  if (mode === "track") return { ...row };
  if (mode === "update") {
    if (data.action === "approve" && reserved(row.day).includes(row.time))
      throw Error("That time is already taken.");
    row.status =
      data.action === "approve"
        ? "Awaiting payment"
        : data.action === "confirm"
          ? "Confirmed"
          : "Cancelled";
    if (data.amount) row.amount = data.amount;
    return { ok: true };
  }
  throw Error("This action requires the live website.");
}
