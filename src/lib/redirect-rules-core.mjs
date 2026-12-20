export function matchRedirectRule(rules, context) {
  const rule = [...rules]
    .sort((a, b) => a.position - b.position)
    .find(
      (r) =>
        (!r.deviceType || r.deviceType === context.deviceType) &&
        (!r.os || r.os === context.os) &&
        (!r.country || r.country === context.country.toUpperCase()) &&
        (!r.language || r.language.toLowerCase() === context.language.toLowerCase()),
    );
  return {
    rule: rule ?? null,
    destinationUrl: rule?.destinationUrl ?? null,
    reason: rule
      ? `Matched rule ${rule.position + 1}: ${[
          rule.deviceType && `device ${rule.deviceType}`,
          rule.os && `OS ${rule.os}`,
          rule.country && `country ${rule.country}`,
          rule.language && `language ${rule.language}`,
        ]
          .filter(Boolean)
          .join(", ")}`
      : "No rule matched; default destination applies.",
  };
}
