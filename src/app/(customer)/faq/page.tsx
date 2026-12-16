import { notFound } from "next/navigation";
import { getCmsPage } from "@/server/services/cms.service";

export default async function FaqPage() {
  const page = await getCmsPage("faq");
  if (!page || !page.isPublished) notFound();
  const content = page.content as { items?: Array<{ question: string; answer: string }> };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{page.title}</h1>
        <p className="mt-1 text-xs text-muted-foreground">{page.seoDescription}</p>
      </div>

      <div className="space-y-3">
        {(content.items ?? []).map((item, idx) => (
          <details key={idx} className="app-card group p-4" open={idx === 0}>
            <summary className="cursor-pointer list-none text-sm font-semibold">
              {item.question}
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {item.answer}
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}
