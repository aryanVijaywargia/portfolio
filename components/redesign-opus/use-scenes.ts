import { useEffect, useRef, useState } from "react";
import { careerScene } from "./scenes/career";
import { continuaScene } from "./scenes/continua";
import { heroScene } from "./scenes/hero";
import { messageScene } from "./scenes/message";
import { loadImage, photoScene, shadeForText } from "./scenes/photo";
import { brainScene, forexScene, quakeScene } from "./scenes/projects";
import type { Scene } from "./scenes/types";
import type { Run } from "./use-crash-run";

export type SceneId =
  | "hero"
  | "nara"
  | "himalaya"
  | "fuji"
  | "degree"
  | "portrait"
  | "career"
  | "continua"
  | "brain"
  | "quake"
  | "forex"
  | "answer"
  | "message";

/** Photos, with the point to keep in view and where the lens should rest. */
const PHOTOS: Record<string, { anchor: [number, number]; focus: [number, number] }> = {
  nara: { anchor: [0, 0.4], focus: [0.72, 0.5] },
  himalaya: { anchor: [0.5, 0.6], focus: [0.7, 0.5] },
  fuji: { anchor: [0.3, 0.6], focus: [0.72, 0.4] },
  degree: { anchor: [0.7, 0.5], focus: [0.66, 0.4] },
  portrait: { anchor: [0.4, 0.6], focus: [0.7, 0.5] },
};

/** Values the live scenes read on every frame, without re-rendering React. */
export type SceneInputs = { career: number; run: Run; message: string; answer: string };

/** Photos sit to the right of the text, or above it on a phone. */
const besideText = (image: HTMLImageElement, id: string): Scene => {
  const { anchor, focus } = PHOTOS[id];
  const scene = photoScene({ image, anchor, focus });
  return {
    ...scene,
    draw: (frame) => {
      const { context, width, height } = frame;
      const narrow = width < 860;
      const part = narrow
        ? { x: 0, width, height: height * 0.52 }
        : { x: width * 0.36, width: width * 0.64, height };
      scene.draw({ ...frame, width: 0, height: 0 });
      context.fillStyle = frame.light ? "#f6f7f4" : "#090a0c";
      context.fillRect(0, 0, width, height);
      context.save();
      context.translate(part.x, 0);
      context.beginPath();
      context.rect(0, 0, part.width, part.height);
      context.clip();
      scene.draw({ ...frame, width: part.width, height: part.height });
      context.restore();
      shadeForText(frame, 1);
    },
  };
};

/** Builds each scene the first time it is asked for. */
export const useScenes = (inputs: SceneInputs) => {
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const cache = useRef(new Map<SceneId, Promise<Scene>>());
  const [ready, setReady] = useState(false);

  // The name is drawn on the canvas, which cannot wait for a font by itself.
  useEffect(() => {
    document.fonts.load('700 100px "Space Grotesk"').finally(() => setReady(true));
  }, []);

  const build = async (id: SceneId): Promise<Scene> => {
    switch (id) {
      case "hero":
        return heroScene(await loadImage("/redesign/opus/fuji.webp"));
      case "career":
        return careerScene(() => inputsRef.current.career);
      case "continua":
        return continuaScene(() => inputsRef.current.run);
      case "message":
        return messageScene(() => inputsRef.current.message);
      case "answer":
        return messageScene(() => inputsRef.current.answer);
      case "quake":
        return quakeScene();
      case "brain":
        return brainScene();
      case "forex":
        return forexScene();
      default:
        return besideText(await loadImage(`/redesign/opus/${id}.webp`), id);
    }
  };

  const getScene = (id: SceneId) => {
    const existing = cache.current.get(id);
    if (existing) return existing;
    const scene = build(id);
    cache.current.set(id, scene);
    return scene;
  };

  return { ready, getScene };
};
