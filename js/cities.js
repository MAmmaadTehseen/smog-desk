// The cities on the desk. "also" lists other names people type for the same place. The
// model works in squares about 45 km wide, so Rawalpindi shares Islamabad's square.
export const CITIES = [
  { id: "lahore", name: "Lahore", latitude: 31.5497, longitude: 74.3436, also: ["lhr"] },
  { id: "karachi", name: "Karachi", latitude: 24.8607, longitude: 67.0011, also: ["khi"] },
  { id: "islamabad", name: "Islamabad and Rawalpindi", latitude: 33.6844, longitude: 73.0479, also: ["rawalpindi", "pindi", "isb"] },
  { id: "faisalabad", name: "Faisalabad", latitude: 31.4504, longitude: 73.135, also: ["lyallpur"] },
  { id: "gujranwala", name: "Gujranwala", latitude: 32.1877, longitude: 74.1945, also: [] },
  { id: "multan", name: "Multan", latitude: 30.1575, longitude: 71.5249, also: [] },
  { id: "peshawar", name: "Peshawar", latitude: 34.0151, longitude: 71.5249, also: [] },
  { id: "sialkot", name: "Sialkot", latitude: 32.4945, longitude: 74.5229, also: [] },
  { id: "hyderabad", name: "Hyderabad", latitude: 25.396, longitude: 68.3578, also: [] },
  { id: "quetta", name: "Quetta", latitude: 30.1798, longitude: 66.975, also: [] },
];

export const CITY_IDS = CITIES.map((city) => city.id);

export function cityById(id) {
  return CITIES.find((city) => city.id === id) || null;
}
