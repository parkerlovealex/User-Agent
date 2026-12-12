export async function readBoundedText(response: Request | Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Empty body.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const chunks: string[] = [];
  let size = 0;
  try {
    const length = response.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit))
      throw new Error("Body too large.");
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error("Body too large.");
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function readBoundedJson(
  response: Request | Response,
  limit: number,
): Promise<unknown> {
  return JSON.parse(await readBoundedText(response, limit)) as unknown;
}
