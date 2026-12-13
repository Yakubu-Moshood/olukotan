/** Prints one element of the page (A4); the system print dialog also offers Save as PDF. */
export function printNode(node: HTMLElement, pageSize = "A4") {
  const root = document.createElement("div"); root.id = "cs-print-root"; root.append(node.cloneNode(true));
  const style = document.createElement("style");
  style.textContent = `@page { size: ${pageSize}; margin: 10mm } @media print { body > *:not(#cs-print-root) { display: none !important } #cs-print-root { display: block !important } #cs-print-root .cs-page { box-shadow: none; margin: 0; width: auto; min-height: 0; padding: 0 } } #cs-print-root { display: none }`;
  document.head.append(style); document.body.append(root);
  const cleanup = () => { root.remove(); style.remove(); window.removeEventListener("afterprint", cleanup); };
  window.addEventListener("afterprint", cleanup);
  window.print();
  // Some WebViews don't fire afterprint; clean up after the dialog closes.
  setTimeout(cleanup, 60_000);
}
