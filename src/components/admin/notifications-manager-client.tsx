"use client";

import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateInZone, formatTimeInZone } from "@/lib/format";

export function NotificationsManagerClient({
  upcomingAppointments,
  logs,
}: {
  upcomingAppointments: Array<{
    id: string;
    bookingCode: string;
    customerName: string;
    startAt: string;
  }>;
  logs: Array<{
    id: string;
    channel: string;
    type: string;
    title: string;
    recipient: string | null;
    status: string;
    createdAt: string;
  }>;
}) {
  const router = useRouter();
  const [sendingId, setSendingId] = useState<string | null>(null);

  async function sendReminder(appointmentId: string) {
    setSendingId(appointmentId);
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId }),
      });
      if (!res.ok) {
        toast.error("Could not send reminder");
        return;
      }
      toast.success("Reminder dispatched (In-App / Email / SMS / Push)");
      router.refresh();
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="app-card space-y-3 p-5 lg:col-span-5">
        <h2 className="text-base font-semibold">Send Appointment Reminder</h2>
        {upcomingAppointments.length === 0 ? (
          <p className="text-xs text-muted-foreground">No upcoming confirmed appointments.</p>
        ) : (
          upcomingAppointments.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl border border-border/60 p-3 text-xs">
              <div>
                <p className="font-semibold">{a.customerName}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {a.bookingCode} • {formatDateInZone(a.startAt)} {formatTimeInZone(a.startAt)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="rounded-full text-xs"
                disabled={sendingId === a.id}
                onClick={() => sendReminder(a.id)}
              >
                <Send className="mr-1 size-3" /> Remind
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="app-card space-y-3 p-5 lg:col-span-7">
        <h2 className="text-base font-semibold">Dispatch Log</h2>
        <div className="space-y-2">
          {logs.map((n) => (
            <div key={n.id} className="flex items-center justify-between border-b border-border/60 pb-2 text-xs last:border-0">
              <div>
                <p className="font-medium">{n.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {n.channel} • {n.recipient || "In-App"} • {formatDateInZone(n.createdAt)}
                </p>
              </div>
              <Badge variant={n.status === "SENT" ? "default" : "secondary"} className="text-[10px]">
                {n.status}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
