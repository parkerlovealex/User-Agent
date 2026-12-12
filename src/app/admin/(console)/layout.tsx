import { Brand } from "@/components/brand";
import { AdminNav } from "@/components/admin-nav";
import { AdminLogout } from "@/components/admin-logout";
import { requireAdmin } from "@/lib/require-admin";
export default async function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  return (
    <div className="workspace">
      <aside className="rail">
        <div className="identity">
          <Brand />
          <span>CPA Operations</span>
        </div>
        <AdminNav />
        <div className="account">
          <span>Signed in as</span>
          <strong>{admin.email}</strong>
          <AdminLogout />
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="work-area">
        {children}
      </main>
    </div>
  );
}
