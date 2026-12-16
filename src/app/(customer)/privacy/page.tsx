import { notFound } from "next/navigation";
import { getCmsPage } from "@/server/services/cms.service";

export default async function PrivacyPage() {
  const page = await getCmsPage("privacy");
  if (!page || !page.isPublished) notFound();
  const content = page.content as {
    lastUpdated?: string;
    sections?: Array<{ heading: string; body: string }>;
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{page.title}</h1>
        {content.lastUpdated ? (
          <p className="mt-1 font-mono text-xs text-muted-foreground">
            Last updated {content.lastUpdated}
          </p>
        ) : null}
      </div>
      <div className="app-card space-y-5 p-6">
        {(content.sections ?? []).map((s, i) => (
          <section key={i} className="space-y-1.5">
            <h2 className="text-base font-semibold">{s.heading}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{s.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
