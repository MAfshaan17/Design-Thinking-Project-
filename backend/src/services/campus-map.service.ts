import { z } from "zod";
import { Location } from "../models/index.js";
export const campusContext = {
  name: "JSS Science and Technology University, Mysuru",
  latitude: 12.3141056,
  longitude: 76.6130556,
  sourceUrl:
    "https://uploads.naac.jssstuniv.in/AQAR/2425/CRITERIA7/7.1/7.1.6/Environmental-Audit-Report-2024-2025.pdf",
  layoutUrl:
    "https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Green_Audit_Report_2022.pdf#page=21",
};
// Vicinity guard, not a cadastral campus boundary. Do not geocode free-text reports.
export const pointSchema = z.object({
  latitude: z.number().finite().min(12.3).max(12.33),
  longitude: z.number().finite().min(76.6).max(76.63),
  note: z.string().trim().min(3).max(300),
});
export function googleMapLinks(query: string) {
  return {
    embedUrl:
      "https://www.google.com/maps?q=" +
      encodeURIComponent(query) +
      "&z=18&output=embed",
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(query),
    directionsUrl:
      "https://www.google.com/maps/dir/?api=1&destination=" +
      encodeURIComponent(query) +
      "&travelmode=walking",
  };
}
export async function incidentMap(issue: any) {
  if (issue.incidentPoint) {
    const p = issue.incidentPoint;
    return {
      precision: "incident",
      label: issue.locationText ?? "Incident location",
      point: {
        latitude: p.latitude,
        longitude: p.longitude,
        note: p.note,
        confirmedAt: p.confirmedAt,
      },
      ...googleMapLinks(`${p.latitude},${p.longitude}`),
    };
  }
  if (issue.location) {
    const location = await Location.findById(issue.location)
      .select("+mapPoint")
      .lean();
    if (location?.mapPoint) {
      const p = location.mapPoint;
      return {
        precision: "location",
        label: location.name,
        point: {
          latitude: p.latitude,
          longitude: p.longitude,
          note: p.note,
          confirmedAt: p.confirmedAt,
        },
        ...googleMapLinks(`${p.latitude},${p.longitude}`),
      };
    }
    if (location?.mapQuery)
      return {
        precision: "search",
        label: location.name,
        ...googleMapLinks(location.mapQuery),
      };
  }
  return {
    precision: "campus",
    label: campusContext.name,
    ...googleMapLinks(`${campusContext.latitude},${campusContext.longitude}`),
  };
}
