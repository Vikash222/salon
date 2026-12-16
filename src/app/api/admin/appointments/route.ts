import { NextRequest, NextResponse } from "next/server";
import { AppointmentStatus } from "@/generated/prisma/client";
import { handleApiError } from "@/lib/errors";
import { requireApiAdmin } from "@/server/auth/guards";
import { prisma } from "@/server/db/prisma";

export async function GET(request: NextRequest) {
  try {
    const admin = await requireApiAdmin("bookings:manage");
    const { searchParams } = request.nextUrl;
    const status = searchParams.get("status") as AppointmentStatus | null;
    const segment = searchParams.get("segment") as "MEN" | "WOMEN" | null;
    const staffId = searchParams.get("staffId") || undefined;
    const q = searchParams.get("q")?.trim() || undefined;
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const appointments = await prisma.appointment.findMany({
      where: {
        salonId: admin.salonId,
        ...(status ? { status } : {}),
        ...(segment ? { segment } : {}),
        ...(staffId ? { staffId } : {}),
        ...(from || to
          ? {
              startAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
        ...(q
          ? {
              OR: [
                { bookingCode: { contains: q, mode: "insensitive" } },
                { customerName: { contains: q, mode: "insensitive" } },
                { customerPhone: { contains: q, mode: "insensitive" } },
                { customerEmail: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        staff: { select: { id: true, name: true, title: true } },
        services: true,
        payments: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { startAt: "desc" },
      take: 150,
    });

    return NextResponse.json({ appointments });
  } catch (error) {
    return handleApiError(error);
  }
}
