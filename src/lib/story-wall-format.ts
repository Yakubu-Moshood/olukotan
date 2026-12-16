import { toggleMarkers, type Style } from "./rich-text";

/**
 * Bold / italic / underline for Story Wall text boxes (card description, card notes, sticky notes). Those boxes are
 * plain textareas marked `data-sw-rich`; formatting is stored as the same Fountain markers the script uses
 * (**bold**, *italic*, _underline_) and shown formatted on the cards.
 *
 * The toolbar's B/I/U and Format → Font act on the Story Wall box you were last typing in, unless you have clicked
 * into the script since.
 */
let lastField: HTMLTextAreaElement | null = null;
let listening = false;

function listen() {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener("focusin", (event) => {
    const target = event.target as HTMLElement | null;
    if (target instanceof HTMLTextAreaElement && target.dataset.swRich !== undefined) lastField = target;
    else if (target && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "INPUT")) lastField = null;
  });
}
listen();

/** Applies the style to a Story Wall text box, as if typed, so the box's own change and save handlers run. */
export function formatField(field: HTMLTextAreaElement, style: Style) {
  const { text, start, end } = toggleMarkers(field.value, field.selectionStart, field.selectionEnd, style);
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
  field.setSelectionRange(start, end);
}

/** Formats the Story Wall box in use; false when none is (the script editor handles the command instead). */
export function formatStoryWallField(style: Style): boolean {
  const active = document.activeElement;
  const field = active instanceof HTMLTextAreaElement && active.dataset.swRich !== undefined ? active : lastField?.isConnected && !lastField.disabled ? lastField : null;
  if (!field) return false;
  formatField(field, style);
  return true;
}

/** Ctrl/Cmd+B, I, U inside a Story Wall text box. */
export function onFormatKey(event: React.KeyboardEvent<HTMLTextAreaElement>) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
  const key = event.key.toLowerCase();
  const style: Style | undefined = key === "b" ? "bold" : key === "i" ? "italic" : key === "u" ? "underline" : undefined;
  if (!style) return;
  event.preventDefault(); event.stopPropagation();
  formatField(event.currentTarget, style);
}
