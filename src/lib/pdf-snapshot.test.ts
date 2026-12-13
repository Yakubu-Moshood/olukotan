// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { deliverPdf } from "./pdf-snapshot";

const media = (matches: boolean) => vi.fn(() => ({ matches, addEventListener() {}, removeEventListener() {} }));
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("delivering a PDF", () => {
  it("opens the share sheet on a phone", async () => {
    vi.stubGlobal("matchMedia", media(true)); window.matchMedia = media(true) as unknown as typeof window.matchMedia;
    const share = vi.fn(async () => undefined);
    Object.assign(navigator, { canShare: () => true, share });
    const save = vi.fn(async () => "x");
    expect(await deliverPdf(new Uint8Array([37, 80]), "Call Sheet.pdf", "Call sheet", save)).toBe("shared");
    expect((share.mock.calls[0] as unknown as [ShareData])[0].files![0].name).toBe("Call Sheet.pdf");
    expect(save).not.toHaveBeenCalled();
  });

  it("saves the file on a computer, and when the phone can't share files", async () => {
    window.matchMedia = media(false) as unknown as typeof window.matchMedia;
    const save = vi.fn(async () => "C:/Scripts/Call Sheet.pdf");
    expect(await deliverPdf(new Uint8Array([1]), "Call Sheet.pdf", "t", save)).toBe("saved");
    window.matchMedia = media(true) as unknown as typeof window.matchMedia;
    Object.assign(navigator, { canShare: () => false });
    expect(await deliverPdf(new Uint8Array([1]), "Call Sheet.pdf", "t", save)).toBe("saved");
    expect(save).toHaveBeenCalledTimes(2);
  });
});
