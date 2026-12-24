"use client";

import Image from "next/image";
import { useState } from "react";

/** A printed code needs far more pixels than the preview. */
const downloadSize = 1200;

export function PhonePageShare({ url, qr, slug, school }: { url: string; qr: string; slug: string; school: string }) {
  const [error, setError] = useState("");

  async function download() {
    setError("");
    try {
      const image = new window.Image();
      image.src = qr;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = downloadSize;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0, downloadSize, downloadSize);
      const link = document.createElement("a");
      link.href = canvas.toDataURL("image/png");
      link.download = `${slug}-qr.png`;
      link.click();
    } catch {
      setError("The QR code could not be saved. Try another browser.");
    }
  }

  return <section className="phone-share panel" id="share" aria-labelledby="phone-share-title">
    <Image src={qr} alt={`QR code for ${url}`} width={168} height={168} unoptimized />
    <div>
      <h2 id="phone-share-title">Share with {school} students</h2>
      <p>Students scan the code or open the link. They do not need an app or an account.</p>
      <p className="phone-share-url">{url}</p>
      <div className="phone-share-actions">
        <a className="button button--secondary" href={url} target="_blank" rel="noreferrer">Open page</a>
        <button className="button button--secondary" type="button" onClick={download}>Download QR code</button>
      </div>
      <p>Anyone with the link can read this page. To show the code on your displays, download it and upload it to the media library.</p>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
    </div>
  </section>;
}
