import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
} from "node:crypto";
import { getDatabase } from "./database";
import { encodeBase32, verifyTotp } from "./totp-core";

type MfaRow = {
  secret_ciphertext: string | null;
  pending_secret_ciphertext: string | null;
  enabled_at: Date | string | null;
  failed_attempts: number;
  locked_until: Date | string | null;
};

function encryptionKey(): Buffer {
  const configured = process.env.ADMIN_MFA_ENCRYPTION_KEY?.trim();
  const material = configured || process.env.ADMIN_SESSION_SECRET || "";
  if (material.length < 32)
    throw new Error(
      "Configure ADMIN_MFA_ENCRYPTION_KEY or a 32-character ADMIN_SESSION_SECRET.",
    );
  return createHash("sha256")
    .update("cpa-smartlink-admin-mfa-v1\0")
    .update(material)
    .digest();
}

function recoveryKey(): Buffer {
  const material = process.env.ADMIN_SESSION_SECRET || "";
  if (material.length < 32)
    throw new Error("ADMIN_SESSION_SECRET must contain at least 32 characters.");
  return createHmac("sha256", material)
    .update("cpa-smartlink-recovery-code-v1")
    .digest();
}

function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}.${ciphertext.toString("base64url")}`;
}

function decryptSecret(value: string): string {
  const [version, ivText, tagText, dataText] = value.split(".");
  if (version !== "v1" || !ivText || !tagText || !dataText)
    throw new Error("Stored authenticator secret is invalid.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(ivText, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataText, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

function recoveryHash(code: string): string {
  return createHmac("sha256", recoveryKey())
    .update(code.replace(/-/g, "").toUpperCase())
    .digest("hex");
}

function createRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const raw = randomBytes(6).toString("hex").toUpperCase();
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}

async function readMfa(email: string): Promise<MfaRow | null> {
  const rows = (await getDatabase()`
    SELECT secret_ciphertext,pending_secret_ciphertext,enabled_at,failed_attempts,locked_until
    FROM admin_mfa WHERE actor_email=${email.toLowerCase()}::text LIMIT 1
  `) as MfaRow[];
  return rows[0] ?? null;
}

export async function mfaStatus(email: string) {
  const row = await readMfa(email);
  return {
    enabled: Boolean(row?.enabled_at && row.secret_ciphertext),
    pending: Boolean(row?.pending_secret_ciphertext),
  };
}

export async function isMfaLockedOut(email: string): Promise<boolean> {
  const row = await readMfa(email);
  return Boolean(
    row?.locked_until && new Date(row.locked_until).getTime() > Date.now(),
  );
}

export async function startMfaSetup(email: string) {
  const secret = encodeBase32(randomBytes(20));
  await getDatabase()`
    INSERT INTO admin_mfa(actor_email,pending_secret_ciphertext,failed_attempts,locked_until)
    VALUES (${email.toLowerCase()}::text,${encryptSecret(secret)}::text,0,NULL)
    ON CONFLICT(actor_email) DO UPDATE SET
      pending_secret_ciphertext=EXCLUDED.pending_secret_ciphertext,
      failed_attempts=0,locked_until=NULL
  `;
  const label = "CPA";
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${label}&algorithm=SHA1&digits=6&period=30`;
  return { secret, uri };
}

export async function finishMfaSetup(email: string, code: string) {
  const row = await readMfa(email);
  if (!row?.pending_secret_ciphertext)
    throw new Error("Start authenticator setup first.");
  const secret = decryptSecret(row.pending_secret_ciphertext);
  if (!verifyTotp(secret, code))
    throw new Error("The authenticator code is incorrect.");

  const codes = createRecoveryCodes();
  const actor = email.toLowerCase();
  const rows = await getDatabase().query(
    `WITH enabled AS MATERIALIZED (
       UPDATE admin_mfa
       SET secret_ciphertext=$2::text,pending_secret_ciphertext=NULL,
           enabled_at=now(),failed_attempts=0,locked_until=NULL,updated_at=now()
       WHERE actor_email=$1::text AND pending_secret_ciphertext=$2::text
       RETURNING actor_email
     ), removed AS (
       DELETE FROM admin_mfa_recovery_codes
       WHERE actor_email IN (SELECT actor_email FROM enabled)
       RETURNING id
     ), recovery AS (
       INSERT INTO admin_mfa_recovery_codes(actor_email,code_hash)
       SELECT enabled.actor_email,item.value::char(64)
       FROM enabled
       CROSS JOIN LATERAL jsonb_array_elements_text($3::jsonb) AS item(value)
       CROSS JOIN (SELECT count(*) FROM removed) AS cleared
       RETURNING id
     ), audited AS (
       INSERT INTO admin_audit_events(actor_email,action,metadata)
       SELECT actor_email,'mfa_enabled','{"method":"totp"}'::jsonb
       FROM enabled
       RETURNING id
     )
     SELECT enabled.actor_email,
       (SELECT count(*) FROM recovery)::int AS recovery_count,
       (SELECT count(*) FROM audited)::int AS audit_count
     FROM enabled`,
    [actor, row.pending_secret_ciphertext, JSON.stringify(codes.map(recoveryHash))],
  );
  if (
    !rows.length ||
    Number(rows[0].recovery_count) !== codes.length ||
    Number(rows[0].audit_count) !== 1
  ) {
    throw new Error(
      "Authenticator setup changed. Start setup again before enabling MFA.",
    );
  }
  return codes;
}
export async function verifyAdminSecondFactor(
  email: string,
  code: string,
): Promise<boolean> {
  const row = await readMfa(email);
  if (!row?.enabled_at || !row.secret_ciphertext) return true;
  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now())
    return false;
  let valid = false;
  try {
    valid = verifyTotp(decryptSecret(row.secret_ciphertext), code.trim());
  } catch {
    valid = false;
  }
  if (!valid && /^[A-Fa-f0-9]{4}(?:-[A-Fa-f0-9]{4}){2}$/.test(code.trim())) {
    const consumed = await getDatabase()`
      UPDATE admin_mfa_recovery_codes SET used_at=now()
      WHERE actor_email=${email.toLowerCase()}::text AND code_hash=${recoveryHash(code)}::char(64) AND used_at IS NULL
      RETURNING id
    `;
    valid = consumed.length > 0;
  }
  if (valid) {
    await getDatabase()`UPDATE admin_mfa SET failed_attempts=0,locked_until=NULL WHERE actor_email=${email.toLowerCase()}::text`;
    return true;
  }
  await getDatabase()`
    UPDATE admin_mfa SET failed_attempts=failed_attempts+1,
      locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END
    WHERE actor_email=${email.toLowerCase()}::text
  `;
  return false;
}

export async function disableMfa(email: string, code: string) {
  if (!(await verifyAdminSecondFactor(email, code))) {
    throw new Error("Authenticator or recovery code is incorrect.");
  }
  const actor = email.toLowerCase();
  await getDatabase().query(
    `WITH disabled AS MATERIALIZED (
       UPDATE admin_mfa
       SET secret_ciphertext=NULL,pending_secret_ciphertext=NULL,enabled_at=NULL,
           failed_attempts=0,locked_until=NULL,updated_at=now()
       WHERE actor_email=$1::text
       RETURNING actor_email
     ), removed AS (
       DELETE FROM admin_mfa_recovery_codes
       WHERE actor_email IN (SELECT actor_email FROM disabled)
       RETURNING id
     ), audited AS (
       INSERT INTO admin_audit_events(actor_email,action,metadata)
       SELECT actor_email,'mfa_disabled','{"method":"owner_confirmed"}'::jsonb
       FROM disabled
       RETURNING id
     )
     SELECT disabled.actor_email,
       (SELECT count(*) FROM removed)::int AS removed_codes,
       (SELECT count(*) FROM audited)::int AS audit_count
     FROM disabled`,
    [actor],
  );
}
export async function consumeRecoveryCode(
  email: string,
  code: string,
): Promise<boolean> {
  if (!/^[A-Fa-f0-9]{4}(?:-[A-Fa-f0-9]{4}){2}$/.test(code.trim())) return false;
  const rows = await getDatabase()`
    UPDATE admin_mfa_recovery_codes SET used_at=now()
    WHERE actor_email=${email.toLowerCase()}::text AND code_hash=${recoveryHash(code)}::char(64) AND used_at IS NULL
    RETURNING id
  `;
  return rows.length > 0;
}
