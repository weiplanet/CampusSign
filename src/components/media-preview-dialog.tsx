"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MediaAsset } from "@/lib/media-data";

type MediaPreviewDialogProps = { asset: MediaAsset; details: string; onClose: () => void };

export function MediaPreviewDialog({ asset, details, onClose }: MediaPreviewDialogProps) {
  const [page, setPage] = useState(0);
  const picture = asset.kind === "document" ? asset.pageUrls[page] : asset.kind === "image" ? asset.previewUrl : null;
  const pageCount = asset.pageUrls.length;

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="media-preview-dialog">
      <DialogHeader>
        <DialogTitle className="wrap-anywhere">{asset.title}</DialogTitle>
        <DialogDescription>{details}</DialogDescription>
      </DialogHeader>
      <div className="media-preview-full">
        {picture ? <Image key={picture} src={picture} alt={pageCount ? `${asset.title}, page ${page + 1}` : asset.title} fill sizes="(max-width: 900px) 100vw, 850px" unoptimized /> : null}
        {asset.kind === "video" && asset.previewUrl ? <video src={asset.previewUrl} controls playsInline preload="metadata" aria-label={asset.title} /> : null}
      </div>
      {pageCount > 1 ? <div className="media-preview-pages">
        <Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</Button>
        <span role="status">Page {page + 1} of {pageCount}</span>
        <Button variant="outline" disabled={page === pageCount - 1} onClick={() => setPage(page + 1)}>Next page</Button>
      </div> : null}
      <section className="media-preview-campaigns" aria-labelledby="media-preview-campaigns-title">
        <h3 id="media-preview-campaigns-title">{asset.campaigns.length ? "Used in" : "Not used in any campaign"}</h3>
        {asset.campaigns.length ? <ul>{asset.campaigns.map(({ id, title }) => <li key={id}><Link href={`/studio/campaigns?view=library&campaign=${id}`}>{title}</Link></li>)}</ul> : null}
      </section>
    </DialogContent>
  </Dialog>;
}
