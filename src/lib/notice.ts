export function collectionNotice(retention: number, extra: string) {
  const disclosure = `If you accept, the link operator can compare this visit with other visits to its Smartlinks. We save your IP address when available, browser and device details, display, language, time zone, graphics renderer and automation signals. We combine device characteristics into a pseudonymous fingerprint to recognize returning devices and score visit consistency. The administrator can view, export and delete these records. Records expire within ${retention} ${retention === 1 ? "day" : "days"}. If you decline, we save only the link, time and decision and send you to its fallback page.`;
  return extra ? disclosure + "\n\n" + extra : disclosure;
}
