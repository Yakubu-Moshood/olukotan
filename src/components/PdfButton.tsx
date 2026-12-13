import { FileDown, Share2 } from "lucide-react";
import { useState, type RefObject } from "react";
import { deliverPdf, nodeToPdf } from "../lib/pdf-snapshot";
import { PHONE_QUERY, useMedia } from "../lib/use-media";
import { saveFileAs } from "../platform";

/** Makes a PDF of the given page: shared on phones (WhatsApp, email…), saved on computers. */
export function PdfButton({ target, fileName, title, onNotice, disabled }: { target: RefObject<HTMLElement | null>; fileName: string; title: string; onNotice(text: string): void; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const phone = useMedia(PHONE_QUERY);
  const run = async () => {
    if (!target.current) return;
    setBusy(true);
    try {
      const bytes = await nodeToPdf(target.current, { title });
      const safeName = fileName.replace(/[<>:"/\\|?*]/gu, "");
      const result = await deliverPdf(bytes, safeName, title, (name, data) => saveFileAs(name, data, "PDF document", ["pdf"]));
      if (result === "saved") onNotice(`${safeName} saved.`);
    } catch (error) { onNotice(`Couldn't make the PDF: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(false); }
  };
  return <button className="secondary" disabled={disabled || busy} onClick={() => void run()}>
    {phone ? <Share2 size={15}/> : <FileDown size={15}/>} {busy ? "Making PDF…" : phone ? "Share PDF" : "Download PDF"}
  </button>;
}
