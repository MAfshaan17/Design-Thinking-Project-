import { Department, Location } from "../models/index.js";
import {
  universityDepartments,
  universityLocations,
  directoryCheckedAt,
  departmentSource,
  campusSource,
} from "../data/campus-directory.js";
export async function importCampusDirectory() {
  let departmentsAdded = 0,
    locationsAdded = 0;
  for (const [code, name, group] of universityDepartments) {
    const sourceKey = "jssstu-dept-" + code.toLowerCase();
    const result = await Department.updateOne(
      { $or: [{ sourceKey }, { name }] },
      {
        $setOnInsert: { name, active: true },
        $set: {
          sourceKey,
          shortCode: code,
          group,
          sourceUrl: departmentSource,
          sourceCheckedAt: new Date(directoryCheckedAt),
        },
      },
      { upsert: true, runValidators: true },
    );
    departmentsAdded += result.upsertedCount;
  }
  const root = await Location.findOneAndUpdate(
    { sourceKey: "jssstu-mysuru-campus" },
    {
      $setOnInsert: {
        name: "JSS STU Mysuru Campus",
        kind: "area",
        active: true,
        sourceKey: "jssstu-mysuru-campus",
        sourceUrl: campusSource,
        sourceCheckedAt: new Date(directoryCheckedAt),
        group: "Campus",
        mapQuery: "JSS Science and Technology University Mysuru",
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );
  for (const entry of universityLocations) {
    const sourceKey = "jssstu-place-" + entry.key;
    const result = await Location.updateOne(
      { $or: [{ sourceKey }, { name: entry.name, parent: root._id }] },
      {
        $setOnInsert: {
          name: entry.name,
          kind: entry.kind,
          parent: root._id,
          active: true,
          mapQuery: entry.mapQuery,
        },
        $set: {
          sourceKey,
          sourceUrl: entry.sourceUrl,
          sourceCheckedAt: new Date(directoryCheckedAt),
          group: entry.group,
        },
      },
      { upsert: true, runValidators: true },
    );
    locationsAdded += result.upsertedCount;
  }
  return {
    departmentsAdded,
    locationsAdded,
    departments: universityDepartments.length,
    locations: universityLocations.length + 1,
    checkedAt: directoryCheckedAt,
  };
}
