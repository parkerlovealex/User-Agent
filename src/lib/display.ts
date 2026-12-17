const utc = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});
export function dateTime(value: Date | string) {
  return utc.format(new Date(value)) + " UTC";
}
export function display(value: unknown): string {
  if (value == null || value === "" || (Array.isArray(value) && !value.length))
    return "Not Available";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}
