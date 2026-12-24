import type { TravelMode } from "./types";

export interface KnownService {
  id: string;
  mode: TravelMode;
  code: string;
  name: string;
  originId: string;
  destId: string;
  durationMin: number;
  aliases: string[];
}

/** Typical booked corridors. Durations are published-style estimates, not live running times. */
export const KNOWN_SERVICES: KnownService[] = [
  {
    id: "12621",
    mode: "train",
    code: "12621",
    name: "Tamil Nadu Express",
    originId: "station-mas",
    destId: "station-ndls",
    durationMin: 1800,
    aliases: ["tamil nadu", "tamilnadu express"],
  },
  {
    id: "12622",
    mode: "train",
    code: "12622",
    name: "Tamil Nadu Express",
    originId: "station-ndls",
    destId: "station-mas",
    durationMin: 1800,
    aliases: ["tamil nadu return"],
  },
  {
    id: "12007",
    mode: "train",
    code: "12007",
    name: "Chennai Mysuru Shatabdi",
    originId: "station-mas",
    destId: "station-sbc",
    durationMin: 300,
    aliases: ["shatabdi chennai", "mas sbc shatabdi"],
  },
  {
    id: "12008",
    mode: "train",
    code: "12008",
    name: "Mysuru Chennai Shatabdi",
    originId: "station-sbc",
    destId: "station-mas",
    durationMin: 300,
    aliases: ["shatabdi bengaluru"],
  },
  {
    id: "12951",
    mode: "train",
    code: "12951",
    name: "Mumbai Rajdhani",
    originId: "station-ndls",
    destId: "station-mmct",
    durationMin: 930,
    aliases: ["rajdhani", "mumbai rajdhani"],
  },
  {
    id: "12952",
    mode: "train",
    code: "12952",
    name: "New Delhi Rajdhani",
    originId: "station-mmct",
    destId: "station-ndls",
    durationMin: 930,
    aliases: ["rajdhani return"],
  },
  {
    id: "10103",
    mode: "train",
    code: "10103",
    name: "Mandovi Express",
    originId: "station-csmt",
    destId: "station-mao",
    durationMin: 720,
    aliases: ["mandovi", "konkan"],
  },
  {
    id: "12011",
    mode: "train",
    code: "12011",
    name: "Kalka Shatabdi",
    originId: "station-ndls",
    destId: "station-klk",
    durationMin: 255,
    aliases: ["kalka shatabdi"],
  },
  {
    id: "52453",
    mode: "train",
    code: "52453",
    name: "Kalka Shimla Express",
    originId: "station-klk",
    destId: "station-sml",
    durationMin: 320,
    aliases: ["toy train", "himalayan queen", "kalka shimla"],
  },
  {
    id: "12002",
    mode: "train",
    code: "12002",
    name: "Bhopal Shatabdi",
    originId: "station-ndls",
    destId: "station-jp",
    durationMin: 270,
    aliases: ["delhi jaipur"],
  },
];

export function searchServices(query: string, mode: TravelMode, limit = 6): KnownService[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return KNOWN_SERVICES.filter((service) => service.mode === mode)
    .map((service) => {
      const hay = [service.code, service.name, ...service.aliases].join(" ").toLowerCase();
      let score = 0;
      if (service.code.toLowerCase() === q) score = 100;
      else if (service.code.toLowerCase().startsWith(q)) score = 90;
      else if (service.name.toLowerCase().includes(q) || hay.includes(q)) score = 70;
      return { service, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.service);
}
