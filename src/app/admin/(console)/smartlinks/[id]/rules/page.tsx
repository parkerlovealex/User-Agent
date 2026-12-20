import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/require-admin";
import { getDatabase } from "@/lib/database";
import { isUuid } from "@/lib/validation";
import { RedirectRuleEditor } from "@/components/redirect-rule-editor";
import type { RedirectRule } from "@/lib/redirect-rules";

type LinkDestinationRow = { id: string; name: string; destination_url: string };

export const metadata = { title: "Redirect rules" };

export default async function RedirectRules({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const linkRows = await getDatabase()`SELECT id::text AS id, name, destination_url
                                  FROM smartlinks WHERE id = ${id}::uuid`;
  if (!linkRows.length) notFound();

  const ruleRows = await getDatabase()`SELECT id::text AS id, position,
                                             device_type AS "deviceType", os, country, language,
                                             destination_url AS "destinationUrl"
                                      FROM smartlink_redirect_rules
                                      WHERE link_id = ${id}::uuid
                                      ORDER BY position`;
  const rules: RedirectRule[] = ruleRows.map((rule) => ({
    id: String(rule.id),
    position: Number(rule.position),
    deviceType: rule.deviceType == null ? null : String(rule.deviceType),
    os: rule.os == null ? null : String(rule.os),
    country: rule.country == null ? null : String(rule.country),
    language: rule.language == null ? null : String(rule.language),
    destinationUrl: String(rule.destinationUrl),
  }));
  const link: LinkDestinationRow = {
    id: String(linkRows[0].id),
    name: String(linkRows[0].name),
    destination_url: String(linkRows[0].destination_url),
  };

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Redirect rules</h1>
          <p className="muted">
            First matching rule wins. Visitors always see the final destination domain.
          </p>
        </div>
      </header>
      <RedirectRuleEditor
        linkId={id}
        defaultDestination={link.destination_url}
        initial={rules}
      />
    </>
  );
}
