import { interpolateGreatCircle } from "./geo";
import type { Place, TravelMode, Waypoint } from "./types";

export type RouteSource = "curated-corridor" | "great-circle-flight" | "estimated-geodesic" | "timetable-halts";
export type RouteConfidence = "High" | "Estimated" | "Medium";

export interface RouteGeometry {
  waypoints: Waypoint[];
  source: RouteSource;
  confidence: RouteConfidence;
  label: string;
  notes: string[];
}

interface Corridor {
  a: string;
  b: string;
  modes: TravelMode[];
  via: Waypoint[];
  notes?: string[];
}

const CORRIDORS: Corridor[] = [
  {
    a: "chennai",
    b: "bengaluru",
    modes: ["train"],
    via: [
      { lat: 13.0784, lon: 79.668, label: "Arakkonam" },
      { lat: 12.9698, lon: 79.1378, label: "Katpadi" },
      { lat: 12.916, lon: 79.067, label: "Gudiyatham" },
      { lat: 12.834, lon: 78.868, label: "Vaniyambadi" },
      { lat: 12.7904, lon: 78.7167, label: "Ambur" },
      { lat: 12.5636, lon: 78.5731, label: "Jolarpettai" },
      { lat: 12.991, lon: 78.178, label: "Bangarapet" },
      { lat: 13.007, lon: 77.758, label: "Whitefield" },
    ],
  },
  {
    a: "chennai",
    b: "bengaluru",
    modes: ["bus"],
    via: [
      { lat: 12.925, lon: 80.1, label: "Tambaram" },
      { lat: 12.8342, lon: 79.7036, label: "Kanchipuram" },
      { lat: 12.7904, lon: 78.7167, label: "Ambur" },
      { lat: 12.74, lon: 77.825, label: "Hosur" },
      { lat: 12.845, lon: 77.66, label: "Electronic City" },
    ],
  },
  {
    a: "ambur",
    b: "bengaluru",
    modes: ["bus", "train"],
    via: [
      { lat: 12.682, lon: 78.62, label: "Vaniyambadi" },
      { lat: 12.5636, lon: 78.5731, label: "Jolarpettai" },
      { lat: 12.5186, lon: 78.2137, label: "Krishnagiri" },
      { lat: 12.74, lon: 77.825, label: "Hosur" },
    ],
  },
  {
    a: "mumbai",
    b: "pune",
    modes: ["train"],
    via: [
      { lat: 19.033, lon: 73.029, label: "Kalyan" },
      { lat: 18.9894, lon: 73.1175, label: "Panvel" },
      { lat: 18.86, lon: 73.29, label: "Karjat" },
      { lat: 18.7546, lon: 73.4062, label: "Lonavala" },
      { lat: 18.72, lon: 73.55, label: "Talegaon" },
    ],
  },
  {
    a: "mumbai",
    b: "pune",
    modes: ["bus"],
    via: [
      { lat: 19.033, lon: 73.016, label: "Panvel Bypass" },
      { lat: 18.91, lon: 73.32, label: "Khalapur" },
      { lat: 18.755, lon: 73.407, label: "Lonavala" },
      { lat: 18.748, lon: 73.407, label: "Khandala" },
      { lat: 18.677, lon: 73.55, label: "Talegaon Dabhade" },
    ],
  },
  {
    a: "mumbai",
    b: "goa",
    modes: ["train", "bus"],
    via: [
      { lat: 18.9894, lon: 73.1175, label: "Panvel" },
      { lat: 18.437, lon: 73.12, label: "Roha" },
      { lat: 17.99, lon: 73.27, label: "Khed" },
      { lat: 17.532, lon: 73.518, label: "Chiplun" },
      { lat: 16.9902, lon: 73.312, label: "Ratnagiri" },
      { lat: 16.55, lon: 73.47, label: "Rajapur Road" },
      { lat: 16.27, lon: 73.71, label: "Kankavli" },
      { lat: 16.06, lon: 73.68, label: "Kudal" },
      { lat: 15.273, lon: 73.978, label: "Madgaon" },
    ],
  },
  {
    a: "mumbai",
    b: "margao",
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
    b: "panaji",
    modes: ["train", "bus"],
    via: [
      { lat: 18.437, lon: 73.12, label: "Roha" },
      { lat: 16.9902, lon: 73.312, label: "Ratnagiri" },
      { lat: 15.63, lon: 73.85, label: "Thivim" },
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
    a: "chennai",
    b: "puducherry",
    modes: ["train"],
    via: [
      { lat: 12.925, lon: 80.1, label: "Tambaram" },
      { lat: 12.682, lon: 79.989, label: "Chengalpattu" },
      { lat: 12.496, lon: 79.89, label: "Madurantakam" },
      { lat: 12.226, lon: 79.65, label: "Tindivanam" },
      { lat: 12.05, lon: 79.84, label: "Auroville Road" },
    ],
  },
  {
    a: "chennai",
    b: "puducherry",
    modes: ["bus"],
    via: [
      { lat: 12.983, lon: 80.259, label: "Thiruvanmiyur" },
      { lat: 12.6208, lon: 80.1945, label: "Mahabalipuram" },
      { lat: 12.502, lon: 80.16, label: "Kalpakkam" },
      { lat: 12.192, lon: 79.944, label: "Marakkanam" },
    ],
    notes: [
      "Bus geometry follows the East Coast Road along the Bay of Bengal. Individual operators may use the inland GST road instead.",
    ],
  },
  {
    a: "delhi",
    b: "jaipur",
    modes: ["train"],
    via: [
      { lat: 28.4089, lon: 77.3178, label: "Faridabad" },
      { lat: 28.148, lon: 77.326, label: "Palwal" },
      { lat: 27.89, lon: 76.62, label: "Rewari" },
      { lat: 27.7, lon: 76.2, label: "Alwar Road" },
      { lat: 27.553, lon: 76.6346, label: "Alwar" },
      { lat: 27.22, lon: 76.03, label: "Bandikui" },
      { lat: 27.04, lon: 75.89, label: "Dausa" },
    ],
  },
  {
    a: "delhi",
    b: "jaipur",
    modes: ["bus"],
    via: [
      { lat: 28.4595, lon: 77.0266, label: "Gurugram" },
      { lat: 28.199, lon: 76.617, label: "Rewari" },
      { lat: 27.89, lon: 76.28, label: "Shahpura" },
      { lat: 27.553, lon: 76.6346, label: "Alwar" },
      { lat: 27.39, lon: 76.0, label: "Kotputli" },
      { lat: 27.18, lon: 75.83, label: "Shahpura Jaipur" },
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
      { lat: 27.4924, lon: 77.6737, label: "Mathura" },
      { lat: 26.45, lon: 76.92, label: "Gangapur City" },
      { lat: 26.0, lon: 76.35, label: "Sawai Madhopur" },
      { lat: 25.2138, lon: 75.8648, label: "Kota" },
      { lat: 24.18, lon: 75.7, label: "Ramganj Mandi" },
      { lat: 23.3315, lon: 75.0367, label: "Ratlam" },
      { lat: 22.75, lon: 74.6, label: "Meghnagar" },
      { lat: 22.3072, lon: 73.1812, label: "Vadodara" },
      { lat: 21.7, lon: 72.97, label: "Bharuch" },
      { lat: 21.1702, lon: 72.8311, label: "Surat" },
      { lat: 20.61, lon: 72.93, label: "Vapi" },
      { lat: 19.7, lon: 72.77, label: "Palghar" },
      { lat: 19.218, lon: 72.978, label: "Borivali" },
    ],
  },
  {
    a: "delhi",
    b: "mumbai",
    modes: ["bus"],
    via: [
      { lat: 26.9124, lon: 75.7873, label: "Jaipur" },
      { lat: 25.35, lon: 74.64, label: "Bhilwara" },
      { lat: 24.5854, lon: 73.7125, label: "Udaipur" },
      { lat: 23.0225, lon: 72.5714, label: "Ahmedabad" },
      { lat: 21.1702, lon: 72.8311, label: "Surat" },
    ],
  },
  {
    a: "chennai",
    b: "delhi",
    modes: ["train"],
    via: [
      { lat: 14.15, lon: 79.85, label: "Gudur" },
      { lat: 14.4426, lon: 79.9865, label: "Nellore" },
      { lat: 15.5, lon: 80.05, label: "Ongole" },
      { lat: 16.5062, lon: 80.648, label: "Vijayawada" },
      { lat: 17.0, lon: 81.78, label: "Rajahmundry" },
      { lat: 17.6868, lon: 83.2185, label: "Visakhapatnam" },
      { lat: 18.3, lon: 83.9, label: "Vizianagaram" },
      { lat: 19.8, lon: 85.83, label: "Bhubaneswar" },
      { lat: 21.47, lon: 83.98, label: "Sambalpur" },
      { lat: 22.08, lon: 82.14, label: "Bilaspur" },
      { lat: 23.18, lon: 79.99, label: "Jabalpur" },
      { lat: 24.57, lon: 80.83, label: "Satna" },
      { lat: 25.45, lon: 81.85, label: "Prayagraj" },
      { lat: 26.45, lon: 80.33, label: "Kanpur" },
      { lat: 27.18, lon: 78.02, label: "Agra" },
      { lat: 27.88, lon: 78.08, label: "Aligarh" },
    ],
    notes: [
      "This is a curated Grand Trunk / east-coast-style corridor sketch using major junctions. Individual trains may use a different booked path.",
    ],
  },
  {
    a: "chennai",
    b: "delhi",
    modes: ["bus"],
    via: [
      { lat: 14.4426, lon: 79.9865, label: "Nellore" },
      { lat: 16.5062, lon: 80.648, label: "Vijayawada" },
      { lat: 17.385, lon: 78.4867, label: "Hyderabad" },
      { lat: 21.1458, lon: 79.0882, label: "Nagpur" },
      { lat: 23.2599, lon: 77.4126, label: "Bhopal" },
      { lat: 25.4484, lon: 78.5685, label: "Jhansi" },
      { lat: 27.1767, lon: 78.0081, label: "Agra" },
    ],
  },
  {
    a: "kalka",
    b: "shimla",
    modes: ["train"],
    via: [
      { lat: 30.86, lon: 76.96, label: "Taksal" },
      { lat: 30.87, lon: 76.99, label: "Gumman" },
      { lat: 30.88, lon: 77.01, label: "Koti" },
      { lat: 30.898, lon: 77.017, label: "Dharampur" },
      { lat: 30.91, lon: 77.05, label: "Kumarhatti" },
      { lat: 30.893, lon: 77.086, label: "Barog" },
      { lat: 30.9045, lon: 77.0967, label: "Solan" },
      { lat: 30.97, lon: 77.106, label: "Kandaghat" },
      { lat: 31.02, lon: 77.12, label: "Kanoh" },
      { lat: 31.05, lon: 77.13, label: "Shoghi" },
      { lat: 31.07, lon: 77.14, label: "Taradevi" },
      { lat: 31.09, lon: 77.15, label: "Jutogh" },
      { lat: 31.1, lon: 77.16, label: "Summer Hill" },
    ],
    notes: [
      "Kalka–Shimla trains reverse direction at some hill stations. After a reversal, left and right windows swap relative to the landscape. Recommendations use the overall corridor heading and stay estimated until you board.",
    ],
  },
  {
    a: "bengaluru",
    b: "ooty",
    modes: ["bus"],
    via: [
      { lat: 12.74, lon: 77.28, label: "Bidadi" },
      { lat: 12.52, lon: 76.9, label: "Mandya" },
      { lat: 12.2958, lon: 76.6394, label: "Mysuru" },
      { lat: 12.12, lon: 76.68, label: "Nanjangud" },
      { lat: 11.74, lon: 76.69, label: "Gundlupet" },
      { lat: 11.67, lon: 76.63, label: "Bandipur" },
      { lat: 11.55, lon: 76.63, label: "Theppakadu" },
      { lat: 11.48, lon: 76.64, label: "Gudalur" },
    ],
  },
  {
    a: "bengaluru",
    b: "ooty",
    modes: ["train"],
    via: [
      { lat: 12.524, lon: 76.895, label: "Mandya" },
      { lat: 12.2958, lon: 76.6394, label: "Mysuru" },
      { lat: 11.41, lon: 76.7, label: "Udagamandalam" },
    ],
    notes: [
      "Direct Bengaluru–Ooty rail service is limited. This path follows the Mysuru side of the Nilgiri approach and is a curated estimate, not a live timetable.",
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

function orientedVia(match: Corridor, originKey: string, destKey: string): Waypoint[] {
  if (match.a === originKey && match.b === destKey) return match.via;
  if (match.b === originKey && match.a === destKey) return [...match.via].reverse();
  return match.via;
}

function findCorridor(originKey: string, destKey: string, mode: TravelMode): Corridor | undefined {
  const key = pairKey(originKey, destKey);
  return CORRIDORS.find(
    (corridor) => pairKey(corridor.a, corridor.b) === key && corridor.modes.includes(mode),
  );
}

export function corridorWaypoints(originKey: string, destKey: string, mode: TravelMode): Waypoint[] {
  if (mode === "flight") return [];
  const match = findCorridor(originKey, destKey, mode);
  if (!match) return [];
  return orientedVia(match, originKey, destKey);
}

function greatCircleWaypoints(origin: Place, destination: Place, samples = 12): Waypoint[] {
  const points: Waypoint[] = [];
  for (let i = 1; i < samples; i += 1) {
    const point = interpolateGreatCircle(origin, destination, i / samples);
    points.push({ lat: point.lat, lon: point.lon });
  }
  return points;
}

/**
 * Route geometry. For trains picked from the timetable, `via` holds the real
 * intermediate halts (with database coordinates) between boarding and
 * alighting; those beat a generic corridor because they are this train's
 * actual line.
 */
export function resolveRouteGeometry(
  origin: Place,
  destination: Place,
  mode: TravelMode,
  via?: Waypoint[],
): RouteGeometry {
  const halts = mode === "train" && via ? via : [];
  const haltsGeometry: RouteGeometry = {
    waypoints: halts,
    source: "timetable-halts",
    confidence: "Medium",
    label: "Real timetable halts · Medium",
    notes: [
      "The route runs through this train's real timetable halts (Trains at a Glance 2026). Track curves between halts are still simplified.",
    ],
  };
  if (halts.length >= 2) return haltsGeometry;
  if (mode === "flight") {
    return {
      waypoints: greatCircleWaypoints(origin, destination),
      source: "great-circle-flight",
      confidence: "Estimated",
      label: "Great-circle flight path · Estimated",
      notes: [
        "Flights follow a great-circle geodesic between the selected airports. Actual airways, SIDs, and STARs can differ.",
      ],
    };
  }

  const match = findCorridor(origin.corridorKey, destination.corridorKey, mode);
  if (match) {
    return {
      waypoints: orientedVia(match, origin.corridorKey, destination.corridorKey),
      source: "curated-corridor",
      confidence: "Medium",
      label: "Curated simplified corridor · Medium",
      notes: match.notes ?? [
        "Waypoints follow real intermediate towns and junctions on this corridor. Track or highway curves between those points are still simplified.",
      ],
    };
  }

  if (halts.length === 1) return haltsGeometry;

  return {
    waypoints: [],
    source: "estimated-geodesic",
    confidence: "Estimated",
    label: "Estimated geodesic route · Estimated",
    notes: [
      "No curated corridor is stored for this pair, so SunSeat uses a labelled geodesic estimate between the two places.",
    ],
  };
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
