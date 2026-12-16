import type { ReactNode } from "react";
import { CustomerShell } from "@/components/customer/customer-shell";
import { getPublicSalonProfile } from "@/server/services/catalog.service";

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  const salon = await getPublicSalonProfile();
  return <CustomerShell salonName={salon?.name ?? "Atelier Luxe"}>{children}</CustomerShell>;
}
