import { AdminLogout } from "@/components/admin-logout";
import { requireAdmin } from "@/lib/require-admin";
import { getSettings } from "@/lib/smartlinks";
import { SettingsForm, RevokeOthers } from "@/components/settings-form";
import { dateTime } from "@/lib/display";
export const metadata = { title: "Settings" };
export default async function SettingsPage() {
  const admin = await requireAdmin();
  const settings = await getSettings();
  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Settings</h1>
        </div>
      </header>
      <div className="settings-grid">
        <SettingsForm settings={settings} />
        <section className="panel form-stack">
          <h2>Admin account security</h2>
          <dl>
            <div>
              <dt>Owner account</dt>
              <dd>{admin.email}</dd>
            </div>
            <div>
              <dt>Current session expires</dt>
              <dd>{dateTime(admin.expiresAt)}</dd>
            </div>
          </dl>
          <RevokeOthers />
          <AdminLogout />
          <p className="small muted">
            Manage the owner password and session secret in your deployment environment.
          </p>
        </section>
      </div>
    </>
  );
}
