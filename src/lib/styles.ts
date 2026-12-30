export type StyleId = "ceria" | "syahdu" | "nostalgia";

export type VideoStyle = {
  id: StyleId;
  name: string;
  description: string;
  defaultTitle: string;
  music: string;
  accent: string;
  secondsPerItem: number;
  transition: number;
  motion: number;
};

export const STYLES: VideoStyle[] = [
  {
    id: "ceria",
    name: "Liburan Ceria",
    description: "Musik riang, warna cerah",
    defaultTitle: "Liburan Keluarga",
    music: "mentari",
    accent: "#f2a65a",
    secondsPerItem: 7.5,
    transition: 0.45,
    motion: 0.14,
  },
  {
    id: "syahdu",
    name: "Umrah Syahdu",
    description: "Lembut dan tenang",
    defaultTitle: "Perjalanan Umrah",
    music: "teduh",
    accent: "#8fc1a9",
    secondsPerItem: 7.5,
    transition: 1.4,
    motion: 0.06,
  },
  {
    id: "nostalgia",
    name: "Reuni Nostalgia",
    description: "Hangat, gaya album lama",
    defaultTitle: "Reuni Kita",
    music: "kenangan",
    accent: "#d9b45a",
    secondsPerItem: 7.5,
    transition: 0.9,
    motion: 0.08,
  },
];

export function getStyle(id: StyleId): VideoStyle {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

export function defaultDuration(count: number, style: VideoStyle): number {
  const raw = Math.round((count * style.secondsPerItem) / 5) * 5;
  return Math.min(60, Math.max(15, raw));
}
