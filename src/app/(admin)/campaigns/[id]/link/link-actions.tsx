"use client";
import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy, Download, MessageCircle, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const subscribeNoop = () => () => {};

export function LinkActions({ url, shareText, title, png, fileName }: { url: string; shareText: string; title: string; png: string; fileName: string }) {
  const t = useTranslations();
  const canShare = useSyncExternalStore(subscribeNoop, () => typeof navigator.share === "function", () => false);
  const copy = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(message);
    } catch {
      toast.error(t("errors.generic"));
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => copy(url, t("public.linkCopied"))}>
        <Copy /> {t("public.copyLink")}
      </Button>
      <Button type="button" variant="outline" onClick={() => copy(shareText, t("campaigns.link.messageCopied"))}>
        <Copy /> {t("campaigns.link.copyMessage")}
      </Button>
      <Button asChild className="bg-[#25D366] text-white hover:bg-[#25D366]/90">
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle /> {t("campaigns.link.whatsapp")}
        </a>
      </Button>
      {canShare ? (
        <Button type="button" variant="outline" onClick={() => navigator.share({ title, text: shareText }).catch(() => {})}>
          <Share2 /> {t("public.share")}
        </Button>
      ) : null}
      <Button asChild variant="outline">
        <a href={png} download={fileName}>
          <Download /> {t("campaigns.link.downloadQr")}
        </a>
      </Button>
    </div>
  );
}
