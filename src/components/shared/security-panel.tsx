"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Laptop, LogOut, ShieldCheck, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateInZone } from "@/lib/format";
import { changePasswordSchema } from "@/lib/validations/auth";

interface SessionItem {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export function SecurityPanel() {
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [savingPw, setSavingPw] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const form = useForm<z.infer<typeof changePasswordSchema>>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  async function refreshSessions() {
    const res = await fetch("/api/auth/sessions");
    if (res.ok) {
      const data = (await res.json()) as { sessions: SessionItem[] };
      setSessions(data.sessions ?? []);
    }
    setLoadingSessions(false);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/sessions").then(async (res) =>
        res.ok ? ((await res.json()) as { sessions: SessionItem[] }) : null,
      ),
      fetch("/api/auth/me").then(async (res) =>
        res.ok ? ((await res.json()) as { user: { name: string; email: string | null } | null }) : null,
      ),
    ])
      .then(([sessData, meData]) => {
        if (!active) return;
        if (sessData) setSessions(sessData.sessions ?? []);
        if (meData?.user) {
          setProfileName(meData.user.name ?? "");
          setProfileEmail(meData.user.email ?? "");
        }
      })
      .finally(() => {
        if (active) setLoadingSessions(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName, email: profileEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Failed to update profile");
        return;
      }
      toast.success("Name & email updated");
      router.refresh();
    } finally {
      setSavingProfile(false);
    }
  }

  async function onChangePassword(values: z.infer<typeof changePasswordSchema>) {
    setSavingPw(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Could not change password");
        return;
      }
      toast.success("Password updated and other devices signed out");
      form.reset();
      await refreshSessions();
    } finally {
      setSavingPw(false);
    }
  }

  async function revokeSession(payload: { sessionId?: string; revokeOthers?: boolean }) {
    const res = await fetch("/api/auth/sessions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast.success(payload.revokeOthers ? "Other devices signed out" : "Session revoked");
      await refreshSessions();
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={saveProfile} className="app-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <UserCog className="size-4" />
          <h2 className="text-base font-semibold">Account Name &amp; Email</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="acc-name">Full Name</Label>
            <Input
              id="acc-name"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              placeholder="Your Name"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="acc-email">Login Email</Label>
            <Input
              id="acc-email"
              type="email"
              value={profileEmail}
              onChange={(e) => setProfileEmail(e.target.value)}
              placeholder="admin@yourdomain.com"
            />
          </div>
        </div>
        <Button type="submit" size="sm" className="rounded-full" disabled={savingProfile}>
          {savingProfile ? "Saving..." : "Save Name & Email"}
        </Button>
      </form>

      <form onSubmit={form.handleSubmit(onChangePassword)} className="app-card space-y-4 p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="size-4" />
          <h3 className="text-base font-semibold">Change Password</h3>
        </div>
        <p className="text-xs text-muted-foreground">
          Use 8+ chars including uppercase, lowercase, number, and symbol. Changing password signs out all other devices.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="sec-cur-pw">Current Password</Label>
            <Input id="sec-cur-pw" type="password" {...form.register("currentPassword")} />
            {form.formState.errors.currentPassword ? (
              <p className="text-xs text-destructive">
                {form.formState.errors.currentPassword.message}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sec-new-pw">New Strong Password</Label>
            <Input id="sec-new-pw" type="password" {...form.register("newPassword")} />
            {form.formState.errors.newPassword ? (
              <p className="text-xs text-destructive">{form.formState.errors.newPassword.message}</p>
            ) : null}
          </div>
        </div>

        <Button type="submit" size="sm" className="rounded-full" disabled={savingPw}>
          {savingPw ? "Updating..." : "Update Password"}
        </Button>
      </form>

      <div className="app-card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-emerald-700" />
            <h3 className="text-base font-semibold">Active Sessions</h3>
          </div>
          {sessions.length > 1 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => revokeSession({ revokeOthers: true })}
            >
              <LogOut className="mr-1.5 size-3.5" /> Sign Out Other Devices
            </Button>
          ) : null}
        </div>

        {loadingSessions ? (
          <p className="text-xs text-muted-foreground">Loading active sessions...</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 p-3 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Laptop className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">
                        {s.userAgent?.slice(0, 48) || "Web Session"}
                      </span>
                      {s.isCurrent ? (
                        <Badge variant="default" className="rounded-full text-[10px]">
                          This Device
                        </Badge>
                      ) : null}
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      IP: {s.ipAddress || "local"} • Signed in {formatDateInZone(s.createdAt)}
                    </p>
                  </div>
                </div>
                {!s.isCurrent ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="rounded-full text-xs text-destructive"
                    onClick={() => revokeSession({ sessionId: s.id })}
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
