import type { QrLevel } from "./qr";

export type QrTemplate =
  | "classic"
  | "minimal"
  | "business"
  | "modern"
  | "rounded"
  | "brand"
  | "high-contrast"
  | "print-optimized";
export type QrPattern = "square" | "rounded" | "dots";

export type QrDesign = {
  template: QrTemplate;
  foreground: string;
  background: string;
  cornerColor: string;
  dot: QrPattern;
  cornerPattern: QrPattern;
  quietZone: number;
  level: QrLevel;
  logoScale: number;
  expiresAt: string | null;
};

export const DEFAULT_QR_DESIGN: QrDesign = {
  template: "classic",
  foreground: "#111827",
  background: "#ffffff",
  cornerColor: "#111827",
  dot: "square",
  cornerPattern: "square",
  quietZone: 4,
  level: "M",
  logoScale: 0,
  expiresAt: null,
};

const templates: Record<QrTemplate, QrDesign> = {
  classic: { ...DEFAULT_QR_DESIGN },
  minimal: {
    ...DEFAULT_QR_DESIGN,
    template: "minimal",
    foreground: "#202124",
    cornerColor: "#202124",
    level: "Q",
  },
  business: {
    ...DEFAULT_QR_DESIGN,
    template: "business",
    foreground: "#102a43",
    cornerColor: "#102a43",
    level: "H",
  },
  modern: {
    ...DEFAULT_QR_DESIGN,
    template: "modern",
    foreground: "#312e81",
    cornerColor: "#312e81",
    background: "#f8fafc",
    dot: "rounded",
    level: "Q",
  },
  rounded: {
    ...DEFAULT_QR_DESIGN,
    template: "rounded",
    foreground: "#1f2937",
    cornerColor: "#1f2937",
    dot: "rounded",
    cornerPattern: "rounded",
    level: "Q",
  },
  brand: {
    ...DEFAULT_QR_DESIGN,
    template: "brand",
    foreground: "#0f172a",
    cornerColor: "#0f172a",
    background: "#ffffff",
    level: "H",
  },
  "high-contrast": {
    ...DEFAULT_QR_DESIGN,
    template: "high-contrast",
    foreground: "#000000",
    cornerColor: "#000000",
    background: "#ffffff",
    level: "H",
  },
  "print-optimized": {
    ...DEFAULT_QR_DESIGN,
    template: "print-optimized",
    foreground: "#000000",
    cornerColor: "#000000",
    background: "#ffffff",
    quietZone: 6,
    level: "H",
  },
};

export function qrTemplate(template: QrTemplate): QrDesign {
  return { ...templates[template] };
}

export function parseQrDesign(value: unknown): QrDesign | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const allowed = [
    "template",
    "foreground",
    "background",
    "cornerColor",
    "dot",
    "cornerPattern",
    "quietZone",
    "level",
    "logoScale",
    "expiresAt",
  ];
  if (Object.keys(input).some((key) => !allowed.includes(key))) return null;

  const template = input.template ?? DEFAULT_QR_DESIGN.template;
  const foreground = input.foreground ?? DEFAULT_QR_DESIGN.foreground;
  const background = input.background ?? DEFAULT_QR_DESIGN.background;
  const cornerColor = input.cornerColor ?? DEFAULT_QR_DESIGN.cornerColor;
  const dot = input.dot ?? DEFAULT_QR_DESIGN.dot;
  const cornerPattern = input.cornerPattern ?? DEFAULT_QR_DESIGN.cornerPattern;
  const quietZone = input.quietZone ?? DEFAULT_QR_DESIGN.quietZone;
  const level = input.level ?? DEFAULT_QR_DESIGN.level;
  const logoScale = input.logoScale ?? DEFAULT_QR_DESIGN.logoScale;
  const expiresAt = input.expiresAt ?? DEFAULT_QR_DESIGN.expiresAt;

  if (
    typeof template !== "string" ||
    !Object.hasOwn(templates, template) ||
    typeof foreground !== "string" ||
    !/^#[0-9a-fA-F]{6}$/.test(foreground) ||
    typeof background !== "string" ||
    !/^#[0-9a-fA-F]{6}$/.test(background) ||
    typeof cornerColor !== "string" ||
    !/^#[0-9a-fA-F]{6}$/.test(cornerColor) ||
    !["square", "rounded", "dots"].includes(String(dot)) ||
    !["square", "rounded", "dots"].includes(String(cornerPattern)) ||
    typeof quietZone !== "number" ||
    !Number.isInteger(quietZone) ||
    quietZone < 2 ||
    quietZone > 8 ||
    !["L", "M", "Q", "H"].includes(String(level)) ||
    typeof logoScale !== "number" ||
    !Number.isFinite(logoScale) ||
    logoScale < 0 ||
    logoScale > 0.12 ||
    (expiresAt !== null &&
      (typeof expiresAt !== "string" || !Number.isFinite(Date.parse(expiresAt))))
  ) {
    return null;
  }

  return {
    template: template as QrTemplate,
    foreground: foreground.toLowerCase(),
    background: background.toLowerCase(),
    cornerColor: cornerColor.toLowerCase(),
    dot: dot as QrPattern,
    cornerPattern: cornerPattern as QrPattern,
    quietZone,
    level: level as QrLevel,
    logoScale,
    expiresAt: expiresAt === null ? null : new Date(expiresAt as string).toISOString(),
  };
}
