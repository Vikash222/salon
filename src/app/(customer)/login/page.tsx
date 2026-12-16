import { Suspense } from "react";
import { LoginClient } from "@/components/customer/auth-forms";
import { Skeleton } from "@/components/ui/skeleton";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-md rounded-2xl" />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return <LoginClient nextUrl={next || "/my-bookings"} />;
}
