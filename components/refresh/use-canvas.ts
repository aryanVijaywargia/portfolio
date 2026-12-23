import { useReducedMotion } from "framer-motion";
import { useTheme } from "next-themes";
import { RefObject, useEffect, useRef } from "react";

export type Pointer = { x: number; y: number; inside: boolean; speed: number };

export type Frame = {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  pointer: Pointer;
  /** Milliseconds since the canvas appeared. */
  time: number;
  /** The reader asked for less motion, so this is the only frame they get. */
  calm: boolean;
  /** Resolves a v2 colour token, such as "--v2-accent". */
  color: (token: string, alpha?: number) => string;
};

/** Runs `draw` at the display's pace while the canvas is on screen. */
export const useCanvas = (
  ref: RefObject<HTMLCanvasElement | null>,
  draw: (frame: Frame) => void
) => {
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const calm = useReducedMotion();
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const context = canvas.getContext("2d")!;
    const style = getComputedStyle(canvas);
    const pointer: Pointer = { x: 0, y: 0, inside: false, speed: 0 };
    const tokens = new Map<string, string>();
    const start = performance.now();
    let request = 0;
    let size = { width: 0, height: 0 };

    const color = (token: string, alpha = 1) => {
      if (!tokens.has(token)) {
        const channels = style.getPropertyValue(token).split("/")[0].trim();
        tokens.set(token, channels);
      }
      return `rgb(${tokens.get(token)} / ${alpha})`;
    };

    const tick = () => {
      context.clearRect(0, 0, size.width, size.height);
      context.font = `14px ${style.fontFamily}`;
      drawRef.current({
        context,
        ...size,
        pointer,
        color,
        time: performance.now() - start,
        calm: Boolean(calm),
      });
      pointer.speed *= 0.9;
      // Without motion there is one still frame, redrawn only when touched.
      if (!calm) request = requestAnimationFrame(tick);
    };

    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = event.clientX - box.left;
      const y = event.clientY - box.top;
      if (pointer.inside) pointer.speed += Math.hypot(x - pointer.x, y - pointer.y);
      Object.assign(pointer, { x, y, inside: true });
      if (calm) tick();
    };
    const leave = () => {
      pointer.inside = false;
    };

    const resize = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      size = { width: canvas.clientWidth, height: canvas.clientHeight };
      canvas.width = size.width * ratio;
      canvas.height = size.height * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (calm) tick();
    });
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (entry.isIntersecting) request = requestAnimationFrame(tick);
    });

    resize.observe(canvas);
    visibility.observe(canvas);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(request);
      resize.disconnect();
      visibility.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
    };
  }, [ref, calm, resolvedTheme]);
};
