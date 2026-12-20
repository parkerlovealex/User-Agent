export function hashPostbackSecret(secret: string): string;
export function signPostbackBody(
  secret: string,
  rawBody: string,
  timestamp: string,
): string;
export function verifyPostbackSignature(
  secret: string,
  rawBody: string,
  timestamp: string,
  signature: string,
  expectedSecretHash: string,
): boolean;
