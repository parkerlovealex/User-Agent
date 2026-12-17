export type QrUtilityKind = "wifi" | "vcard" | "email" | "sms" | "telephone";

function wifiEscape(value: string) {
  return value.replace(/([\\;,:])/g, "\\$1");
}

export function buildWifiPayload(input: {
  ssid: string;
  password?: string;
  security?: "WPA" | "WEP" | "nopass";
  hidden?: boolean;
}) {
  const ssid = input.ssid.trim();
  const security = input.security ?? "WPA";
  const password = input.password ?? "";

  if (!(["WPA", "WEP", "nopass"] as const).includes(security)) {
    throw new Error("Choose WPA, WEP or an open network.");
  }
  if (!ssid || ssid.length > 32) {
    throw new Error("Wi-Fi network name must contain 1–32 characters.");
  }
  if (security === "WPA" && (password.length < 8 || password.length > 63)) {
    throw new Error(
      "WPA Wi-Fi password must contain 8–63 characters, or choose an open network.",
    );
  }
  if (
    security === "WEP" &&
    !(
      password.length === 5 ||
      password.length === 13 ||
      /^[0-9a-fA-F]{10}$/.test(password) ||
      /^[0-9a-fA-F]{26}$/.test(password)
    )
  ) {
    throw new Error(
      "WEP passwords must be 5 or 13 characters, or 10 or 26 hexadecimal characters.",
    );
  }
  if (security === "nopass" && password) {
    throw new Error("Open Wi-Fi networks must not include a password.");
  }

  return `WIFI:T:${security};S:${wifiEscape(ssid)};P:${wifiEscape(password)};H:${input.hidden ? "true" : "false"};;`;
}

function vcardEscape(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/([,;])/g, "\\$1");
}

export function buildVCardPayload(input: {
  fullName: string;
  phone?: string;
  email?: string;
  organization?: string;
}) {
  const fullName = input.fullName.trim();
  if (!fullName || fullName.length > 100) {
    throw new Error("Enter a contact name (maximum 100 characters).");
  }

  const fields = ["BEGIN:VCARD", "VERSION:3.0", `FN:${vcardEscape(fullName)}`];
  if (input.phone?.trim()) {
    fields.push(`TEL;TYPE=CELL:${vcardEscape(input.phone.trim())}`);
  }
  if (input.email?.trim()) {
    const email = input.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    fields.push(`EMAIL:${vcardEscape(email)}`);
  }
  if (input.organization?.trim()) {
    fields.push(`ORG:${vcardEscape(input.organization.trim())}`);
  }
  fields.push("END:VCARD");
  return fields.join("\r\n");
}

export function buildEmailPayload(input: {
  email: string;
  subject?: string;
  body?: string;
}) {
  const email = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Enter a valid email address.");
  }

  const query = new URLSearchParams();
  if (input.subject) query.set("subject", input.subject);
  if (input.body) query.set("body", input.body);
  return `mailto:${email}${query.size ? `?${query.toString()}` : ""}`;
}

export function buildSmsPayload(input: { phone: string; message?: string }) {
  const phone = input.phone.trim();
  if (!/^\+?[0-9 ()-]{5,24}$/.test(phone)) {
    throw new Error("Enter a valid phone number.");
  }
  return `SMSTO:${phone.replace(/[ ()-]/g, "")}:${input.message ?? ""}`;
}

export function buildTelephonePayload(phone: string) {
  const value = phone.trim();
  if (!/^\+?[0-9 ()-]{5,24}$/.test(value)) {
    throw new Error("Enter a valid phone number.");
  }
  return `tel:${value.replace(/[ ()-]/g, "")}`;
}

export function buildQrUtilityPayload(
  kind: QrUtilityKind,
  input: Record<string, string | boolean>,
): string {
  switch (kind) {
    case "wifi":
      return buildWifiPayload({
        ssid: String(input.ssid ?? ""),
        password: String(input.password ?? ""),
        security: (input.security as "WPA" | "WEP" | "nopass") ?? "WPA",
        hidden: Boolean(input.hidden),
      });
    case "vcard":
      return buildVCardPayload({
        fullName: String(input.fullName ?? ""),
        phone: String(input.phone ?? ""),
        email: String(input.email ?? ""),
        organization: String(input.organization ?? ""),
      });
    case "email":
      return buildEmailPayload({
        email: String(input.email ?? ""),
        subject: String(input.subject ?? ""),
        body: String(input.body ?? ""),
      });
    case "sms":
      return buildSmsPayload({
        phone: String(input.phone ?? ""),
        message: String(input.message ?? ""),
      });
    case "telephone":
      return buildTelephonePayload(String(input.phone ?? ""));
    default:
      throw new Error("Choose a supported QR utility type.");
  }
}
