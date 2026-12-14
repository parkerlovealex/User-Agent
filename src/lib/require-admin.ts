import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getAdminSession } from "./admin-auth";
export const requireAdmin = cache(async () => {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  return session;
});
