import { useEffect, useLayoutEffect, useRef } from "react";
import type { StyledChar } from "../lib/pagination";
import { charsOf, toFountain, type Style, type StyleSet } from "../lib/rich-text";
import { registerRichField } from "../lib/story-wall-format";

/**
 * A multi-line text box that shows bold, italic and underline as you type (Story Wall card text and sticky notes).
 * The value is stored exactly like script text: Fountain markers (**bold**, *italic*, _underline_), with line breaks
 * kept as "\n". Ctrl/Cmd+B, I, U and the toolbar's B/I/U toggle the style of the selected words.
 */
const escapeHtml = (value: string) => value.replace(/&/gu, "&amp;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;");
const PLAIN: StyleSet = { bold: false, italic: false, underline: false };

function toHtml(value: string): string {
  const chars = charsOf(value);
  let html = "";
  for (let i = 0; i < chars.length;) {
    const c = chars[i]; let j = i + 1;
    while (j < chars.length && chars[j].bold === c.bold && chars[j].italic === c.italic && chars[j].underline === c.underline) j += 1;
    const run = escapeHtml(chars.slice(i, j).map((item) => item.ch).join(""));
    const classes = [c.bold ? "rt-b" : "", c.italic ? "rt-i" : "", c.underline ? "rt-u" : ""].filter(Boolean).join(" ");
    html += classes ? `<span class="${classes}">${run}</span>` : run;
    i = j;
  }
  // A final line break needs something after it for the caret to sit on the new, empty line.
  return html + (chars.at(-1)?.ch === "\n" || !chars.length ? "<br data-end>" : "");
}

/** Reads the box back into styled characters; line breaks the browser adds as <br> or <div> become "\n". */
function readChars(root: HTMLElement): StyledChar[] {
  const out: StyledChar[] = [];
  const walk = (node: Node, style: StyleSet) => {
    if (node.nodeType === Node.TEXT_NODE) { for (const ch of (node.nodeValue ?? "").replace(/\r/gu, "").replace(/ /gu, " ")) out.push({ ch, ...style }); return; }
    if (!(node instanceof HTMLElement)) return;
    if (node.tagName === "BR") { if (!node.hasAttribute("data-end")) out.push({ ch: "\n", ...style }); return; }
    const tag = node.tagName, cls = node.classList, weight = node.style?.fontWeight;
    const next: StyleSet = {
      bold: style.bold || tag === "B" || tag === "STRONG" || cls.contains("rt-b") || weight === "bold" || Number(weight) >= 600,
      italic: style.italic || tag === "I" || tag === "EM" || cls.contains("rt-i") || node.style?.fontStyle === "italic",
      underline: style.underline || tag === "U" || cls.contains("rt-u") || (node.style?.textDecoration ?? "").includes("underline"),
    };
    if ((tag === "DIV" || tag === "P") && out.length && out[out.length - 1].ch !== "\n") out.push({ ch: "\n", ...PLAIN });
    node.childNodes.forEach((child) => walk(child, next));
  };
  root.childNodes.forEach((child) => walk(child, PLAIN));
  return out;
}

/** Markers never cross a line break, so each line is written on its own. */
export const serialise = (chars: StyledChar[]) => {
  const lines: StyledChar[][] = [[]];
  for (const c of chars) { if (c.ch === "\n") lines.push([]); else lines[lines.length - 1].push(c); }
  return lines.map((line) => toFountain(line)).join("\n");
};

// Caret offsets count characters, with each "\n" (text or <br>) as one.
function offsetIn(root: HTMLElement, container: Node, offset: number): number {
  let count = 0, done = false;
  const visit = (node: Node) => {
    if (done) return;
    if (node === container && node.nodeType === Node.TEXT_NODE) { count += offset; done = true; return; }
    if (node.nodeType === Node.TEXT_NODE) { count += node.nodeValue?.length ?? 0; return; }
    if (node instanceof HTMLElement && node.tagName === "BR") { if (!node.hasAttribute("data-end")) count += 1; return; }
    if (node instanceof HTMLElement && (node.tagName === "DIV" || node.tagName === "P") && node !== root && count > 0) count += 1;
    node.childNodes.forEach((child, i) => { if (node === container && i === offset) done = true; if (!done) visit(child); });
    if (node === container) done = true;
  };
  visit(root);
  return count;
}

function pointAt(root: HTMLElement, target: number): { node: Node; offset: number } {
  let remaining = target;
  const nodes = Array.from(root.childNodes);
  const stack: Node[] = [...nodes].reverse();
  let last: { node: Node; offset: number } = { node: root, offset: 0 };
  while (stack.length) {
    const node = stack.pop()!;
    if (node.nodeType === Node.TEXT_NODE) {
      const length = node.nodeValue?.length ?? 0;
      if (remaining <= length) return { node, offset: remaining };
      remaining -= length; last = { node, offset: length };
    } else if (node instanceof HTMLElement && node.tagName === "BR") {
      if (node.hasAttribute("data-end")) continue;
      const parent = node.parentNode!, index = Array.from(parent.childNodes).indexOf(node as ChildNode);
      if (remaining === 0) return { node: parent, offset: index };
      remaining -= 1; last = { node: parent, offset: index + 1 };
    } else { stack.push(...Array.from(node.childNodes).reverse()); }
  }
  return last;
}

export function RichTextArea({ value, label, placeholder, rows = 4, disabled, autoFocus, onChange, onBlur }: {
  value: string; label: string; placeholder?: string; rows?: number; disabled?: boolean; autoFocus?: boolean;
  onChange(value: string): void; onBlur?(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);

  const selection = (): [number, number] => {
    const root = ref.current, sel = window.getSelection();
    if (!root || !sel || !sel.rangeCount || !root.contains(sel.anchorNode)) { const end = charsOf(value).length; return [end, end]; }
    const range = sel.getRangeAt(0);
    return [offsetIn(root, range.startContainer, range.startOffset), offsetIn(root, range.endContainer, range.endOffset)];
  };
  const select = (start: number, end = start) => {
    const root = ref.current, sel = window.getSelection(); if (!root || !sel) return;
    const a = pointAt(root, start), b = pointAt(root, end), range = document.createRange();
    range.setStart(a.node, a.offset); range.setEnd(b.node, b.offset);
    sel.removeAllRanges(); sel.addRange(range);
  };
  // Changes made here (formatting, Enter, paste) are drawn at once and the caret put back.
  const apply = (chars: StyledChar[], start: number, end = start) => {
    const next = serialise(chars);
    emitted.current = next;
    if (ref.current) { ref.current.innerHTML = toHtml(next); ref.current.classList.toggle("is-empty", !next); }
    onChange(next);
    ref.current?.focus(); select(start, end);
  };
  const replaceSelection = (text: string) => {
    const [start, end] = selection(); const chars = readChars(ref.current!);
    const style = chars[start - 1] ?? PLAIN;
    const inserted = [...text.replace(/\r/gu, "")].map((ch) => ({ ch, bold: style.bold, italic: style.italic, underline: style.underline }));
    apply([...chars.slice(0, start), ...inserted, ...chars.slice(end)], start + inserted.length);
  };
  const toggle = (style: Style) => {
    if (disabled || !ref.current) return;
    const [start, end] = selection(); if (start === end) return;
    const chars = readChars(ref.current);
    const on = !chars.slice(start, end).filter((c) => c.ch.trim()).every((c) => c[style]);
    apply(chars.map((c, i) => i >= start && i < end ? { ...c, [style]: on } : c), start, end);
  };

  // Draw the value when it comes from outside (another card, undo); typing here keeps the browser's own editing.
  useLayoutEffect(() => {
    const root = ref.current; if (!root) return;
    if (emitted.current === value) return;
    emitted.current = value;
    root.innerHTML = toHtml(value); root.classList.toggle("is-empty", !value);
  }, [value]);
  useEffect(() => { const root = ref.current; if (root) return registerRichField(root, toggle); });
  useEffect(() => { if (autoFocus) ref.current?.focus(); }, [autoFocus]);

  return <div ref={ref} className="sw-rich" role="textbox" aria-multiline="true" aria-label={label} data-sw-rich="" data-placeholder={placeholder}
    contentEditable={!disabled} suppressContentEditableWarning tabIndex={disabled ? -1 : 0} style={{ minHeight: `${rows * 1.45 + 1}em` }}
    onInput={() => { const next = serialise(readChars(ref.current!)); emitted.current = next; ref.current!.classList.toggle("is-empty", !next); onChange(next); }}
    onBlur={onBlur}
    onPaste={(event) => { event.preventDefault(); replaceSelection(event.clipboardData.getData("text/plain")); }}
    onDrop={(event) => event.preventDefault()}
    onKeyDown={(event) => {
      if (event.key === "Enter") { event.preventDefault(); replaceSelection("\n"); return; }
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      const style: Style | undefined = key === "b" ? "bold" : key === "i" ? "italic" : key === "u" ? "underline" : undefined;
      if (style) { event.preventDefault(); event.stopPropagation(); toggle(style); }
    }}/>;
}
