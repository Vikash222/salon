import { notFound } from "next/navigation";
import { getCmsPage } from "@/server/services/cms.service";

export default async function AboutPage() {
  const page = await getCmsPage("about");
  if (!page || !page.isPublished) notFound();

  const content = page.content as {
    headline?: string;
    story?: string;
    values?: Array<{ title: string; body: string }>;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="app-card space-y-3 p-6">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {content.headline || page.title}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{content.story}</p>
      </div>

      {content.values && content.values.length > 0 ? (
        <div className="grid gap-3.5 sm:grid-cols-3">
          {content.values.map((v, i) => (
            <div key={i} className="app-card p-5">
              <h2 className="text-sm font-semibold">{v.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{v.body}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
