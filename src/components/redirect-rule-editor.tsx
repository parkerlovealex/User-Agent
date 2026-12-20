"use client";
import { useMemo, useState } from "react";
type Rule = {
  id?: string;
  position: number;
  deviceType: string | null;
  os: string | null;
  country: string | null;
  language: string | null;
  destinationUrl: string;
};
const empty = (): Rule => ({
  position: 0,
  deviceType: null,
  os: null,
  country: null,
  language: null,
  destinationUrl: "",
});
export function RedirectRuleEditor({
  linkId,
  defaultDestination,
  initial,
}: {
  linkId: string;
  defaultDestination: string;
  initial: Rule[];
}) {
  const [rules, setRules] = useState<Rule[]>(initial),
    [deviceType, setDevice] = useState("mobile"),
    [os, setOs] = useState("android"),
    [country, setCountry] = useState("US"),
    [language, setLanguage] = useState("en"),
    [status, setStatus] = useState("");
  const match = useMemo(
    () =>
      rules.find(
        (r) =>
          (!r.deviceType || r.deviceType === deviceType) &&
          (!r.os || r.os === os) &&
          (!r.country || r.country === country) &&
          (!r.language || r.language.toLowerCase() === language.toLowerCase()),
      ),
    [rules, deviceType, os, country, language],
  );
  function update(
    index: number,
    key: "deviceType" | "os" | "country" | "language" | "destinationUrl",
    value: string,
  ) {
    setRules((old) =>
      old.map((r, i) => (i === index ? { ...r, [key]: value || null } : r)),
    );
  }
  function move(index: number, delta: number) {
    setRules((old) => {
      const next = [...old],
        target = index + delta;
      if (target < 0 || target >= next.length) return old;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  async function save() {
    const response = await fetch(`/api/admin/smartlinks/${linkId}/redirect-rules`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rules }),
    });
    setStatus(
      response.ok
        ? "Rules saved."
        : "Could not save rules. Check each destination and condition.",
    );
  }
  return (
    <section className="panel stack">
      <div className="actions">
        <h2>Ordered rules</h2>
        <button
          className="button secondary"
          onClick={() => setRules([...rules, empty()])}
        >
          Add rule
        </button>
      </div>
      {rules.map((r, i) => (
        <fieldset className="form-grid" key={r.id ?? i}>
          <legend>Rule {i + 1}</legend>
          <label>
            Device
            <select
              value={r.deviceType ?? ""}
              onChange={(e) => update(i, "deviceType", e.target.value)}
            >
              <option value="">Any</option>
              <option>mobile</option>
              <option>tablet</option>
              <option>desktop</option>
            </select>
          </label>
          <label>
            OS
            <select
              value={r.os ?? ""}
              onChange={(e) => update(i, "os", e.target.value)}
            >
              <option value="">Any</option>
              {["android", "ios", "windows", "macos", "linux"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Country
            <input
              value={r.country ?? ""}
              maxLength={2}
              placeholder="Any / US"
              onChange={(e) => update(i, "country", e.target.value.toUpperCase())}
            />
          </label>
          <label>
            Language
            <input
              value={r.language ?? ""}
              placeholder="Any / en"
              onChange={(e) => update(i, "language", e.target.value)}
            />
          </label>
          <label className="full">
            Destination URL
            <input
              type="url"
              required
              value={r.destinationUrl}
              onChange={(e) => update(i, "destinationUrl", e.target.value)}
            />
          </label>
          <div className="actions">
            <button
              type="button"
              className="button secondary"
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              Move up
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={i === rules.length - 1}
              onClick={() => move(i, 1)}
            >
              Move down
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={() => setRules((old) => old.filter((_, n) => n !== i))}
            >
              Remove
            </button>
          </div>
        </fieldset>
      ))}
      <button className="button" onClick={save}>
        Save rules
      </button>
      {status ? <p role="status">{status}</p> : null}
      <div className="divider" />
      <h2>Rule simulator</h2>
      <p className="muted">
        Choose a sample visitor profile. The first matching rule wins.
      </p>
      <div className="form-grid">
        <label>
          Device
          <select value={deviceType} onChange={(e) => setDevice(e.target.value)}>
            <option>mobile</option>
            <option>tablet</option>
            <option>desktop</option>
          </select>
        </label>
        <label>
          OS
          <select value={os} onChange={(e) => setOs(e.target.value)}>
            {["android", "ios", "windows", "macos", "linux"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Country
          <input
            value={country}
            onChange={(e) => setCountry(e.target.value.toUpperCase())}
          />
        </label>
        <label>
          Language
          <input value={language} onChange={(e) => setLanguage(e.target.value)} />
        </label>
      </div>
      <div className="notice">
        <strong>
          {match ? `Matched rule ${rules.indexOf(match) + 1}` : "Default destination"}
        </strong>
        <p>{match?.destinationUrl ?? defaultDestination}</p>
        <small>
          {match
            ? "All specified conditions match this sample."
            : "No enabled rule matches; the link's default destination applies."}
        </small>
      </div>
    </section>
  );
}
