export const fieldGroups = {
  "User-Agent": { raw_user_agent: "Complete User-Agent" },
  Browser: {
    browser_name: "Browser",
    browser_version: "Browser version",
    browser_engine: "Browser engine",
  },
  Application: {
    application_name: "Opening application",
    application_version: "Application version",
    in_app_browser: "In-app browser",
    webview: "WebView",
  },
  "Operating System": {
    operating_system: "Operating system",
    operating_system_version: "Reported OS version",
    device_platform: "Reported platform",
    mobile: "Mobile signal",
  },
  "Device Information": {
    device_type: "Device category",
    manufacturer: "Manufacturer",
    device_brand: "Device brand",
    device_family: "Device family",
    device_model: "Device model",
    touchscreen: "Touch capability",
  },
  "Hardware Information": {
    device_memory_estimate: "Approximate RAM bucket (GiB)",
    logical_cpu_cores: "Logical processors",
    architecture: "Architecture",
    bitness: "Processor bitness",
  },
  "Screen Information": {
    screen_width: "Screen width (CSS px)",
    screen_height: "Screen height (CSS px)",
    available_screen_width: "Available screen width (CSS px)",
    available_screen_height: "Available screen height (CSS px)",
    viewport_width: "Viewport width (CSS px)",
    viewport_height: "Viewport height (CSS px)",
    device_pixel_ratio: "Device pixel ratio",
    screen_orientation: "Orientation",
    color_depth: "Color depth (bits)",
    touch_points: "Maximum touch points",
  },
} as const;
type KeysOfUnion<T> = T extends unknown ? keyof T : never;
export type FieldName = KeysOfUnion<(typeof fieldGroups)[keyof typeof fieldGroups]>;
export const fieldNames = Object.values(fieldGroups).flatMap((group) =>
  Object.keys(group),
) as FieldName[];
export type Scalar = string | boolean | number | null;
export type Availability = "Available" | "Partially Available" | "Not Available";
export type Evidence = {
  value: Scalar;
  source: string;
  confidence: "High" | "Medium" | null;
  availability: Availability;
};
export function observation(value: Scalar, source: string, partial = false): Evidence {
  if (value === null || value === "")
    return {
      value: null,
      source: "Unavailable",
      confidence: null,
      availability: "Not Available",
    };
  return {
    value,
    source,
    confidence: partial ? "Medium" : "High",
    availability: partial ? "Partially Available" : "Available",
  };
}
export function resolution(width: Scalar, height: Scalar) {
  return typeof width === "number" && typeof height === "number"
    ? `${width} × ${height}`
    : null;
}
