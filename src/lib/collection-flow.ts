export const noticeCountdownMs = 3_000;
export const localCollectionWaitMs = 1_500;
export const submissionWaitMs = 2_500;

export async function waitForLocalCollection<T>(
  collection: Promise<T>,
  timeoutMs = localCollectionWaitMs,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      collection,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
