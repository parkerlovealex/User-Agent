import { adminWrite, deletionConfirmed, issue } from "@/lib/http";
import { deleteDevice, validFingerprint } from "@/lib/device-admin";
import { logApiError } from "@/lib/diagnostics";
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ hash: string }> },
) {
  const auth = await adminWrite(request);
  if (auth instanceof Response) return auth;
  const { hash } = await params;
  if (!validFingerprint(hash)) return issue("Invalid device fingerprint.", 400);
  if (!(await deletionConfirmed(request, hash)))
    return issue("Confirm this fingerprint to delete its visits.", 400);
  try {
    return (await deleteDevice(hash, auth.email))
      ? new Response(null, { status: 204 })
      : issue("Device not found.", 404);
  } catch (error) {
    logApiError("admin.devices.delete", error);
    return issue("Could not delete the device.", 503);
  }
}
