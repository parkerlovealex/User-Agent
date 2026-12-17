export type AppContentTypeOption = {
  id: string;
  label: string;
  templateId: string | null;
};
export type AppLinkDetection = {
  recognized: boolean;
  appId: string | null;
  appName: string;
  contentTypeId: string;
  contentType: string;
  contentId: string | null;
  templateId: string | null;
  canonicalUrl: string;
  supportedContentTypes: AppContentTypeOption[];
};
export function canonicalizeHttpsUrl(value: unknown): string | null;
export function detectAppLink(value: unknown): AppLinkDetection | null;
export function getAppContentTypes(appId: string | null): AppContentTypeOption[];
export function getAppIdForTemplate(templateId: string): string | null;
export function normalizeDetectedTemplateId(templateId: string): string;
export function isTemplateCompatibleWithApp(templateId: string, appId: string): boolean;
export function buildAndroidIntentUrl(
  canonicalUrl: string,
  appId: string | null,
): string | null;
export function buildIosRoute(
  canonicalUrl: string,
  appId: string | null,
): { universalLink: string; customSchemeFallback: string | null } | null;
export function ownerSafeDestination(value: unknown, fallback?: unknown): string;
export function getAppDisplayName(appId: string | null): string;
export function getContentTypeLabel(
  appId: string | null,
  contentTypeId: string,
): string;
export function getAppRegistrySummary(): Array<{
  id: string;
  name: string;
  contentTypes: Array<{ id: string; label: string }>;
}>;
