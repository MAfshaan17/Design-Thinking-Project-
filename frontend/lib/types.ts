export type Location = {
  _id: string;
  name: string;
  kind: string;
  parent?: string;
  active?: boolean;
};
export type Issue = {
  id: string;
  publicId: string;
  title: string;
  description: string;
  category: string;
  location?: string;
  locationText?: string;
  status: string;
  priority: string;
  supportCount: number;
  updatedAt: string;
  createdAt: string;
  hasPhoto?: boolean;
  mediaId?: string;
  version: number;
  department?: any;
  assignedStaff?: string;
  moderation?: string;
  publicVisible?: boolean;
  publicTitle?: string;
  publicDescription?: string;
  publicLocation?: string;
  closureType?: string;
  resolution?: { description: string; completedAt: string; mediaId?: string };
};
export const categoryIds = [
  "electrical",
  "water",
  "internet",
  "classroom",
  "cleanliness",
  "washrooms",
  "infrastructure",
  "library",
  "accessibility",
  "other",
];
export const statusIds = [
  "Submitted",
  "Under Review",
  "Verified",
  "Assigned",
  "In Progress",
  "Resolution Submitted",
  "Confirmed",
  "Closed",
  "Duplicate",
  "Rejected",
  "Reopened",
];
export function locationName(item: Location, items: Location[]): string {
  const parent = items.find((value) => value._id === item.parent);
  return parent ? locationName(parent, items) + " / " + item.name : item.name;
}
