export type GenderSegmentType = "MEN" | "WOMEN";
export type SalonBusinessTypeValue = "MEN_ONLY" | "WOMEN_ONLY" | "UNISEX";

export interface GenderExperienceItem {
  id: string;
  salonId: string;
  segment: GenderSegmentType;
  title: string;
  subtitle: string;
  description: string | null;
  imageUrl: string | null;
  isEnabled: boolean;
  sortOrder: number;
}

export const GENDER_COOKIE_NAME = "salon_gender";

export function normalizeGenderParam(value?: string | null): GenderSegmentType | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "MEN") return "MEN";
  if (upper === "WOMEN") return "WOMEN";
  return null;
}

export function getAllowedSegments(
  businessType: SalonBusinessTypeValue,
  experiences: Array<{ segment: GenderSegmentType; isEnabled: boolean }>,
): GenderSegmentType[] {
  const isSegmentEnabled = (seg: GenderSegmentType) => {
    const match = experiences.find((e) => e.segment === seg);
    return match ? match.isEnabled : true;
  };

  if (businessType === "MEN_ONLY") {
    return isSegmentEnabled("MEN") ? ["MEN"] : [];
  }
  if (businessType === "WOMEN_ONLY") {
    return isSegmentEnabled("WOMEN") ? ["WOMEN"] : [];
  }

  const ordered: GenderSegmentType[] = ["MEN", "WOMEN"];
  return ordered.filter((seg) => isSegmentEnabled(seg));
}

export function resolvePreferredSegment(params: {
  requested?: string | null;
  cookieValue?: string | null;
  allowedSegments: GenderSegmentType[];
}): GenderSegmentType | null {
  const { allowedSegments } = params;
  if (allowedSegments.length === 0) return null;

  const reqSeg = normalizeGenderParam(params.requested);
  if (reqSeg && allowedSegments.includes(reqSeg)) return reqSeg;

  const cookieSeg = normalizeGenderParam(params.cookieValue);
  if (cookieSeg && allowedSegments.includes(cookieSeg)) return cookieSeg;

  return allowedSegments[0];
}

export function formatSegmentLabel(segment: GenderSegmentType): string {
  return segment === "MEN" ? "Men" : "Women";
}

export function formatBusinessTypeLabel(type: SalonBusinessTypeValue): string {
  if (type === "MEN_ONLY") return "Men Only Salon";
  if (type === "WOMEN_ONLY") return "Women Only Salon";
  return "Unisex Salon";
}
