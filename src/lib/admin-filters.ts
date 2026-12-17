import { isUuid } from "./validation";
export const filtersList = {
  browser: "Browser",
  version: "Browser version",
  app: "Application",
  os: "Operating system",
  category: "Device category",
  manufacturer: "Manufacturer",
  model: "Device model",
  ram: "RAM bucket (GiB)",
  screen: "Screen resolution",
};
const columns = {
  browser: "browser_name",
  version: "browser_version",
  app: "application_name",
  os: "operating_system",
  category: "device_type",
  manufacturer: "manufacturer",
  model: "device_model",
} as const;
export type FilterInput = URLSearchParams;
export function pageParams(params: Record<string, string | string[] | undefined>) {
  const out = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (typeof val === "string" && val) out.set(key, val);
  }
  return out;
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value);
}
export function recordFilter(params: FilterInput) {
  const conditions = ["c.expires_at>now()"],
    args: (string | number)[] = [];
  const add = (value: string | number) => {
    args.push(value);
    return `$${args.length}`;
  };
  const read = (key: string) => {
    const value = (params.get(key) ?? "").trim();
    if (/[\p{Cc}\p{Cs}]/u.test(value)) throw new Error("Invalid filter text.");
    if (value.length > 200)
      throw new Error("Filter values may contain up to 200 characters.");
    return value;
  };
  for (const [name, column, allowed] of [
    ["decision", "consent_status", ["accepted", "declined", "server_only"]],
    ["risk", "risk_level", ["Low", "Medium", "High", "Critical"]],
  ] as const) {
    const v = read(name);
    if (!v) continue;
    if (!(allowed as readonly string[]).includes(v))
      throw new Error("Invalid " + name + " filter.");
    conditions.push(`c.${column}=${add(v)}`);
  }
  const smartlink = read("smartlink");
  if (smartlink) {
    if (!isUuid(smartlink)) throw new Error("Invalid Smartlink ID.");
    conditions.push(`c.smartlink_id=${add(smartlink)}::uuid`);
  }
  for (const key of Object.keys(columns) as (keyof typeof columns)[]) {
    const value = read(key);
    if (value) conditions.push(`lower(c.${columns[key]})=lower(${add(value)})`);
  }
  const ram = read("ram");
  if (ram) {
    if (!/^(?:\d+|\d*\.\d+)$/.test(ram) || Number(ram) <= 0 || Number(ram) > 1024)
      throw new Error("Enter a valid RAM bucket.");
    conditions.push(`c.device_memory_estimate=${add(Number(ram))}::real`);
  }
  const screen = read("screen");
  if (screen) {
    const dims = /^(\d{1,6})\s*[x×]\s*(\d{1,6})$/i.exec(screen);
    if (!dims) throw new Error("Use width × height for screen resolution.");
    conditions.push(
      `c.screen_width=${add(Number(dims[1]))} AND c.screen_height=${add(Number(dims[2]))}`,
    );
  }
  const from = read("from"),
    to = read("to");
  if ((from && !validDate(from)) || (to && !validDate(to)) || (from && to && from > to))
    throw new Error("Enter a valid UTC date range.");
  if (from) conditions.push(`c.clicked_at>=${add(from + "T00:00:00Z")}::timestamptz`);
  if (to)
    conditions.push(
      `c.clicked_at<${add(to + "T00:00:00Z")}::timestamptz+interval '24 hours'`,
    );
  const q = read("q");
  if (q) {
    const p = add(q);
    conditions.push(
      `strpos(lower(concat_ws(' ',s.name,c.id,c.click_reference,c.fingerprint_hash,c.browser_name,c.browser_version,c.application_name,c.operating_system,c.device_type,c.manufacturer,c.device_model)),lower(${p}))>0`,
    );
  }
  return { where: conditions.join(" AND "), args };
}
