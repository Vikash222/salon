"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateInZone, formatPrice } from "@/lib/format";

export interface PaymentRow {
  id: string;
  receiptNumber: string;
  provider: string;
  paymentType: string;
  status: string;
  amountPaise: number;
  razorpayPaymentId: string | null;
  createdAt: string;
  appointment: { bookingCode: string; customerName: string };
}

export function PaymentsManagerClient({ payments }: { payments: PaymentRow[] }) {
  const router = useRouter();
  const [refundTarget, setRefundTarget] = useState<PaymentRow | null>(null);
  const [amountInr, setAmountInr] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitRefund() {
    if (!refundTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/payments/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: refundTarget.id,
          amountInr: amountInr ? Number(amountInr) : undefined,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error?.message || "Refund failed");
        return;
      }
      toast.success("Refund processed");
      setRefundTarget(null);
      setReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="app-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Receipt</TableHead>
              <TableHead>Booking</TableHead>
              <TableHead>Provider</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.receiptNumber}</TableCell>
                <TableCell className="text-xs">
                  <span className="font-mono font-semibold">{p.appointment.bookingCode}</span>
                  <br />
                  {p.appointment.customerName}
                </TableCell>
                <TableCell className="text-xs">
                  {p.provider} ({p.paymentType})
                  {p.razorpayPaymentId ? (
                    <p className="font-mono text-[10px] text-muted-foreground">{p.razorpayPaymentId}</p>
                  ) : null}
                </TableCell>
                <TableCell className="font-mono text-xs font-semibold">{formatPrice(p.amountPaise)}</TableCell>
                <TableCell>
                  <Badge variant="secondary" className="rounded-full text-[10px]">
                    {p.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">{formatDateInZone(p.createdAt)}</TableCell>
                <TableCell className="text-right">
                  {p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-full text-xs"
                      onClick={() => {
                        setRefundTarget(p);
                        setAmountInr(String(p.amountPaise / 100));
                      }}
                    >
                      Refund
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(refundTarget)} onOpenChange={(o) => !o && setRefundTarget(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Issue Refund ({refundTarget?.receiptNumber})</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <Label>Amount (₹)</Label>
              <Input type="number" value={amountInr} onChange={(e) => setAmountInr(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Reason</Label>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Customer cancelled within window..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button variant="destructive" onClick={submitRefund} disabled={busy || reason.trim().length < 3}>
              {busy ? "Processing..." : "Confirm Refund"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
