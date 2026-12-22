import type { World } from "lib/boring/world/world";

type Point = readonly [number, number];

const SCALE = 0.5;
const COLORS = {
  land: "#23262b",
  water: "#2f5d6b",
  green: "#3f4d35",
  road: "#8b8f96",
  main: "#d5d8dc",
  route: "#ffb84d",
  player: "#ffffff",
  ink: "#17181d",
};

const trace = (context: CanvasRenderingContext2D, points: readonly Point[]) => {
  context.beginPath();
  points.forEach(([x, z], index) => (index ? context.lineTo(x, z) : context.moveTo(x, z)));
};

/** The whole city once, from the same data the roads are built from. */
export const drawCityMap = (world: World) => {
  const { bounds, waters, greens } = world.data;
  const canvas = document.createElement("canvas");
  canvas.width = (bounds.maxX - bounds.minX) * SCALE;
  canvas.height = (bounds.maxZ - bounds.minZ) * SCALE;
  const context = canvas.getContext("2d")!;
  context.scale(SCALE, SCALE);
  context.translate(-bounds.minX, -bounds.minZ);
  context.fillStyle = COLORS.land;
  context.fillRect(bounds.minX, bounds.minZ, canvas.width / SCALE, canvas.height / SCALE);
  const fill = (color: string) => (area: { pts: readonly Point[] }) => {
    trace(context, area.pts);
    context.fillStyle = color;
    context.fill();
  };
  greens.forEach(fill(COLORS.green));
  waters.forEach(fill(COLORS.water));
  context.lineCap = "round";
  context.lineJoin = "round";
  world.roads.forEach((road) => {
    trace(context, road.pts);
    context.strokeStyle = road.cls === "primary" ? COLORS.main : COLORS.road;
    context.lineWidth = road.width;
    context.stroke();
  });
  return canvas;
};

export type MinimapView = {
  x: number;
  z: number;
  heading: number;
  yaw: number;
  driving: boolean;
  route: readonly Point[];
  target: Point | null;
};

/** GPS map, turned so that up on the map is up on the screen. */
export const drawMinimap = (
  canvas: HTMLCanvasElement,
  city: HTMLCanvasElement,
  world: World,
  view: MinimapView
) => {
  const context = canvas.getContext("2d")!;
  const { width, height } = canvas;
  const { bounds, landmarks } = world.data;
  const zoom = height / 2 / (view.driving ? 95 : 60);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = COLORS.land;
  context.fillRect(0, 0, width, height);
  context.translate(width / 2, height / 2);
  context.scale(zoom, zoom);
  // World +Z is down on an unturned canvas, so a camera facing +Z needs half a turn.
  context.rotate(view.yaw + Math.PI);
  context.translate(-view.x, -view.z);
  context.drawImage(
    city,
    bounds.minX,
    bounds.minZ,
    bounds.maxX - bounds.minX,
    bounds.maxZ - bounds.minZ
  );
  context.lineJoin = "round";
  if (view.route.length > 1) {
    trace(context, view.route);
    context.strokeStyle = COLORS.ink;
    context.lineWidth = 13 / zoom;
    context.stroke();
    context.strokeStyle = COLORS.route;
    context.lineWidth = 8 / zoom;
    context.stroke();
  }
  landmarks.forEach(({ p, radius }) => {
    if (!radius) return;
    context.beginPath();
    context.rect(p[0] - 5 / zoom, p[1] - 5 / zoom, 10 / zoom, 10 / zoom);
    context.fillStyle = COLORS.main;
    context.fill();
    context.strokeStyle = COLORS.ink;
    context.lineWidth = 3 / zoom;
    context.stroke();
  });
  if (view.target) {
    const dx = view.target[0] - view.x;
    const dz = view.target[1] - view.z;
    // Kept inside the frame, measured along the turned map's own axes.
    const cos = Math.cos(view.yaw + Math.PI);
    const sin = Math.sin(view.yaw + Math.PI);
    const across = Math.abs(dx * cos - dz * sin) * zoom || 1;
    const down = Math.abs(dx * sin + dz * cos) * zoom || 1;
    const pull = Math.min(1, (width / 2 - 16) / across, (height / 2 - 16) / down);
    context.beginPath();
    context.arc(view.x + dx * pull, view.z + dz * pull, 10 / zoom, 0, Math.PI * 2);
    context.fillStyle = COLORS.route;
    context.fill();
    context.strokeStyle = COLORS.ink;
    context.lineWidth = 4 / zoom;
    context.stroke();
  }
  context.translate(view.x, view.z);
  context.rotate(-view.heading);
  context.scale(1 / zoom, 1 / zoom);
  context.beginPath();
  context.moveTo(0, 15);
  context.lineTo(11, -11);
  context.lineTo(0, -5);
  context.lineTo(-11, -11);
  context.closePath();
  context.fillStyle = COLORS.player;
  context.fill();
  context.strokeStyle = COLORS.ink;
  context.lineWidth = 3;
  context.stroke();
};
