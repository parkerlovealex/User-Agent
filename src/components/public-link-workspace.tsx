"use client";

import { useState } from "react";
import { LinkGenerator, type GeneratedLinkDraft } from "./link-generator";
import { PublicShortenerForm } from "./public-shortener-form";

export function PublicLinkWorkspace() {
  const [draft, setDraft] = useState<GeneratedLinkDraft | null>(null);
  const [draftRevision, setDraftRevision] = useState(0);

  function useGeneratedDraft(nextDraft: GeneratedLinkDraft) {
    setDraft(nextDraft);
    setDraftRevision((revision) => revision + 1);
    document
      .getElementById("shortener-panel")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <section
        id="shortener-panel"
        className="panel shortener-panel"
        aria-labelledby="shortener-heading"
      >
        <div className="shortener-heading">
          <h2 id="shortener-heading">URL Shortener</h2>
        </div>
        <div className="form-stack shortener-form-wrap">
          <PublicShortenerForm key={draftRevision} draft={draft} />
        </div>
      </section>
      <LinkGenerator onUse={useGeneratedDraft} />
    </>
  );
}
