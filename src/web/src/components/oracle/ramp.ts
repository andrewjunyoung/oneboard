export const RAMP = ["#0d366b", "#184f95", "#256abf", "#3987e5", "#6da7ec", "#9ec5f4", "#cde2fb"];

const channels = (color: string): number[] => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));

function mix(from: string, to: string, t: number): string {
  const target = channels(to);
  const mixed = channels(from).map((v, i) => Math.round(v + (target[i] - v) * t));
  return "#" + mixed.map(v => v.toString(16).padStart(2, "0")).join("");
}

export function rampAt(t: number, ramp = RAMP): string {
  const x = Math.min(1, Math.max(0, t)) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  return mix(ramp[i], ramp[i + 1], x - i);
}

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

export function inkFor(color: string): string {
  const [r, g, b] = channels(color).map(v => linear(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.25 ? "#ffffff" : "#0b0b0b";
}
