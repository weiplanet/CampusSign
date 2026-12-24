import qrcode from "qrcode-generator";

/** Black on white with the quiet border that scanners need. */
export function qrCodeDataUrl(text: string) {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const svg = code.createSvgTag({ cellSize: 8, margin: 32 });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
