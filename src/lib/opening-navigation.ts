// Navigation-only target selection. These URLs come from the validated server interstitial.
export function openingTarget(
  targets: {
    browserHref: string;
    androidIntentHref: string;
    universalLinkHref: string;
    nativeHref?: string;
    nativePlatform?: "android" | "ios" | null;
  },
  platform: "android" | "ios" | "other",
  automatic: boolean,
): string {
  if (targets.nativeHref) {
    return !targets.nativePlatform || targets.nativePlatform === platform
      ? targets.nativeHref
      : targets.browserHref;
  }
  // A canonical HTTPS navigation can open its associated app or website.
  // Android intent URLs from timers are commonly blocked; keep them for a real tap.
  if (automatic) return targets.browserHref;
  if (platform === "android") return targets.androidIntentHref;
  if (platform === "ios") return targets.universalLinkHref;
  return targets.browserHref;
}

export function openingPlatform(
  userAgent: string,
  platform: string,
  maxTouchPoints: number,
): "android" | "ios" | "other" {
  if (/Android/i.test(userAgent)) return "android";
  if (
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1)
  )
    return "ios";
  return "other";
}

// A one-shot visible-time countdown. The timer never executes consent or collection.
export function createOpeningClock(duration: number) {
  let elapsed = 0;
  let last = 0;
  let stopped = false;
  return {
    resetClock(now: number) {
      last = now;
    },
    stop() {
      stopped = true;
    },
    tick(now: number, hidden: boolean) {
      const delta = Math.max(0, now - last);
      last = now;
      if (stopped || hidden) return { elapsed, complete: false, stopped };
      elapsed = Math.min(duration, elapsed + delta);
      const complete = elapsed >= duration;
      if (complete) stopped = true;
      return { elapsed, complete, stopped };
    },
  };
}
