import { useEffect, useState } from "react";

/** True while a CSS media query matches (e.g. a phone-sized screen). */
export function useMedia(query: string): boolean {
  const read = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(read);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update(); list.addEventListener?.("change", update);
    return () => list.removeEventListener?.("change", update);
  }, [query]);
  return matches;
}

/** Phone layout breakpoint, shared by the editor and its stylesheet. */
export const PHONE_QUERY = "(max-width: 760px)";
