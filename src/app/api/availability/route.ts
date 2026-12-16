import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { availabilityQuerySchema } from "@/lib/validations/booking";
import { getSalonAvailability } from "@/server/services/availability.service";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const rawIds = searchParams.get("serviceIds") ?? "";
    const serviceIds = rawIds
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const input = availabilityQuerySchema.parse({
      serviceIds,
      staffId: searchParams.get("staffId") || undefined,
      segment: searchParams.get("segment")?.toUpperCase() || undefined,
      date: searchParams.get("date") ?? "",
    });

    const data = await getSalonAvailability({
      serviceIds: input.serviceIds,
      dateStr: input.date,
      staffId: input.staffId,
      segment: input.segment,
      excludeAppointmentId: searchParams.get("excludeAppointmentId") || undefined,
    });

    return NextResponse.json(data);
  } catch (error) {
    return handleApiError(error);
  }
}
