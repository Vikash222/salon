"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export function AdminUsersClient({
  admins,
  roles,
}: {
  admins: Array<{
    id: string;
    title: string;
    roleId: string;
    role: { name: string };
    user: { id: string; name: string; email: string | null; isActive: boolean };
  }>;
  roles: Array<{ id: string; name: string; description: string | null }>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    roleId: roles[0]?.id ?? "",
    title: "Salon Manager",
  });

  async function createAdmin() {
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error?.message || "Failed to add admin user");
      return;
    }
    toast.success("Admin user created");
    setOpen(false);
    router.refresh();
  }

  async function toggleActive(adminUserId: string, isActive: boolean) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminUserId, isActive }),
    });
    if (res.ok) {
      toast.success("Admin access updated");
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button size="sm" className="rounded-full" onClick={() => setOpen(true)}>
          <Plus className="mr-1 size-3.5" /> Add Admin User
        </Button>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        {admins.map((a) => (
          <div key={a.id} className="app-card flex items-center justify-between p-4">
            <div>
              <p className="text-sm font-semibold">{a.user.name}</p>
              <p className="text-xs text-muted-foreground">{a.user.email} • {a.title}</p>
              <Badge variant="secondary" className="mt-1.5 rounded-full text-[10px]">
                {a.role.name}
              </Badge>
            </div>
            <Switch checked={a.user.isActive} onCheckedChange={(v) => toggleActive(a.id, v)} />
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="rounded-2xl">
          <DialogHeader><DialogTitle>Create Admin User</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1"><Label>Full Name</Label><Input value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} /></div>
            <div className="space-y-1"><Label>Password</Label><Input type="password" value={form.password} onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))} /></div>
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={form.roleId} onValueChange={(v) => setForm((p) => ({ ...p, roleId: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter><Button onClick={createAdmin}>Create User</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
