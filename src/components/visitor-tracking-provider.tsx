"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import type { CollectionResponse } from "@/lib/collection-types";
import { isPublicPagePath } from "@/lib/public-paths";
import { readBrowserClientHints } from "@/lib/browser-client-hints";

type TrackingStatus = "idle" | "loading" | "success" | "error";

type TrackingContextValue = {
  hasConsent: boolean;
  acceptConsent: () => void;
  status: TrackingStatus;
  result: CollectionResponse | null;
  retry: () => void;
};

const TrackingContext = createContext<TrackingContextValue | null>(null);

type VisitorTrackingProviderProps = {
  initialConsent: boolean;
  children: ReactNode;
};

function readPageReferrer(previousPath: string | null): string {
  if (previousPath) return `${window.location.origin}${previousPath}`;
  const referrer = document.referrer;
  if (!referrer) return "";
  try {
    const parsed = new URL(referrer);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.origin === window.location.origin) {
      return isPublicPagePath(parsed.pathname)
        ? `${parsed.origin}${parsed.pathname}`
        : "";
    }
    return parsed.origin;
  } catch {
    return "";
  }
}

type CollectionCallbacks = {
  isActive: () => boolean;
  onSuccess: (data: CollectionResponse) => void;
  onError: () => void;
};

async function collectPage(
  path: string,
  eventId: string,
  referrer: string,
  callbacks: CollectionCallbacks,
): Promise<void> {
  try {
    const clientHints = await readBrowserClientHints();
    if (!callbacks.isActive()) return;
    const payload = {
      eventId,
      path,
      referrer,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      screenWidth: screen.width,
      screenHeight: screen.height,
      clientHints,
      honeypot: "",
    };
    const response = await fetch("/api/collect", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok && response.status !== 503) {
      throw new Error("Collection request failed.");
    }
    const data = (await response.json()) as CollectionResponse;
    if (!response.ok && data.recordingStatus !== "unconfirmed") {
      throw new Error("Connection details unavailable.");
    }
    if (callbacks.isActive()) callbacks.onSuccess(data);
  } catch {
    if (callbacks.isActive()) callbacks.onError();
  }
}

export function VisitorTrackingProvider({
  initialConsent,
  children,
}: VisitorTrackingProviderProps) {
  const pathname = usePathname();
  const [hasConsent, setHasConsent] = useState(initialConsent);
  const [status, setStatus] = useState<TrackingStatus>("idle");
  const [result, setResult] = useState<CollectionResponse | null>(null);
  const [resultPath, setResultPath] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const eventRef = useRef<{ path: string; id: string; referrer: string } | null>(null);
  const previousPathRef = useRef<string | null>(null);

  const acceptConsent = useCallback(() => setHasConsent(true), []);
  const retry = useCallback(() => {
    setResultPath(null);
    setRetryCount((count) => count + 1);
  }, []);

  const isExcludedPath = !isPublicPagePath(pathname);

  useEffect(() => {
    if (isExcludedPath) {
      eventRef.current = null;
      previousPathRef.current = null;
      return;
    }
    if (!hasConsent || !pathname) return;
    if (!eventRef.current || eventRef.current.path !== pathname) {
      const referrer = readPageReferrer(previousPathRef.current);
      eventRef.current = { path: pathname, id: crypto.randomUUID(), referrer };
      previousPathRef.current = pathname;
    }

    const currentEvent = eventRef.current;
    if (!currentEvent) return;
    let active = true;
    void collectPage(currentEvent.path, currentEvent.id, currentEvent.referrer, {
      isActive: () => active,
      onSuccess: (data) => {
        setResult(data);
        setResultPath(pathname);
        setStatus("success");
      },
      onError: () => {
        setResultPath(pathname);
        setStatus("error");
      },
    });
    return () => {
      active = false;
    };
  }, [hasConsent, isExcludedPath, pathname, retryCount]);

  const visibleStatus =
    isExcludedPath || !hasConsent
      ? "idle"
      : resultPath === pathname
        ? status
        : "loading";
  const value = useMemo(
    () => ({
      hasConsent,
      acceptConsent,
      status: visibleStatus,
      result,
      retry,
    }),
    [hasConsent, acceptConsent, visibleStatus, result, retry],
  );

  return <TrackingContext.Provider value={value}>{children}</TrackingContext.Provider>;
}

export function useVisitorTracking(): TrackingContextValue {
  const context = useContext(TrackingContext);
  if (!context) {
    throw new Error("useVisitorTracking must be used inside VisitorTrackingProvider.");
  }
  return context;
}
