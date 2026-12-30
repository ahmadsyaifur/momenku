export type StyleId = "ceria" | "syahdu" | "nostalgia" | "konser" | "ultah" | "nikah" | "sinema";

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
    music: "tropis",
    accent: "#f2a65a",
    secondsPerItem: 7.5,
    transition: 0.6,
    motion: 0.14,
  },
  {
    id: "syahdu",
    name: "Umrah Syahdu",
    description: "Lembut dan tenang",
    defaultTitle: "Perjalanan Umrah",
    music: "hening",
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
    music: "senja",
    accent: "#d9b45a",
    secondsPerItem: 7.5,
    transition: 0.9,
    motion: 0.08,
  },
  {
    id: "konser",
    name: "Nonton Konser",
    description: "Energik dengan nuansa malam",
    defaultTitle: "Malam Konser",
    music: "panggung",
    accent: "#c084fc",
    secondsPerItem: 5,
    transition: 0.35,
    motion: 0.16,
  },
  {
    id: "ultah",
    name: "Ulang Tahun",
    description: "Meriah dan penuh warna",
    defaultTitle: "Selamat Ulang Tahun",
    music: "pesta",
    accent: "#ff7eb6",
    secondsPerItem: 6,
    transition: 0.55,
    motion: 0.12,
  },
  {
    id: "nikah",
    name: "Pernikahan",
    description: "Romantis dan elegan",
    defaultTitle: "Hari Bahagia Kami",
    music: "janji",
    accent: "#f3d9c4",
    secondsPerItem: 7.5,
    transition: 1.3,
    motion: 0.07,
  },
  {
    id: "sinema",
    name: "Sinematik",
    description: "Dramatis seperti film",
    defaultTitle: "Kisah Kita",
    music: "layar",
    accent: "#e0a96d",
    secondsPerItem: 7.5,
    transition: 1,
    motion: 0.1,
  },
];

export function getStyle(id: StyleId): VideoStyle {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

export function defaultDuration(count: number, style: VideoStyle): number {
  const raw = Math.round((count * style.secondsPerItem) / 5) * 5;
  return Math.min(60, Math.max(15, raw));
}

export type FormatId = "vertical" | "square" | "landscape";

export type VideoFormat = {
  id: FormatId;
  name: string;
  ratio: string;
  hint: string;
  width: number;
  height: number;
};

export const FORMATS: VideoFormat[] = [
  { id: "vertical", name: "Vertikal", ratio: "9:16", hint: "Story, Reels, TikTok", width: 720, height: 1280 },
  { id: "square", name: "Persegi", ratio: "1:1", hint: "Feed dan WhatsApp", width: 960, height: 960 },
  { id: "landscape", name: "Lanskap", ratio: "16:9", hint: "Layar lebar, YouTube", width: 1280, height: 720 },
];

export function getFormat(id: FormatId): VideoFormat {
  return FORMATS.find((f) => f.id === id) ?? FORMATS[0];
}

export type CaptionPart = "start" | "middle" | "end";
export type Caption = { top: string; main: string; bottom: string };
export type Captions = Record<CaptionPart, Caption>;

export const CAPTION_PARTS: { id: CaptionPart; label: string }[] = [
  { id: "start", label: "Awal" },
  { id: "middle", label: "Tengah" },
  { id: "end", label: "Akhir" },
];

export const emptyCaption = (): Caption => ({ top: "", main: "", bottom: "" });

export function defaultCaptions(style: VideoStyle): Captions {
  return {
    start: { top: "", main: style.defaultTitle, bottom: "" },
    middle: emptyCaption(),
    end: { top: "", main: style.defaultTitle, bottom: "" },
  };
}

export const hasCaption = (c: Caption) => Boolean(c.top.trim() || c.main.trim() || c.bottom.trim());
