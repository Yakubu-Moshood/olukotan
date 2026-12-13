import { PHONE_QUERY } from "./use-media";

const isPhoneOrTablet = () => typeof window.matchMedia === "function" && (window.matchMedia(PHONE_QUERY).matches || window.matchMedia("(pointer: coarse)").matches);

/**
 * Download PDF for call sheets, production reports, storyboards and the budget: the page is drawn
 * exactly as shown (any language, ₦, Yoruba marks) and placed on A4 pages, breaking between rows
 * and blocks rather than through them. On phones the PDF goes to the share sheet (WhatsApp, email…).
 */

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 28; // ≈ 10 mm
const RENDER_WIDTH = 794; // A4 width at 96 dpi, so the page lays out as it does on screen
// Places the page may break: between table rows, sections, list items, cards and paragraphs.
// (Not headings: a page should never end on a heading.)
const BREAKABLE = "tr, section, .sl-print-scene, .sl-print-card, .cs-box, .cs-top, li, p, table";

export async function nodeToPdf(node: HTMLElement, options: { title?: string } = {}): Promise<Uint8Array> {
  const [{ toCanvas }, { PDFDocument }] = await Promise.all([import("html-to-image"), import("pdf-lib")]);
  // Lay a copy out off screen at A4 width, with print-only parts (like the storyboard) showing.
  const host = document.createElement("div");
  host.className = "pdf-snapshot-host";
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${RENDER_WIDTH}px;background:#fff;z-index:-1`;
  const copy = node.cloneNode(true) as HTMLElement;
  copy.style.width = `${RENDER_WIDTH}px`; copy.style.boxSizing = "border-box";
  host.append(copy); document.body.append(host);
  try {
    await document.fonts?.ready;
    await Promise.all([...host.querySelectorAll("img")].map((image) => image.decode().catch(() => undefined)));
    const hostTop = copy.getBoundingClientRect().top;
    const breaks = [...new Set([...copy.querySelectorAll<HTMLElement>(BREAKABLE)].map((element) => Math.round(element.getBoundingClientRect().bottom - hostTop)))].sort((a, b) => a - b);
    // Draw the copy itself (the host is off screen, and its position would be copied into the picture).
    const canvas = await toCanvas(copy, { pixelRatio: 2, backgroundColor: "#ffffff", width: RENDER_WIDTH, height: copy.scrollHeight, cacheBust: false });
    const scale = canvas.width / RENDER_WIDTH; // canvas pixels per CSS pixel
    const pointsPerCss = (A4.width - 2 * MARGIN) / RENDER_WIDTH;
    const pageCss = (A4.height - 2 * MARGIN) / pointsPerCss; // CSS pixels that fit on one page
    const pdf = await PDFDocument.create();
    if (options.title) pdf.setTitle(options.title);
    pdf.setCreator("Olukotan");
    const total = copy.scrollHeight;
    let top = 0;
    while (top < total - 1) {
      let bottom = Math.min(total, top + pageCss);
      if (bottom < total) {
        // Break after the last row/block that fits, unless that leaves the page mostly empty.
        const fit = breaks.filter((y) => y > top + pageCss * 0.5 && y <= bottom).at(-1);
        if (fit) bottom = fit;
      }
      const slice = document.createElement("canvas");
      slice.width = canvas.width; slice.height = Math.ceil((bottom - top) * scale);
      const context = slice.getContext("2d")!;
      context.fillStyle = "#fff"; context.fillRect(0, 0, slice.width, slice.height);
      context.drawImage(canvas, 0, Math.floor(top * scale), canvas.width, slice.height, 0, 0, slice.width, slice.height);
      const jpeg = await pdf.embedJpg(dataUrlBytes(slice.toDataURL("image/jpeg", 0.9)));
      const page = pdf.addPage([A4.width, A4.height]);
      const height = (bottom - top) * pointsPerCss;
      page.drawImage(jpeg, { x: MARGIN, y: A4.height - MARGIN - height, width: A4.width - 2 * MARGIN, height });
      slice.width = 0; slice.height = 0;
      top = bottom;
    }
    canvas.width = 0; canvas.height = 0;
    return await pdf.save();
  } finally { host.remove(); }
}

function dataUrlBytes(url: string): Uint8Array {
  const binary = atob(url.slice(url.indexOf(",") + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Phones: the share sheet (so it can go straight into a WhatsApp chat). Elsewhere: save the file. */
export async function deliverPdf(bytes: Uint8Array, fileName: string, title: string, save: (name: string, data: Uint8Array) => Promise<string | null>): Promise<"shared" | "saved" | "cancelled"> {
  const file = typeof File === "function" ? new File([bytes as BlobPart], fileName, { type: "application/pdf" }) : null;
  if (file && isPhoneOrTablet() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return "shared"; }
    catch (error) { if ((error as Error)?.name === "AbortError") return "cancelled"; }
  }
  return (await save(fileName, bytes)) ? "saved" : "cancelled";
}
