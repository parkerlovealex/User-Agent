import "server-only";

import { publicDestinationUrl } from "./shortener-rules";
import {
  inspectUniversalDestination,
  type UniversalDestination,
} from "./universal-links";

export type ValidatedPublicDestination = UniversalDestination & {
  destination: string;
};

export function validatePublicUniversalDestination(
  value: unknown,
  templateId?: string | null,
): ValidatedPublicDestination | null {
  const inspected = inspectUniversalDestination(value, templateId);
  if (!inspected) return null;

  if (inspected.destinationType === "web") {
    const safe = publicDestinationUrl(inspected.destination);
    return safe ? { ...inspected, destination: safe } : null;
  }

  if (inspected.nestedWebUrl && !publicDestinationUrl(inspected.nestedWebUrl))
    return null;

  if (inspected.embeddedFallbackUrl) {
    const fallback = publicDestinationUrl(inspected.embeddedFallbackUrl);
    if (!fallback || !fallback.startsWith("https://")) return null;
  }

  return { ...inspected, destination: inspected.destination };
}

export function publicHttpsFallback(value: unknown): string | null {
  const safe = publicDestinationUrl(value);
  return safe?.startsWith("https://") ? safe : null;
}
