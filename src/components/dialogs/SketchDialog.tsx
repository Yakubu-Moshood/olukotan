import { Eraser, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { loadImage } from "../../lib/shots";
import { Modal } from "./Modal";

const W = 640, H = 360;

/** A 16:9 sketch pad for a storyboard frame. Draws over the frame's current picture, if any. */
export function SketchDialog({ title, image, onSave, onClose }: { title: string; image?: string; onSave(dataUrl: string): void; onClose(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<"black" | "red" | "eraser">("black");
  const drawing = useRef<{ x: number; y: number } | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const context = canvas.current?.getContext("2d"); if (!context) return;
    context.fillStyle = "#fff"; context.fillRect(0, 0, W, H);
    if (image) void loadImage(image).then((picture) => context.drawImage(picture, 0, 0, W, H)).catch(() => undefined);
  }, [image]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => { const box = event.currentTarget.getBoundingClientRect(); return { x: (event.clientX - box.left) * (W / box.width), y: (event.clientY - box.top) * (H / box.height) }; };
  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = canvas.current!.getContext("2d")!;
    context.strokeStyle = tool === "eraser" ? "#fff" : tool === "red" ? "#d32f2f" : "#111"; context.lineWidth = tool === "eraser" ? 22 : 3; context.lineCap = "round"; context.lineJoin = "round";
    context.beginPath(); context.moveTo(from.x, from.y); context.lineTo(to.x, to.y); context.stroke();
  };
  const clear = () => { const context = canvas.current!.getContext("2d")!; context.fillStyle = "#fff"; context.fillRect(0, 0, W, H); setDirty(true); };

  return <Modal title={`Sketch ${title}`} eyebrow="Storyboard" onClose={onClose} width={720}
    footer={<><button className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={!dirty} onClick={() => onSave(canvas.current!.toDataURL("image/jpeg", 0.72))}>Save frame</button></>}>
    <div className="sk-tools" role="toolbar" aria-label="Sketch tools">
      <button type="button" className={tool === "black" ? "active" : ""} aria-pressed={tool === "black"} onClick={() => setTool("black")}><Pencil size={15}/> Pencil</button>
      <button type="button" className={tool === "red" ? "active red" : "red"} aria-pressed={tool === "red"} onClick={() => setTool("red")}><Pencil size={15}/> Red (movement)</button>
      <button type="button" className={tool === "eraser" ? "active" : ""} aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}><Eraser size={15}/> Eraser</button>
      <button type="button" onClick={clear}><Trash2 size={15}/> Clear</button>
    </div>
    <canvas ref={canvas} width={W} height={H} className="sk-canvas" aria-label="Sketch area"
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); const p = point(event); drawing.current = p; stroke(p, { x: p.x + 0.1, y: p.y }); setDirty(true); }}
      onPointerMove={(event) => { if (!drawing.current) return; const p = point(event); stroke(drawing.current, p); drawing.current = p; }}
      onPointerUp={() => { drawing.current = null; }} onPointerCancel={() => { drawing.current = null; }}/>
    <p className="hint">Draw with a mouse, pen or finger. Use red for arrows showing camera or actor movement.</p>
  </Modal>;
}
