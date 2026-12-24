import type { TravelMode, Waypoint } from "./types";

interface Corridor {
  a: string;
  b: string;
  modes: TravelMode[];
  via: Waypoint[];
}

const CORRIDORS: Corridor[] = [
  {
    a: "chennai",
    b: "bengaluru",
    modes: ["train", "bus"],
    via: [
      { lat: 13.0784, lon: 79.668, label: "Arakkonam" },
      { lat: 12.9698, lon: 79.1378, label: "Katpadi" },
      { lat: 12.7904, lon: 78.7167, label: "Ambur" },
      { lat: 12.5636, lon: 78.5731, label: "Jolarpettai" },
      { lat: 12.74, lon: 77.825, label: "Hosur" },
    ],
  },
  {
    a: "mumbai",
    b: "pune",
    modes: ["train", "bus"],
    via: [
      { lat: 18.9894, lon: 73.1175, label: "Panvel" },
      { lat: 18.7546, lon: 73.4062, label: "Lonavala" },
    ],
  },
  {
    a: "mumbai",
    b: "goa",
    modes: ["train", "bus"],
    via: [
      { lat: 18.9894, lon: 73.1175, label: "Panvel" },
      { lat: 18.437, lon: 73.12, label: "Roha" },
      { lat: 17.532, lon: 73.518, label: "Chiplun" },
      { lat: 16.9902, lon: 73.312, label: "Ratnagiri" },
      { lat: 16.27, lon: 73.71, label: "Kankavli" },
      { lat: 15.273, lon: 73.978, label: "Madgaon" },
    ],
  },
  {
    a: "mumbai",
    b: "margao",
    modes: ["train", "bus"],
    via: [
      { lat: 18.9894, lon: 73.1175, label: "Panvel" },
      { lat: 17.532, lon: 73.518, label: "Chiplun" },
      { lat: 16.9902, lon: 73.312, label: "Ratnagiri" },
      { lat: 15.273, lon: 73.978, label: "Madgaon" },
    ],
  },
  {
    a: "mumbai",
    b: "panaji",
    modes: ["train", "bus"],
    via: [
      { lat: 18.437, lon: 73.12, label: "Roha" },
      { lat: 16.9902, lon: 73.312, label: "Ratnagiri" },
      { lat: 15.49, lon: 73.91, label: "Karmali" },
    ],
  },
  {
    a: "chennai",
    b: "tirupati",
    modes: ["train", "bus"],
    via: [
      { lat: 13.18, lon: 79.63, label: "Tiruttani" },
      { lat: 13.636, lon: 79.513, label: "Renigunta" },
    ],
  },
  {
    a: "delhi",
    b: "jaipur",
    modes: ["train", "bus"],
    via: [
      { lat: 28.199, lon: 76.617, label: "Rewari" },
      { lat: 27.553, lon: 76.6346, label: "Alwar" },
    ],
  },
  {
    a: "bengaluru",
    b: "hyderabad",
    modes: ["train", "bus"],
    via: [
      { lat: 14.6819, lon: 77.6006, label: "Anantapur" },
      { lat: 15.8281, lon: 78.0373, label: "Kurnool" },
    ],
  },
  {
    a: "delhi",
    b: "mumbai",
    modes: ["train"],
    via: [
      { lat: 25.2138, lon: 75.8648, label: "Kota" },
      { lat: 23.3315, lon: 75.0367, label: "Ratlam" },
      { lat: 22.3072, lon: 73.1812, label: "Vadodara" },
      { lat: 21.1702, lon: 72.8311, label: "Surat" },
    ],
  },
  {
    a: "delhi",
    b: "mumbai",
    modes: ["bus"],
    via: [
      { lat: 26.9124, lon: 75.7873, label: "Jaipur" },
      { lat: 24.5854, lon: 73.7125, label: "Udaipur" },
      { lat: 23.0225, lon: 72.5714, label: "Ahmedabad" },
      { lat: 21.1702, lon: 72.8311, label: "Surat" },
    ],
  },
  {
    a: "chennai",
    b: "madurai",
    modes: ["train", "bus"],
    via: [
      { lat: 11.9401, lon: 79.4861, label: "Viluppuram" },
      { lat: 10.7905, lon: 78.7047, label: "Tiruchirappalli" },
      { lat: 10.3673, lon: 77.9803, label: "Dindigul" },
    ],
  },
  {
    a: "chennai",
    b: "coimbatore",
    modes: ["train", "bus"],
    via: [
      { lat: 12.9698, lon: 79.1378, label: "Katpadi" },
      { lat: 11.6643, lon: 78.146, label: "Salem" },
      { lat: 11.341, lon: 77.7172, label: "Erode" },
    ],
  },
  {
    a: "bengaluru",
    b: "mysuru",
    modes: ["train", "bus"],
    via: [{ lat: 12.524, lon: 76.895, label: "Mandya" }],
  },
  {
    a: "hyderabad",
    b: "vijayawada",
    modes: ["train", "bus"],
    via: [{ lat: 16.9891, lon: 80.0, label: "Suryapet" }],
  },
  {
    a: "mumbai",
    b: "ahmedabad",
    modes: ["train", "bus"],
    via: [
      { lat: 21.1702, lon: 72.8311, label: "Surat" },
      { lat: 22.3072, lon: 73.1812, label: "Vadodara" },
    ],
  },
  {
    a: "delhi",
    b: "agra",
    modes: ["train", "bus"],
    via: [{ lat: 27.4924, lon: 77.6737, label: "Mathura" }],
  },
  {
    a: "kolkata",
    b: "bhubaneswar",
    modes: ["train", "bus"],
    via: [{ lat: 22.346, lon: 87.232, label: "Kharagpur" }],
  },
  {
    a: "kochi",
    b: "bengaluru",
    modes: ["train", "bus"],
    via: [
      { lat: 10.5276, lon: 76.2144, label: "Thrissur" },
      { lat: 10.7867, lon: 76.6548, label: "Palakkad" },
      { lat: 11.0168, lon: 76.9558, label: "Coimbatore" },
    ],
  },
  {
    a: "chennai",
    b: "kochi",
    modes: ["train"],
    via: [
      { lat: 11.6643, lon: 78.146, label: "Salem" },
      { lat: 11.0168, lon: 76.9558, label: "Coimbatore" },
      { lat: 10.7867, lon: 76.6548, label: "Palakkad" },
    ],
  },
  {
    a: "pune",
    b: "goa",
    modes: ["bus", "train"],
    via: [
      { lat: 17.6805, lon: 74.0183, label: "Satara" },
      { lat: 16.705, lon: 74.2433, label: "Kolhapur" },
      { lat: 15.8497, lon: 74.4977, label: "Belagavi" },
    ],
  },
  {
    a: "bengaluru",
    b: "goa",
    modes: ["train", "bus"],
    via: [
      { lat: 13.3379, lon: 77.1173, label: "Tumakuru" },
      { lat: 14.4644, lon: 75.9218, label: "Davanagere" },
      { lat: 15.3647, lon: 75.124, label: "Hubballi" },
    ],
  },
  {
    a: "delhi",
    b: "chandigarh",
    modes: ["train", "bus"],
    via: [
      { lat: 29.3909, lon: 76.9635, label: "Panipat" },
      { lat: 30.3782, lon: 76.7767, label: "Ambala" },
    ],
  },
  {
    a: "delhi",
    b: "lucknow",
    modes: ["train", "bus"],
    via: [{ lat: 26.4499, lon: 80.3319, label: "Kanpur" }],
  },
  {
    a: "mumbai",
    b: "nagpur",
    modes: ["train"],
    via: [
      { lat: 19.9975, lon: 73.7898, label: "Nashik" },
      { lat: 20.7002, lon: 77.0082, label: "Akola" },
    ],
  },
  {
    a: "hyderabad",
    b: "chennai",
    modes: ["train", "bus"],
    via: [
      { lat: 15.8281, lon: 78.0373, label: "Kurnool" },
      { lat: 14.4673, lon: 78.8242, label: "Kadapa" },
      { lat: 13.6288, lon: 79.4192, label: "Tirupati" },
    ],
  },
];

function pairKey(a: string, b: string): string {
  return [a, b].sort().join("|");
}

export function corridorWaypoints(
  originKey: string,
  destKey: string,
  mode: TravelMode,
): Waypoint[] {
  if (mode === "flight") return [];
  const key = pairKey(originKey, destKey);
  const match = CORRIDORS.find(
    (corridor) => pairKey(corridor.a, corridor.b) === key && corridor.modes.includes(mode),
  );
  if (!match) return [];
  const forward = match.a === originKey || (match.a !== destKey && match.b === destKey);
  const via = forward && match.a === originKey ? match.via : [...match.via].reverse();
  if (match.a === originKey && match.b === destKey) return match.via;
  if (match.b === originKey && match.a === destKey) return [...match.via].reverse();
  return via;
}

export interface PopularCorridor {
  id: string;
  mode: TravelMode;
  originId: string;
  destId: string;
  title: string;
  detail: string;
}

export const POPULAR_CORRIDORS: PopularCorridor[] = [
  {
    id: "maa-blr-train",
    mode: "train",
    originId: "station-mas",
    destId: "station-sbc",
    title: "Chennai → Bengaluru",
    detail: "Train",
  },
  {
    id: "bom-pune-bus",
    mode: "bus",
    originId: "city-mumbai",
    destId: "city-pune",
    title: "Mumbai → Pune",
    detail: "Bus",
  },
  {
    id: "bom-goa-train",
    mode: "train",
    originId: "station-csmt",
    destId: "station-mao",
    title: "Mumbai → Goa",
    detail: "Train",
  },
  {
    id: "maa-tpty-bus",
    mode: "bus",
    originId: "city-chennai",
    destId: "city-tirupati",
    title: "Chennai → Tirupati",
    detail: "Bus",
  },
  {
    id: "del-jai-train",
    mode: "train",
    originId: "station-ndls",
    destId: "station-jp",
    title: "Delhi → Jaipur",
    detail: "Train",
  },
  {
    id: "blr-hyd-bus",
    mode: "bus",
    originId: "city-bengaluru",
    destId: "city-hyderabad",
    title: "Bengaluru → Hyderabad",
    detail: "Bus",
  },
  {
    id: "del-bom-flight",
    mode: "flight",
    originId: "airport-del",
    destId: "airport-bom",
    title: "Delhi → Mumbai",
    detail: "Flight",
  },
  {
    id: "maa-dxb-flight",
    mode: "flight",
    originId: "airport-maa",
    destId: "airport-dxb",
    title: "Chennai → Dubai",
    detail: "Flight",
  },
];
