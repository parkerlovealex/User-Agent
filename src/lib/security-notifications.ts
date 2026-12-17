import "server-only";

const allowedEvents = new Set([
  "Administrator login succeeded",
  "Administrator login failed",
  "Repeated administrator authentication failures",
  "Suspicious destination detected",
  "Blocked destination quarantined",
  "New abuse report received",
  "Data retention cleanup failed",
  "Critical application security event",
]);

export async function notifySecurity(
  event: string,
  severity: "info" | "warning" | "critical" = "info",
) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId || !allowedEvents.has(event)) return false;
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: `[CPA Smartlink 2.4.0] ${severity.toUpperCase()}: ${event}`,
        disable_web_page_preview: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
