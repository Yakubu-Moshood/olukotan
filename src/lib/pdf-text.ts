import type { PositionedLine } from "./pdf-import";

/**
 * Plain text from a PDF for the Story Wall's imports (breakdowns and character stories). A PDF only has positioned lines,
 * so paragraphs are rebuilt: a bigger gap than the usual line spacing (or a first-line indent after a finished sentence)
 * starts a new paragraph, shown as a blank line; lines wrapped inside a paragraph are joined with a space (a word
 * hyphenated across lines is rejoined). Lines that carry structure stay on their own line: a reference alone
 * ("JOCHEBED-01"), a numbered or referenced entry start ("1. …", "ADA-03 …"), an ALL-CAPS heading, a scene heading or a
 * bullet. Page numbers and headers/footers repeated on most pages are left out.
 */
const REF_ALONE = /^[A-Z][A-Z0-9_]+-\d+[.:)]?$/u;
const ENTRY = /^(?:\d+[.)]\s|[A-Z][A-Z0-9_]+-\d+[.:)]?\s)/u;
const SCENE = /^(?:\d+[A-Z]?\s+)?(?:INT|EXT|I\/E|EST)[./\s]/iu;
const BULLET = /^[•▪◦\-–*]\s/u;
const CAPS = (text: string) => text.length > 2 && text.length <= 60 && /[A-Z]{2}/u.test(text) && !/[a-z]/u.test(text);
const PAGE_NUMBER = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?\.?$/iu;
const structural = (text: string) => REF_ALONE.test(text) || ENTRY.test(text) || SCENE.test(text) || BULLET.test(text) || CAPS(text);
/** Lines complete in themselves (a reference alone, a heading); the next line never joins them. An entry start can wrap. */
const standsAlone = (text: string) => REF_ALONE.test(text) || SCENE.test(text) || CAPS(text);
const endsSentence = (text: string) => /[.!?:;"”’)\]]$/u.test(text);

export function linesToText(input: PositionedLine[], pages: number): string {
  // Headers and footers: the first or last line of a page whose text (numbers ignored) recurs at the same height on at
  // least half the pages. References and entry starts are never treated as headers, even when a page happens to begin
  // with one.
  const edge = new Map<string, { pages: Set<number>; y: number[] }>();
  for (let page = 1; page <= pages; page += 1) {
    const onPage = input.filter((line) => line.page === page);
    for (const line of [onPage[0], onPage[onPage.length - 1]]) {
      if (!line || REF_ALONE.test(line.text.trim()) || ENTRY.test(line.text.trim())) continue;
      const key = line.text.replace(/\d+/gu, "#").toLowerCase();
      const seen = edge.get(key) ?? { pages: new Set<number>(), y: [] };
      seen.pages.add(page); seen.y.push(line.y); edge.set(key, seen);
    }
  }
  const repeated = new Set([...edge].filter(([, seen]) => pages >= 2 && seen.pages.size >= Math.max(2, Math.ceil(pages / 2)) && Math.max(...seen.y) - Math.min(...seen.y) < 0.15).map(([key]) => key));
  const lines = input.filter((line) => line.text.trim() && !PAGE_NUMBER.test(line.text.trim()) && !repeated.has(line.text.replace(/\d+/gu, "#").toLowerCase()));
  if (!lines.length) return "";

  const steps = lines.slice(1).map((line, i) => line.page === lines[i].page ? line.y - lines[i].y : 0).filter((gap) => gap > 0.02).sort((a, b) => a - b);
  const step = steps.length ? steps[Math.floor(steps.length / 2)] : 0.2;
  const left = Math.min(...lines.map((line) => line.x));
  const right = Math.max(...lines.map((line) => line.right));

  let text = lines[0].text.trim();
  for (let i = 1; i < lines.length; i += 1) {
    const previous = lines[i - 1], line = lines[i], value = line.text.trim(), before = previous.text.trim();
    const gap = line.page === previous.page ? line.y - previous.y : null;
    const newParagraph = gap !== null
      ? gap > step * 1.45 || (line.x > left + 0.2 && endsSentence(before) && !structural(value))
      // Across a page break: a new paragraph only when the page's last line was a short, finished line (the end of a
      // paragraph) or either line carries structure; a full-width last line means the paragraph runs on.
      : structural(value) || standsAlone(before) || (endsSentence(before) && previous.right < right - 0.5);
    if (newParagraph) text += `\n\n${value}`;
    else if (standsAlone(before) || structural(value)) text += `\n${value}`;
    else if (/[A-Za-z]-$/u.test(before) && /^[a-z]/u.test(value)) text = `${text.slice(0, -1)}${value}`;
    else text += ` ${value}`;
  }
  return text;
}

/** Reads a PDF file into plain text for the Story Wall imports. */
export async function pdfPlainText(bytes: Uint8Array): Promise<string> {
  const { readPdfLines } = await import("./pdf-import");
  const { lines, pages } = await readPdfLines(bytes);
  return linesToText(lines, pages);
}
