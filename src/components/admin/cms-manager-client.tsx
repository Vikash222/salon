"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ImagePickerField } from "@/components/admin/image-picker-field";
import { SettingsManagerClient } from "@/components/admin/settings-manager-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

interface CmsSectionItem {
  id: string;
  pageSlug: string;
  key: string;
  title: string | null;
  subtitle: string | null;
  badge: string | null;
  ctaText: string | null;
  ctaHref: string | null;
  imageUrl: string | null;
  isActive: boolean;
}

interface CmsPageItem {
  id: string;
  slug: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  content: Record<string, unknown>;
  isPublished: boolean;
  sections: CmsSectionItem[];
}

export function CmsManagerClient({
  pages,
  salon,
  socialLinks,
  integrations,
}: {
  pages: CmsPageItem[];
  salon?: Parameters<typeof SettingsManagerClient>[0]["salon"] | null;
  socialLinks?: Record<string, string>;
  integrations?: Parameters<typeof SettingsManagerClient>[0]["integrations"] | null;
}) {
  const router = useRouter();
  const homePage = pages.find((p) => p.slug === "home");
  const [sections, setSections] = useState(homePage?.sections ?? []);
  const [pageDrafts, setPageDrafts] = useState(() =>
    pages.map((p) => ({
      ...p,
      contentJson: JSON.stringify(p.content, null, 2),
    })),
  );
  const [saving, setSaving] = useState(false);

  async function saveSection(sec: CmsSectionItem) {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "section",
          data: {
            pageSlug: sec.pageSlug,
            key: sec.key,
            title: sec.title ?? "",
            subtitle: sec.subtitle ?? "",
            badge: sec.badge ?? "",
            ctaText: sec.ctaText ?? "",
            ctaHref: sec.ctaHref ?? "",
            imageUrl: sec.imageUrl ?? "",
            isActive: sec.isActive,
          },
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save section");
        return;
      }
      toast.success(`Updated ${sec.key} section`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function savePage(draft: (typeof pageDrafts)[number]) {
    let parsedContent: Record<string, unknown>;
    try {
      parsedContent = JSON.parse(draft.contentJson);
    } catch {
      toast.error("Content JSON is invalid");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/cms", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "page",
          data: {
            slug: draft.slug,
            title: draft.title,
            seoTitle: draft.seoTitle ?? "",
            seoDescription: draft.seoDescription ?? "",
            content: parsedContent,
            isPublished: draft.isPublished,
          },
        }),
      });
      if (!res.ok) {
        toast.error("Failed to update page");
        return;
      }
      toast.success(`Saved ${draft.slug} page`);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Tabs defaultValue="sections" className="space-y-4">
      <TabsList className="flex flex-wrap h-auto gap-1">
        <TabsTrigger value="sections">Homepage Sections &amp; Banners</TabsTrigger>
        <TabsTrigger value="pages">CMS Pages &amp; SEO</TabsTrigger>
        {salon && integrations ? (
          <TabsTrigger value="integrations">Razorpay, Email &amp; Studio Settings</TabsTrigger>
        ) : null}
      </TabsList>

      <TabsContent value="sections" className="space-y-4">
        {sections.map((sec, idx) => (
          <div key={sec.id} className="app-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-sm font-semibold uppercase">{sec.key}</h2>
              <Switch
                checked={sec.isActive}
                onCheckedChange={(v) =>
                  setSections((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, isActive: v } : item)),
                  )
                }
              />
            </div>

            <div className="space-y-1">
              <Label>Badge</Label>
              <Input
                value={sec.badge ?? ""}
                onChange={(e) =>
                  setSections((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, badge: e.target.value } : item)),
                  )
                }
              />
            </div>
            <ImagePickerField
              label="Section Image"
              value={sec.imageUrl ?? ""}
              onChange={(url) =>
                setSections((prev) =>
                  prev.map((item, i) => (i === idx ? { ...item, imageUrl: url } : item)),
                )
              }
              folder="cms"
            />

            <div className="space-y-1">
              <Label>Title</Label>
              <Input
                value={sec.title ?? ""}
                onChange={(e) =>
                  setSections((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)),
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Subtitle</Label>
              <Textarea
                rows={2}
                value={sec.subtitle ?? ""}
                onChange={(e) =>
                  setSections((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, subtitle: e.target.value } : item)),
                  )
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>CTA Label</Label>
                <Input
                  value={sec.ctaText ?? ""}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, ctaText: e.target.value } : item)),
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>CTA Link</Label>
                <Input
                  value={sec.ctaHref ?? ""}
                  onChange={(e) =>
                    setSections((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, ctaHref: e.target.value } : item)),
                    )
                  }
                />
              </div>
            </div>
            <Button size="sm" className="rounded-full" disabled={saving} onClick={() => saveSection(sec)}>
              Save {sec.key}
            </Button>
          </div>
        ))}
      </TabsContent>

      <TabsContent value="pages" className="space-y-4">
        {pageDrafts.map((draft, idx) => (
          <div key={draft.id} className="app-card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold">/{draft.slug === "home" ? "" : draft.slug}</span>
              <Switch
                checked={draft.isPublished}
                onCheckedChange={(v) =>
                  setPageDrafts((prev) =>
                    prev.map((p, i) => (i === idx ? { ...p, isPublished: v } : p)),
                  )
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Page Title</Label>
                <Input
                  value={draft.title}
                  onChange={(e) =>
                    setPageDrafts((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, title: e.target.value } : p)),
                    )
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>SEO Title</Label>
                <Input
                  value={draft.seoTitle ?? ""}
                  onChange={(e) =>
                    setPageDrafts((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, seoTitle: e.target.value } : p)),
                    )
                  }
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>SEO Description</Label>
              <Input
                value={draft.seoDescription ?? ""}
                onChange={(e) =>
                  setPageDrafts((prev) =>
                    prev.map((p, i) => (i === idx ? { ...p, seoDescription: e.target.value } : p)),
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Structured Content (JSON)</Label>
              <Textarea
                rows={6}
                className="font-mono text-xs"
                value={draft.contentJson}
                onChange={(e) =>
                  setPageDrafts((prev) =>
                    prev.map((p, i) => (i === idx ? { ...p, contentJson: e.target.value } : p)),
                  )
                }
              />
            </div>
            <Button size="sm" className="rounded-full" disabled={saving} onClick={() => savePage(draft)}>
              Save Page
            </Button>
          </div>
        ))}
      </TabsContent>
      {salon && integrations ? (
        <TabsContent value="integrations">
          <SettingsManagerClient
            salon={salon}
            socialLinks={socialLinks ?? {}}
            integrations={integrations}
            defaultTab="integrations"
          />
        </TabsContent>
      ) : null}
    </Tabs>
  );
}
