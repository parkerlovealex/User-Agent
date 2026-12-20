import { createHash, createHmac, timingSafeEqual } from "node:crypto";
export function hashPostbackSecret(secret) {
  return createHash("sha256").update(secret).digest("hex");
}
export function signPostbackBody(secret, rawBody, timestamp) {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}
export function verifyPostbackSignature(
  secret,
  rawBody,
  timestamp,
  signature,
  expectedSecretHash,
) {
  if (secret.length < 32 || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const actualHash = Buffer.from(hashPostbackSecret(secret), "hex");
  const storedHash = Buffer.from(expectedSecretHash, "hex");
  if (
    actualHash.length !== storedHash.length ||
    !timingSafeEqual(actualHash, storedHash)
  )
    return false;
  const actualSignature = Buffer.from(
    signPostbackBody(secret, rawBody, timestamp),
    "hex",
  );
  const suppliedSignature = Buffer.from(signature, "hex");
  return (
    actualSignature.length === suppliedSignature.length &&
    timingSafeEqual(actualSignature, suppliedSignature)
  );
}
