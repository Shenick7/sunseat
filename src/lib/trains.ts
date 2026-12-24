import type { TravelMode } from "./types";

export interface KnownService {
  id: string;
  mode: TravelMode;
  code: string;
  name: string;
  originId: string;
  destId: string;
  durationMin: number;
  departureTime: string;
  aliases: string[];
}

type TrainRow = [
  code: string,
  name: string,
  originId: string,
  destId: string,
  durationMin: number,
  departureTime: string,
  aliases?: string,
];

/** Typical booked corridors. Times and durations are published-style estimates, not live running times. */
const TRAIN_ROWS: TrainRow[] = [
  ["12609", "MGR Chennai Central – Mysuru SF Express", "station-mas", "station-mys", 430, "13:30", "chennai mysuru sf|mysore express"],
  ["12610", "Mysuru – MGR Chennai Central SF Express", "station-mys", "station-mas", 430, "21:15", "mysuru chennai sf"],
  ["12607", "Lalbagh SF Express", "station-mas", "station-sbc", 370, "15:30", "lalbagh"],
  ["12608", "Lalbagh SF Express", "station-sbc", "station-mas", 370, "06:20", "lalbagh return"],
  ["12639", "Brindavan SF Express", "station-mas", "station-sbc", 380, "07:40", "brindavan"],
  ["12640", "Brindavan SF Express", "station-sbc", "station-mas", 380, "14:45", "brindavan return"],
  ["12007", "MGR Chennai Central – Mysuru Shatabdi Express", "station-mas", "station-mys", 415, "06:00", "chennai mysuru shatabdi"],
  ["12008", "Mysuru – MGR Chennai Central Shatabdi Express", "station-mys", "station-mas", 415, "14:15", "mysuru shatabdi"],
  ["20607", "MGR Chennai Central – Mysuru Vande Bharat Express", "station-mas", "station-mys", 390, "13:05", "mysuru vande bharat"],
  ["20608", "Mysuru – MGR Chennai Central Vande Bharat Express", "station-mys", "station-mas", 390, "05:50", "chennai vande bharat mysuru"],
  ["12657", "Chennai – Bengaluru Mail", "station-mas", "station-sbc", 400, "22:40", "bangalore mail"],
  ["12658", "Bengaluru – Chennai Mail", "station-sbc", "station-mas", 400, "22:30", "chennai mail"],
  ["12679", "Chennai – Coimbatore Intercity SF Express", "station-mas", "station-cbe", 370, "07:15", "coimbatore intercity"],
  ["12680", "Coimbatore – Chennai Intercity SF Express", "station-cbe", "station-mas", 370, "14:30", "intercity chennai"],
  ["12675", "Kovai SF Express", "station-mas", "station-cbe", 455, "06:10", "kovai"],
  ["12676", "Kovai SF Express", "station-cbe", "station-mas", 455, "15:15", "kovai return"],
  ["12677", "Bengaluru – Ernakulam Intercity Express", "station-sbc", "station-ers", 660, "06:00", "ernakulam intercity"],
  ["12678", "Ernakulam – Bengaluru Intercity Express", "station-ers", "station-sbc", 660, "13:10", "bangalore intercity"],
  ["16021", "Kaveri Express", "station-mas", "station-mys", 490, "21:15", "kaveri"],
  ["16022", "Kaveri Express", "station-mys", "station-mas", 490, "21:00", "kaveri return"],
  ["12051", "Mumbai – Madgaon Jan Shatabdi Express", "station-csmt", "station-mao", 510, "05:25", "jan shatabdi goa"],
  ["12052", "Madgaon – Mumbai Jan Shatabdi Express", "station-mao", "station-csmt", 530, "13:05", "jan shatabdi mumbai"],
  ["22229", "Mumbai – Madgaon Vande Bharat Express", "station-csmt", "station-mao", 465, "05:25", "goa vande bharat"],
  ["22230", "Madgaon – Mumbai Vande Bharat Express", "station-mao", "station-csmt", 480, "12:30", "mumbai vande bharat goa"],
  ["12123", "Deccan Queen", "station-csmt", "station-pune", 195, "17:10", "deccan queen"],
  ["12124", "Deccan Queen", "station-pune", "station-csmt", 195, "07:15", "deccan queen return"],
  ["12001", "Bhopal / Rani Kamlapati Shatabdi Express", "station-ndls", "station-rkmp", 510, "06:00", "bhopal shatabdi"],
  ["12002", "Bhopal / Rani Kamlapati Shatabdi Express", "station-rkmp", "station-ndls", 510, "15:00", "rani kamlapati shatabdi"],
  ["12009", "Mumbai – Ahmedabad Shatabdi Express", "station-mmct", "station-adi", 385, "06:20", "ahmedabad shatabdi"],
  ["12010", "Ahmedabad – Mumbai Shatabdi Express", "station-adi", "station-mmct", 400, "15:00", "mumbai shatabdi"],
  ["12951", "Mumbai Rajdhani Express", "station-mmct", "station-ndls", 930, "17:00", "mumbai rajdhani"],
  ["12952", "New Delhi Rajdhani Express", "station-ndls", "station-mmct", 955, "16:35", "delhi rajdhani mumbai"],
  ["12301", "Howrah Rajdhani Express", "station-hwh", "station-ndls", 1035, "16:50", "howrah rajdhani"],
  ["12302", "Howrah Rajdhani Express", "station-ndls", "station-hwh", 1045, "16:55", "delhi howrah rajdhani"],
  ["12423", "Dibrugarh Rajdhani Express", "station-dbrg", "station-ndls", 2260, "20:20", "dibrugarh rajdhani"],
  ["12424", "Dibrugarh Rajdhani Express", "station-ndls", "station-dbrg", 2280, "16:20", "rajdhani dibrugarh"],
  ["22435", "New Delhi – Varanasi Vande Bharat Express", "station-ndls", "station-bsb", 480, "06:00", "varanasi vande bharat"],
  ["22436", "Varanasi – New Delhi Vande Bharat Express", "station-bsb", "station-ndls", 480, "15:00", "delhi vande bharat varanasi"],
  ["12015", "Ajmer Shatabdi Express", "station-ndls", "station-aii", 405, "06:05", "ajmer shatabdi"],
  ["12016", "Ajmer Shatabdi Express", "station-aii", "station-ndls", 405, "15:40", "ajmer shatabdi return"],
  ["12621", "Tamil Nadu Express", "station-mas", "station-ndls", 1980, "22:00", "tamil nadu|tamilnadu express"],
  ["12622", "Tamil Nadu Express", "station-ndls", "station-mas", 1965, "21:05", "tamil nadu return"],
  ["12627", "Karnataka Express", "station-sbc", "station-ndls", 2160, "19:20", "karnataka express"],
  ["12628", "Karnataka Express", "station-ndls", "station-sbc", 2140, "20:20", "karnataka return"],
  ["12723", "Telangana Express", "station-hyb", "station-ndls", 1680, "06:00", "telangana express"],
  ["12724", "Telangana Express", "station-ndls", "station-hyb", 1695, "16:00", "telangana return"],
  ["12759", "Charminar Express", "station-mas", "station-hyb", 845, "18:10", "charminar"],
  ["12760", "Charminar Express", "station-hyb", "station-mas", 850, "18:00", "charminar return"],
  ["12603", "Chennai – Hyderabad SF Express", "station-mas", "station-hyb", 800, "17:15", "chennai hyderabad sf"],
  ["12604", "Hyderabad – Chennai SF Express", "station-hyb", "station-mas", 805, "16:40", "hyderabad chennai sf"],
  ["12841", "Coromandel Express", "station-hwh", "station-mas", 1650, "14:50", "coromandel"],
  ["12842", "Coromandel Express", "station-mas", "station-hwh", 1660, "08:45", "coromandel return"],
  ["12625", "Kerala Express", "station-tvc", "station-ndls", 2710, "11:15", "kerala express"],
  ["12626", "Kerala Express", "station-ndls", "station-tvc", 2730, "20:10", "kerala return"],
  ["12617", "Mangala Lakshadweep Express", "station-ers", "station-nzm", 2680, "14:20", "mangala|lakshadweep"],
  ["12618", "Mangala Lakshadweep Express", "station-nzm", "station-ers", 2700, "05:40", "mangala return"],
  ["52451", "Kalka – Shimla Shivalik Deluxe Express", "station-klk", "station-sml", 325, "05:30", "shivalik deluxe"],
  ["52452", "Shimla – Kalka Shivalik Deluxe Express", "station-sml", "station-klk", 320, "17:40", "shivalik return"],
  ["52453", "Kalka Shimla Express", "station-klk", "station-sml", 320, "12:10", "toy train|himalayan queen|kalka shimla"],
  ["52454", "Shimla Kalka Express", "station-sml", "station-klk", 315, "10:20", "himalayan queen return"],
  ["20631", "Mangaluru – Thiruvananthapuram Vande Bharat Express", "station-maq", "station-tvc", 500, "14:10", "mangaluru vande bharat"],
  ["20632", "Thiruvananthapuram – Mangaluru Vande Bharat Express", "station-tvc", "station-maq", 505, "05:05", "tvc mangaluru vande bharat"],
  ["20643", "Chennai – Coimbatore Vande Bharat Express", "station-mas", "station-cbe", 360, "14:25", "coimbatore vande bharat"],
  ["20644", "Coimbatore – Chennai Vande Bharat Express", "station-cbe", "station-mas", 360, "05:50", "chennai vande bharat coimbatore"],
  ["20665", "Chennai Egmore – Tirunelveli Vande Bharat Express", "station-ms", "station-ten", 430, "14:20", "tirunelveli vande bharat"],
  ["20666", "Tirunelveli – Chennai Egmore Vande Bharat Express", "station-ten", "station-ms", 430, "05:15", "egmore vande bharat"],
  ["16053", "Chennai – Tirupati Express", "station-mas", "station-tpty", 195, "14:00", "tirupati express"],
  ["16054", "Tirupati – Chennai Express", "station-tpty", "station-mas", 200, "06:20", "chennai tirupati"],
  ["12797", "Venkatadri Express", "station-kcg", "station-tpty", 720, "18:20", "venkatadri"],
  ["12798", "Venkatadri Express", "station-tpty", "station-kcg", 730, "17:45", "venkatadri return"],
  ["10103", "Mandovi Express", "station-csmt", "station-mao", 720, "07:10", "mandovi|konkan"],
  ["10104", "Mandovi Express", "station-mao", "station-csmt", 735, "08:05", "mandovi return"],
  ["12011", "Kalka Shatabdi Express", "station-ndls", "station-klk", 255, "07:40", "kalka shatabdi"],
  ["12012", "Kalka Shatabdi Express", "station-klk", "station-ndls", 260, "17:15", "kalka shatabdi return"],
  ["12027", "Chennai – Bengaluru Shatabdi Express", "station-mas", "station-sbc", 300, "17:30", "bangalore shatabdi"],
  ["12028", "Bengaluru – Chennai Shatabdi Express", "station-sbc", "station-mas", 305, "06:00", "chennai shatabdi bangalore"],
  ["12045", "Chandigarh Shatabdi Express", "station-ndls", "station-cdg", 215, "07:20", "chandigarh shatabdi"],
  ["12046", "Chandigarh Shatabdi Express", "station-cdg", "station-ndls", 220, "18:10", "chandigarh return"],
  ["12433", "Chennai Rajdhani Express", "station-mas", "station-nzm", 1690, "06:05", "chennai rajdhani"],
  ["12434", "Chennai Rajdhani Express", "station-nzm", "station-mas", 1705, "15:35", "rajdhani chennai"],
  ["22691", "Bengaluru Rajdhani Express", "station-sbc", "station-nzm", 2040, "20:00", "bangalore rajdhani"],
  ["22692", "Bengaluru Rajdhani Express", "station-nzm", "station-sbc", 2055, "19:50", "rajdhani bangalore"],
  ["12431", "Thiruvananthapuram Rajdhani Express", "station-tvc", "station-nzm", 2670, "14:15", "trivandrum rajdhani"],
  ["12432", "Thiruvananthapuram Rajdhani Express", "station-nzm", "station-tvc", 2690, "06:30", "rajdhani trivandrum"],
  ["12429", "Lucknow Rajdhani Express", "station-ndls", "station-lko", 390, "16:10", "lucknow rajdhani"],
  ["12430", "Lucknow Rajdhani Express", "station-lko", "station-ndls", 400, "21:40", "lucknow rajdhani return"],
  ["12615", "Grand Trunk Express", "station-mas", "station-ndls", 1990, "18:50", "grand trunk"],
  ["12616", "Grand Trunk Express", "station-ndls", "station-mas", 2010, "16:10", "grand trunk return"],
  ["12839", "Howrah – Chennai Mail", "station-hwh", "station-mas", 1680, "23:45", "howrah chennai mail"],
  ["12840", "Chennai – Howrah Mail", "station-mas", "station-hwh", 1695, "19:00", "chennai howrah mail"],
  ["12859", "Gitanjali Express", "station-csmt", "station-hwh", 1920, "06:00", "gitanjali"],
  ["12860", "Gitanjali Express", "station-hwh", "station-csmt", 1935, "13:50", "gitanjali return"],
  ["12903", "Golden Temple Mail", "station-mmct", "station-asr", 1570, "18:45", "golden temple"],
  ["12904", "Golden Temple Mail", "station-asr", "station-mmct", 1585, "04:55", "golden temple return"],
  ["12925", "Paschim Express", "station-mmct", "station-asr", 1640, "11:25", "paschim"],
  ["12926", "Paschim Express", "station-asr", "station-mmct", 1655, "07:05", "paschim return"],
  ["12601", "Mangalore Mail", "station-mas", "station-maq", 900, "19:50", "mangalore mail"],
  ["12602", "Mangalore Mail", "station-maq", "station-mas", 910, "18:15", "mangalore mail return"],
  ["12673", "Cheran Express", "station-mas", "station-cbe", 430, "22:00", "cheran"],
  ["12674", "Cheran Express", "station-cbe", "station-mas", 430, "21:45", "cheran return"],
  ["12671", "Nilgiri Express", "station-mas", "station-mtp", 500, "21:05", "nilgiri"],
  ["12672", "Nilgiri Express", "station-mtp", "station-mas", 510, "20:15", "nilgiri return"],
  ["22625", "Bengaluru – Chennai Double Decker Express", "station-sbc", "station-mas", 360, "06:20", "double decker"],
  ["22626", "Chennai – Bengaluru Double Decker Express", "station-mas", "station-sbc", 360, "07:25", "double decker return"],
  ["12721", "Dakshin Express", "station-hyb", "station-nzm", 1620, "23:00", "dakshin"],
  ["12722", "Dakshin Express", "station-nzm", "station-hyb", 1635, "22:40", "dakshin return"],
  ["12801", "Purushottam Express", "station-puri", "station-ndls", 1860, "21:45", "purushottam"],
  ["12802", "Purushottam Express", "station-ndls", "station-puri", 1875, "22:40", "purushottam return"],
  ["12313", "Sealdah Rajdhani Express", "station-sdah", "station-ndls", 1040, "16:50", "sealdah rajdhani"],
  ["12314", "Sealdah Rajdhani Express", "station-ndls", "station-sdah", 1055, "16:30", "rajdhani sealdah"],
  ["12649", "Karnataka Sampark Kranti Express", "station-ypr", "station-nzm", 2100, "13:40", "sampark kranti"],
  ["12650", "Karnataka Sampark Kranti Express", "station-nzm", "station-ypr", 2115, "07:55", "sampark kranti return"],
  ["16525", "Island Express", "station-cape", "station-sbc", 780, "12:15", "island express"],
  ["16526", "Island Express", "station-sbc", "station-cape", 795, "20:15", "island return"],
  ["16345", "Netravati Express", "station-ltt", "station-tvc", 1680, "11:40", "netravati"],
  ["16346", "Netravati Express", "station-tvc", "station-ltt", 1695, "09:45", "netravati return"],
  ["12619", "Matsyagandha Express", "station-ltt", "station-majn", 1320, "15:20", "matsyagandha"],
  ["12620", "Matsyagandha Express", "station-majn", "station-ltt", 1335, "12:30", "matsyagandha return"],
  ["11013", "Coimbatore Express", "station-ltt", "station-cbe", 1680, "22:20", "ltt coimbatore"],
  ["11014", "Coimbatore Express", "station-cbe", "station-ltt", 1690, "13:25", "coimbatore ltt"],
  ["12243", "Chennai – Coimbatore Shatabdi Express", "station-mas", "station-cbe", 360, "07:10", "coimbatore shatabdi"],
  ["12244", "Coimbatore – Chennai Shatabdi Express", "station-cbe", "station-mas", 360, "14:45", "shatabdi coimbatore"],
  ["20601", "Chennai – Madurai Vande Bharat Express", "station-ms", "station-mdu", 390, "05:50", "madurai vande bharat"],
  ["20602", "Madurai – Chennai Vande Bharat Express", "station-mdu", "station-ms", 390, "14:50", "chennai vande bharat madurai"],
  ["12635", "Vaigai SF Express", "station-ms", "station-mdu", 460, "13:20", "vaigai"],
  ["12636", "Vaigai SF Express", "station-mdu", "station-ms", 460, "06:40", "vaigai return"],
  ["12637", "Pandian SF Express", "station-ms", "station-mdu", 470, "21:40", "pandian"],
  ["12638", "Pandian SF Express", "station-mdu", "station-ms", 470, "21:20", "pandian return"],
  ["12693", "Pearl City Express", "station-ms", "station-ten", 500, "19:15", "pearl city"],
  ["12694", "Pearl City Express", "station-ten", "station-ms", 510, "19:30", "pearl city return"],
  ["12631", "Nellai Express", "station-ms", "station-ten", 510, "20:10", "nellai"],
  ["12632", "Nellai Express", "station-ten", "station-ms", 520, "19:50", "nellai return"],
  ["12623", "Chennai – Thiruvananthapuram Mail", "station-mas", "station-tvc", 780, "19:45", "trivandrum mail"],
  ["12624", "Thiruvananthapuram – Chennai Mail", "station-tvc", "station-mas", 795, "16:15", "chennai mail tvc"],
  ["12695", "Chennai – Thiruvananthapuram SF Express", "station-mas", "station-tvc", 750, "15:15", "chennai tvc sf"],
  ["12696", "Thiruvananthapuram – Chennai SF Express", "station-tvc", "station-mas", 760, "14:50", "tvc chennai sf"],
  ["22639", "Chennai – Alappuzha SF Express", "station-mas", "station-allp", 820, "18:20", "alappuzha sf"],
  ["22640", "Alappuzha – Chennai SF Express", "station-allp", "station-mas", 830, "16:40", "chennai alappuzha"],
  ["12711", "Pinakini Express", "station-mas", "station-bza", 480, "15:10", "pinakini"],
  ["12712", "Pinakini Express", "station-bza", "station-mas", 490, "06:40", "pinakini return"],
  ["12759", "Charminar Express", "station-mas", "station-hyb", 845, "18:10", "charminar duplicate guard"],
];

function uniqueRows(rows: TrainRow[]): TrainRow[] {
  const seen = new Set<string>();
  const unique: TrainRow[] = [];
  for (const row of rows) {
    if (seen.has(row[0])) continue;
    seen.add(row[0]);
    unique.push(row);
  }
  return unique;
}

export const KNOWN_SERVICES: KnownService[] = uniqueRows(TRAIN_ROWS).map(
  ([code, name, originId, destId, durationMin, departureTime, aliases]) => ({
    id: code,
    mode: "train" as const,
    code,
    name,
    originId,
    destId,
    durationMin,
    departureTime: departureTime.replace(/\?.*$/, "").trim() || "08:00",
    aliases: aliases ? aliases.split("|") : [],
  }),
);

export function searchServices(query: string, mode: TravelMode, limit = 8): KnownService[] {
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
    .sort((a, b) => b.score - a.score || a.service.code.localeCompare(b.service.code))
    .slice(0, limit)
    .map((item) => item.service);
}

export function isUnknownTrainNumber(query: string, mode: TravelMode): boolean {
  const q = query.trim();
  if (mode !== "train" || !/^\d{4,5}$/.test(q)) return false;
  return !KNOWN_SERVICES.some((service) => service.code === q);
}

export function knownTrainCount(): number {
  return KNOWN_SERVICES.length;
}
