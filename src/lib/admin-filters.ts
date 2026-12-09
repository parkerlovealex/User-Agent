export type AdminFilters = {
  q: string;
  country: string;
  app: string;
  traffic: string;
  from: string;
  to: string;
  page: number;
};

export type SearchParameterRecord = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function defaultRange() {
  const today = new Date();
  const end = today.toISOString().slice(0, 10);
  const startDate = new Date(today.getTime() - 6 * 86400000);
  return { from: startDate.toISOString().slice(0, 10), to: end };
}

export function parseAdminFilters(params: SearchParameterRecord): AdminFilters {
  const defaults = defaultRange();
  const requestedFrom = firstValue(params.from);
  const requestedTo = firstValue(params.to);
  const from = validDate(requestedFrom) ? requestedFrom : defaults.from;
  const to = validDate(requestedTo) ? requestedTo : defaults.to;
  const rangeIsOrdered = from <= to;
  const trafficValue = firstValue(params.traffic);
  const traffic = ["human", "bot", "link_preview", "unknown"].includes(trafficValue)
    ? trafficValue
    : "";

  return {
    q: firstValue(params.q).trim().slice(0, 100),
    country: firstValue(params.country).trim().toUpperCase().slice(0, 2),
    app: firstValue(params.app).trim().slice(0, 60),
    traffic,
    from: rangeIsOrdered ? from : defaults.from,
    to: rangeIsOrdered ? to : defaults.to,
    page: Math.max(
      1,
      Math.min(10000, Number.parseInt(firstValue(params.page), 10) || 1),
    ),
  };
}

export function buildFilterQuery(filters: AdminFilters, page?: number): string {
  const params = new URLSearchParams();
  params.set("from", filters.from);
  params.set("to", filters.to);
  if (filters.q) params.set("q", filters.q);
  if (filters.country) params.set("country", filters.country);
  if (filters.app) params.set("app", filters.app);
  if (filters.traffic) params.set("traffic", filters.traffic);
  if (page && page > 1) params.set("page", String(page));
  return params.toString();
}
