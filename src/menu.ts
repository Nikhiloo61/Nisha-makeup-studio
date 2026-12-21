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
