import { RefObject, useCallback, useEffect, useRef } from "react";
import type { GlyphField } from "./glyph-field";
import type { Scene } from "./scenes/types";

/** Mounts the character field on a canvas and keeps it fed with input. */
export const useGlyphField = (canvasRef: RefObject<HTMLCanvasElement>, light: boolean) => {
  const fieldRef = useRef<GlyphField | null>(null);
  const sceneRef = useRef<Scene | null>(null);
  const lightRef = useRef(light);

  useEffect(() => {
    lightRef.current = light;
    fieldRef.current?.setLight(light);
  }, [light]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let cancelled = false;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const move = (event: PointerEvent) =>
      fieldRef.current?.movePointer(event.clientX, event.clientY);
    const press = (event: PointerEvent) => fieldRef.current?.shock(event.clientX, event.clientY);
    // Phones resize the window whenever the address bar moves; only width matters there.
    let width = window.innerWidth;
    const resize = () => {
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && window.innerWidth === width) return;
      width = window.innerWidth;
      fieldRef.current?.resize();
    };

    import("./glyph-field")
      .then(({ GlyphField: Field }) => {
        if (cancelled) return;
        const field = new Field(canvas, calm);
        fieldRef.current = field;
        field.setLight(lightRef.current);
        if (sceneRef.current) field.setScene(sceneRef.current);
      })
      // Without WebGL the page still reads as text on a plain ground.
      .catch(() => undefined);

    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerdown", press, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      cancelled = true;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", press);
      window.removeEventListener("resize", resize);
      fieldRef.current?.dispose();
      fieldRef.current = null;
    };
  }, [canvasRef]);

  const show = useCallback((scene: Scene) => {
    sceneRef.current = scene;
    fieldRef.current?.setScene(scene);
  }, []);

  const shock = useCallback((x: number, y: number) => fieldRef.current?.shock(x, y), []);

  return { show, shock };
};
