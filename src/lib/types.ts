export type TravelMode = "train" | "bus" | "flight";
export type Priority = "shade" | "views";
export type PlaceKind = "city" | "station" | "airport";
export type WindowSide = "left" | "right";
export type SunSide = WindowSide | "ahead" | "behind" | "none";

export interface Place {
  id: string;
  name: string;
  label: string;
  city: string;
  region: string;
  country: string;
  kind: PlaceKind;
  code?: string;
  lat: number;
  lon: number;
  tz: string;
  corridorKey: string;
  aliases: string[];
  modes: TravelMode[];
}

export interface Waypoint {
  lat: number;
  lon: number;
  label?: string;
}
