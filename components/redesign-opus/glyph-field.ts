import { FRAGMENT_SHADER, MAX_SHOCKS, VERTEX_SHADER } from "./glyph-shaders";
import type { Scene, SceneFrame } from "./scenes/types";

const GLYPHS = " .'`,:;-~=+*<>!?/|()[]{}i1lrcvxzuoaesntfkhbdpqwmCOXZUJAEKHNBDRQWMG08&%$#@";
const ATLAS_LEVELS = 32;
/** Live scenes are drawn at a fraction of the screen, since each cell shows one colour. */
const LIVE_SCALE = 0.5;
const TRANSITION_SECONDS = 1.1;
const SHOCK_SECONDS = 2.2;
/** Without a pointer to follow, the lens drifts by itself after this long. */
const IDLE_SECONDS = 4;

type Layer = {
  scene: Scene | null;
  full: HTMLCanvasElement;
  small: HTMLCanvasElement;
  fullTexture: WebGLTexture;
  smallTexture: WebGLTexture;
  startedAt: number;
};

type Shock = { x: number; y: number; at: number };

const ease = (value: number) => value * value * (3 - 2 * value);

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Shader failed to compile");
  }
  return shader;
};

/**
 * Draws a scene as a grid of coloured characters, filling its canvas.
 *
 * Each scene paints an ordinary picture on a 2D canvas. The shader reads that
 * picture once per cell to choose a character and a colour, and shows the
 * picture itself inside the lens that follows the pointer.
 */
export class GlyphField {
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private readonly atlas: WebGLTexture;
  private current: Layer;
  private previous: Layer;
  private shocks: Shock[] = [];
  private frame = 0;
  private lastPaint = 0;
  private transitionAt = -Infinity;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, movedAt: -Infinity, radius: 0 };
  private width = 1;
  private height = 1;
  private ratio = 1;
  private cell = { width: 9, height: 15 };
  private light = false;
  private disposed = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly calm: boolean) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) throw new Error("WebGL is not available");
    this.gl = gl;

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(program);
    gl.useProgram(program);
    this.program = program;

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, "position");
    gl.vertexAttribPointer(gl.getAttribLocation(program, "position"), 2, gl.FLOAT, false, 0, 0);

    this.atlas = this.createTexture();
    this.current = this.createLayer();
    this.previous = this.createLayer();
    this.resize();
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.start();
  }

  setScene(scene: Scene) {
    if (this.current.scene === scene) return;
    const outgoing = this.current;
    this.current = this.previous;
    this.previous = outgoing;
    this.current.scene = scene;
    this.current.startedAt = this.now();
    this.transitionAt = outgoing.scene ? this.now() : -Infinity;
    this.paint(this.current);
    this.refresh();
  }

  /** Redraws the picture of the current scene, for when its inputs change. */
  invalidate() {
    this.paint(this.current);
    this.refresh();
  }

  setLight(light: boolean) {
    this.light = light;
    this.paint(this.current);
    this.paint(this.previous);
    this.refresh();
  }

  movePointer(x: number, y: number) {
    const { pointer } = this;
    if (this.now() - pointer.movedAt > IDLE_SECONDS) Object.assign(pointer, { x, y });
    pointer.tx = x;
    pointer.ty = y;
    pointer.movedAt = this.now();
    this.refresh();
  }

  shock(x: number, y: number) {
    if (this.calm) return;
    this.shocks = [...this.shocks.slice(1 - MAX_SHOCKS), { x, y, at: this.now() }];
  }

  resize() {
    const { gl, canvas } = this;
    this.width = canvas.clientWidth || window.innerWidth;
    this.height = canvas.clientHeight || window.innerHeight;
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(this.width * this.ratio);
    canvas.height = Math.round(this.height * this.ratio);
    const cellWidth = this.width < 700 ? 6 : Math.max(8, Math.min(11, this.width / 180));
    this.cell = { width: cellWidth, height: Math.round(cellWidth * 1.6) };
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.buildAtlas();
    this.paint(this.current);
    this.paint(this.previous);
    this.refresh();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener("visibilitychange", this.handleVisibility);
  }

  private readonly handleVisibility = () => {
    cancelAnimationFrame(this.frame);
    if (!document.hidden) this.start();
  };

  private start() {
    if (this.calm) this.refresh();
    else this.frame = requestAnimationFrame(this.loop);
  }

  private readonly loop = () => {
    if (this.disposed) return;
    this.render();
    this.frame = requestAnimationFrame(this.loop);
  };

  /** In calm mode there is no loop, so a change draws a single frame. */
  private refresh() {
    if (this.calm && !this.disposed) this.render();
  }

  private now() {
    return performance.now() / 1000;
  }

  private createTexture() {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  }

  private createLayer(): Layer {
    return {
      scene: null,
      full: document.createElement("canvas"),
      small: document.createElement("canvas"),
      fullTexture: this.createTexture(),
      smallTexture: this.createTexture(),
      startedAt: 0,
    };
  }

  private upload(texture: WebGLTexture, source: HTMLCanvasElement) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  }

  private paint(layer: Layer) {
    const { scene, full, small } = layer;
    if (!scene) return;
    const scale = scene.live ? LIVE_SCALE : this.ratio;
    const width = Math.round(this.width * scale);
    const height = Math.round(this.height * scale);
    if (full.width !== width || full.height !== height) {
      full.width = width;
      full.height = height;
    }

    const context = full.getContext("2d")!;
    const now = this.now();
    const frame: SceneFrame = {
      context,
      width: this.width,
      height: this.height,
      time: this.calm ? 6 : now - layer.startedAt,
      light: this.light,
      pointer: this.pointer,
      cell: this.cell,
    };
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = "source-over";
    scene.draw(frame);

    small.width = Math.ceil(this.width / this.cell.width);
    small.height = Math.ceil(this.height / this.cell.height);
    const smallContext = small.getContext("2d")!;
    smallContext.imageSmoothingQuality = "high";
    // The grid overhangs the right and bottom edges, so scale by whole cells.
    smallContext.drawImage(
      full,
      0,
      0,
      this.width / this.cell.width,
      this.height / this.cell.height
    );
    this.upload(layer.fullTexture, full);
    this.upload(layer.smallTexture, small);
  }

  /** Renders the characters once, sorted from the lightest to the heaviest. */
  private buildAtlas() {
    const width = Math.round(this.cell.width * this.ratio);
    const height = Math.round(this.cell.height * this.ratio);
    const canvas = document.createElement("canvas");
    canvas.width = width * GLYPHS.length;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.font = `700 ${
      height * 0.86
    }px ui-monospace, Menlo, Consolas, "Liberation Mono", monospace`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff";

    const weights = Array.from(GLYPHS, (glyph, index) => {
      context.fillText(glyph, (index + 0.5) * width, height * 0.52, width * 1.1);
      const { data } = context.getImageData(index * width, 0, width, height);
      let ink = 0;
      for (let offset = 0; offset < data.length; offset += 4) ink += data[offset];
      return { index, ink };
    }).sort((a, b) => a.ink - b.ink);

    const atlas = document.createElement("canvas");
    atlas.width = width * ATLAS_LEVELS;
    atlas.height = height;
    const atlasContext = atlas.getContext("2d")!;
    const heaviest = weights[weights.length - 1].ink;
    for (let level = 0; level < ATLAS_LEVELS; level += 1) {
      const wanted = (level / (ATLAS_LEVELS - 1)) * heaviest;
      const { index } = weights.reduce((best, item) =>
        Math.abs(item.ink - wanted) < Math.abs(best.ink - wanted) ? item : best
      );
      atlasContext.drawImage(
        canvas,
        index * width,
        0,
        width,
        height,
        level * width,
        0,
        width,
        height
      );
    }
    this.upload(this.atlas, atlas);
  }

  private uniform(name: string) {
    if (!this.uniforms.has(name)) {
      this.uniforms.set(name, this.gl.getUniformLocation(this.program, name));
    }
    return this.uniforms.get(name)!;
  }

  private bind(name: string, texture: WebGLTexture, unit: number) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.uniform(name), unit);
  }

  private updatePointer(now: number) {
    const { pointer } = this;
    const idle = now - pointer.movedAt;
    if (idle > IDLE_SECONDS && !this.calm) {
      const [x, y] = this.current.scene?.focus ?? [0.5, 0.5];
      pointer.tx = this.width * (x + Math.sin(now * 0.5) * 0.09);
      pointer.ty = this.height * (y + Math.cos(now * 0.37) * 0.08);
    }
    const follow = this.calm ? 1 : idle > IDLE_SECONDS ? 0.03 : 0.2;
    pointer.x += (pointer.tx - pointer.x) * follow;
    pointer.y += (pointer.ty - pointer.y) * follow;
    const size = Math.min(this.width, this.height) * 0.17;
    const radius = this.current.scene?.lens === false ? 0 : size;
    pointer.radius += (radius - pointer.radius) * (this.calm ? 1 : 0.08);
  }

  private render() {
    const { gl, ratio, pointer, cell } = this;
    if (!this.current.scene) return;
    const now = this.now();
    this.updatePointer(now);

    const progress = this.calm ? 1 : Math.min((now - this.transitionAt) / TRANSITION_SECONDS, 1);
    // Live pictures change at 30 fps, which is plenty for characters.
    if (this.current.scene.live && !this.calm && now - this.lastPaint > 1 / 31) {
      this.lastPaint = now;
      this.paint(this.current);
    }

    this.bind("uAtlas", this.atlas, 0);
    this.bind("uFull", this.current.fullTexture, 1);
    this.bind("uSmall", this.current.smallTexture, 2);
    this.bind("uPrevious", this.previous.smallTexture, 3);
    gl.uniform2f(this.uniform("uSize"), this.width, this.height);
    gl.uniform2f(this.uniform("uCell"), cell.width, cell.height);
    gl.uniform1f(this.uniform("uRatio"), ratio);
    gl.uniform1f(this.uniform("uTime"), this.calm ? 0 : now % 1000);
    gl.uniform1f(this.uniform("uProgress"), ease(progress));
    gl.uniform1f(this.uniform("uLight"), this.light ? 1 : 0);
    gl.uniform3f(this.uniform("uLens"), pointer.x, pointer.y, pointer.radius);

    const shocks = new Float32Array(MAX_SHOCKS * 3).fill(-1);
    this.shocks = this.shocks.filter((shock) => now - shock.at < SHOCK_SECONDS);
    this.shocks.forEach((shock, index) =>
      shocks.set([shock.x, shock.y, now - shock.at], index * 3)
    );
    gl.uniform3fv(this.uniform("uShocks[0]"), shocks);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
