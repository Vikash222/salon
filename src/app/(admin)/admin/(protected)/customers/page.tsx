import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateInZone, formatPrice } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export default async function AdminCustomersPage() {
  const admin = await requirePageAdmin("customers:manage");

  const customers = await prisma.user.findMany({
    where: {
      roleType: "CUSTOMER",
      appointments: { some: { salonId: admin.salonId } },
    },
    include: {
      customerProfile: true,
      appointments: {
        where: { salonId: admin.salonId },
        select: { id: true, totalPaise: true, startAt: true, status: true },
        orderBy: { startAt: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
        <p className="text-xs text-muted-foreground">Guest directory, loyalty points, and booking history.</p>
      </div>

      <div className="app-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Guest</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Bookings</TableHead>
              <TableHead>Lifetime Value</TableHead>
              <TableHead>Loyalty</TableHead>
              <TableHead>Last Visit</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((c) => {
              const totalSpend = c.appointments
                .filter((a) => a.status !== "CANCELLED")
                .reduce((s, a) => s + a.totalPaise, 0);
              const lastVisit = c.appointments[0]?.startAt;
              return (
                <TableRow key={c.id}>
                  <TableCell className="text-xs font-semibold">{c.name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {c.email || "—"}
                    <br />
                    {c.phone || "—"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.appointments.length}</TableCell>
                  <TableCell className="font-mono text-xs">{formatPrice(totalSpend)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="rounded-full font-mono text-[10px]">
                      {c.customerProfile?.loyaltyPoints ?? 0} pts
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {lastVisit ? formatDateInZone(lastVisit) : "No visits"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
