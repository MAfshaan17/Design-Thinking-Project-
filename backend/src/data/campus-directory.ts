export const directoryCheckedAt = "2026-12-04T00:00:00.000Z";
export const departmentSource = "https://www.jssstuniv.in/Aboutprogrammes";
export const campusSource = "https://www.jssstuniv.in/";
export const layoutSource =
  "https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Green_Audit_Report_2022.pdf#page=21";
export const universityDepartments = [
  ["CSE", "Computer Science and Engineering", "Engineering"],
  ["ISE", "Information Science and Engineering", "Engineering"],
  ["ECE", "Electronics and Communication Engineering", "Engineering"],
  ["EEE", "Electrical and Electronics Engineering", "Engineering"],
  ["EIE", "Electronics and Instrumentation Engineering", "Engineering"],
  ["ME", "Mechanical Engineering", "Engineering"],
  ["IPE", "Industrial and Production Engineering", "Engineering"],
  ["CE", "Civil Engineering", "Engineering"],
  ["CTM", "Construction Technology and Management", "Engineering"],
  ["ENV", "Environmental Engineering", "Engineering"],
  ["PST", "Polymer Science and Technology", "Engineering"],
  ["BT", "Biotechnology", "Engineering"],
  ["CA", "Computer Applications", "Science & applications"],
  ["CH", "Chemistry", "Science & applications"],
  ["MA", "Mathematics", "Science & applications"],
  ["PH", "Physics", "Science & applications"],
  ["MBA", "Management Studies", "Management"],
] as const;
// Names are source-verified. No invented building coordinates, rooms, or maintenance staff.
export const universityLocations = [
  {
    key: "gjb",
    name: "Golden Jubilee Bhavan (GJB Block)",
    kind: "building",
    group: "Academic buildings",
    sourceUrl: campusSource,
    mapQuery:
      "Golden Jubilee Bhavan JSS Science and Technology University Mysuru",
  },
  {
    key: "sjce-block",
    name: "SJCE Block",
    kind: "building",
    group: "Academic buildings",
    sourceUrl: campusSource,
    mapQuery: "Sri Jayachamarajendra College of Engineering Mysuru",
  },
  {
    key: "library",
    name: "Central Library",
    kind: "building",
    group: "Learning & services",
    sourceUrl: campusSource,
    mapQuery: "Central Library SJCE Mysuru",
  },
  {
    key: "boys-hostel",
    name: "Boys Hostel",
    kind: "building",
    group: "Residential",
    sourceUrl: campusSource,
    mapQuery: "SJCE Boys Hostel Mysuru",
  },
  {
    key: "girls-hostel",
    name: "Girls Hostel",
    kind: "building",
    group: "Residential",
    sourceUrl: campusSource,
    mapQuery: "SJCE Girls Hostel Mysuru",
  },
  {
    key: "cricket",
    name: "Cricket Ground",
    kind: "landmark",
    group: "Sports & outdoors",
    sourceUrl: layoutSource,
    mapQuery: "SJCE Cricket Ground Mysuru",
  },
  {
    key: "football",
    name: "Football Court",
    kind: "landmark",
    group: "Sports & outdoors",
    sourceUrl: layoutSource,
    mapQuery: "SJCE Football Ground Mysuru",
  },
  {
    key: "volleyball",
    name: "Volleyball Court",
    kind: "landmark",
    group: "Sports & outdoors",
    sourceUrl:
      "https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Energy-Audit-Report-2022-2023.pdf#page=15",
    mapQuery: "SJCE Volleyball Court Mysuru",
  },
  {
    key: "step",
    name: "SJCE-STEP",
    kind: "building",
    group: "Innovation & services",
    sourceUrl: campusSource,
    mapQuery: "SJCE Science and Technology Entrepreneurs Park Mysuru",
  },
  {
    key: "bank-atm",
    name: "Bank & ATM",
    kind: "building",
    group: "Learning & services",
    sourceUrl: campusSource,
    mapQuery: "Bank ATM SJCE campus Mysuru",
  },
];
