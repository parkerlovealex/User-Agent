"use client";

import { useState, type ReactNode } from "react";
import { getDisagreeRedirectUrl } from "@/lib/site-url";
import { CheckerDashboard } from "./checker-dashboard";
import { ConsentGate } from "./consent-gate";
import { useVisitorTracking } from "./visitor-tracking-provider";

export function ConsentExperience({ children }: { children?: ReactNode }) {
  const { hasConsent, acceptConsent } = useVisitorTracking();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAgree() {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/consent", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "agree", version: "accepted.v1" }),
      });
      if (!response.ok) throw new Error("Consent could not be saved.");
      acceptConsent();
    } catch {
      setError("We could not save your choice. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleDisagree() {
    window.location.replace(getDisagreeRedirectUrl());
  }

  return hasConsent ? (
    (children ?? <CheckerDashboard />)
  ) : (
    <ConsentGate
      onAgree={handleAgree}
      onDisagree={handleDisagree}
      isSubmitting={isSubmitting}
      error={error}
    />
  );
}
