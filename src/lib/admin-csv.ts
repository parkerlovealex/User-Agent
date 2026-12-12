export function protectCsvValue(value: string | number | boolean | null): string {
  const text = value === null ? "" : String(value);
  const dangerous =
    /^[\u0000-\u0020\uFEFF]*[=+\-@＝＋－＠]/.test(text) || /^[\t\r\n]/.test(text);
  const guarded = dangerous ? `'${text}` : text;
  return `"${guarded.replaceAll('"', '""')}"`;
}
