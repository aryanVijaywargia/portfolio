import { isNarrow, paper } from "./types";
import type { Scene, SceneFrame } from "./types";

type PhotoOptions = {
  image: HTMLImageElement;
  /** The point that must stay in view when the photo is cropped, 0 to 1. */
  anchor: [number, number];
  focus?: [number, number];
  /** Lifts photos that turn to mud when drawn as characters. */
  brightness?: number;
  overlay?: (frame: SceneFrame) => void;
};

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load ${src}`));
    image.src = src;
  });

/** Fades the side of the screen that carries the text back to the page colour. */
export const shadeForText = ({ context, width, height, light }: SceneFrame, amount = 0.94) => {
  const clear = light ? "rgba(246,247,244,0)" : "rgba(9,10,12,0)";
  const solid = light ? `rgba(246,247,244,${amount})` : `rgba(9,10,12,${amount})`;
  const gradient = isNarrow(width)
    ? context.createLinearGradient(0, height * 0.3, 0, height * 0.56)
    : context.createLinearGradient(width * 0.62, 0, width * 0.36, 0);
  gradient.addColorStop(0, clear);
  gradient.addColorStop(1, solid);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
};

export const photoScene = ({
  image,
  anchor,
  focus,
  brightness = 1,
  overlay,
}: PhotoOptions): Scene => ({
  focus,
  draw: (frame) => {
    const { context, width, height, light } = frame;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawn = { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
    context.fillStyle = paper(light);
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = "high";
    context.filter = `brightness(${brightness})`;
    context.drawImage(
      image,
      (width - drawn.width) * anchor[0],
      (height - drawn.height) * anchor[1],
      drawn.width,
      drawn.height
    );
    context.filter = "none";
    overlay?.(frame);
  },
});
