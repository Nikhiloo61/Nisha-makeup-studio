export const menu = [
  [
    "Bridal",
    "18,000",
    "A luminous base, softly sculpted eyes and a finish tailored to your jewellery and outfit.",
  ],
  [
    "Engagement",
    "8,000",
    "Satin skin, defined eyes and a soft lip for your ring ceremony.",
  ],
  [
    "Reception",
    "12,000",
    "A richer evening look with statement eyes and a long-wear finish.",
  ],
  [
    "Party",
    "3,500",
    "Fresh skin and a touch of colour for an intimate celebration.",
  ],
];
export const times = ["06:00", "10:00", "14:00", "18:00"];
export function today() {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 10);
}
export function options(cfg: any, service: any, group = 1, extra = false) {
  const pack = cfg[service.id] || {};
  return {
    minutes: (Number(pack.minutes) || 240) * group + (Number(cfg.buffer) || 0),
    price:
      (service.price + (extra ? Number(pack.addPrice) || 0 : 0)) * group +
      Number(cfg.travel || 0),
  };
}
export function starts(cfg: any): string[] {
  return cfg.hours ? cfg.hours.split(",").map((x: string) => x.trim()) : times;
}
export const mins = (t: string) =>
  Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
