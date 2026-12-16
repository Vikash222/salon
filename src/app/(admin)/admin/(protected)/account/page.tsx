import { SecurityPanel } from "@/components/shared/security-panel";
import { requirePageAdmin } from "@/server/auth/guards";

export default async function AdminAccountSecurityPage() {
  const admin = await requirePageAdmin();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Account Security</h1>
        <p className="text-xs text-muted-foreground">
          Signed in as {admin.name} ({admin.adminRoleName}). Update your password or manage active devices.
        </p>
      </div>
      <SecurityPanel />
    </div>
  );
}
