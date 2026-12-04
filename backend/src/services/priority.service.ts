export function suggestPriority(
  category: string,
  ageDays: number,
  support: number,
) {
  return {
    priority:
      category === "accessibility"
        ? "high"
        : ageDays > 14 || support >= 10
          ? "high"
          : "normal",
    basis:
      "Rule-based advisory: accessibility, report age and community support. Staff must assess safety and final priority.",
  };
}
