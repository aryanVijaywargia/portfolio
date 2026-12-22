export const MAX_SHOCKS = 5;

export const VERTEX_SHADER = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }
`;

export const FRAGMENT_SHADER = `
precision highp float;

uniform sampler2D uAtlas;
uniform sampler2D uFull;
uniform sampler2D uSmall;
uniform sampler2D uPrevious;
uniform vec2 uSize;
uniform vec2 uCell;
uniform vec3 uLens;
uniform vec3 uShocks[${MAX_SHOCKS}];
uniform float uRatio;
uniform float uTime;
uniform float uProgress;
uniform float uLight;

const float LEVELS = 32.0;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 pixel = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  vec2 cell = floor(pixel / uCell);
  vec2 inCell = fract(pixel / uCell);
  vec2 center = (cell + 0.5) * uCell;
  float seed = hash(cell);

  // Each click sends out a ring that pushes the picture ahead of it.
  vec2 push = vec2(0.0);
  float flash = 0.0;
  for (int i = 0; i < ${MAX_SHOCKS}; i++) {
    vec3 shock = uShocks[i];
    if (shock.z < 0.0) continue;
    vec2 away = center - shock.xy;
    float distance = length(away) + 0.001;
    float ring = exp(-pow((distance - shock.z * 820.0) / 70.0, 2.0)) * exp(-shock.z * 1.7);
    push += away / distance * ring * 60.0;
    flash += ring;
  }

  vec2 grid = ceil(uSize / uCell);
  vec2 from = (center - push) / uCell / grid;
  vec3 color = texture2D(uSmall, from).rgb;

  // Cells switch to the new scene in a ragged sweep, scrambling as they go.
  float turn = clamp((uProgress * 1.5 - seed * 0.28 - (cell.x / grid.x) * 0.22) * 4.0, 0.0, 1.0);
  color = mix(texture2D(uPrevious, from).rgb, color, step(0.5, turn));
  float scramble = 1.0 - abs(turn * 2.0 - 1.0);

  float brightness = dot(color, vec3(0.299, 0.587, 0.114));
  // On white, a bright saturated colour still has to read as ink.
  float darkest = min(color.r, min(color.g, color.b));
  float ink = mix(brightness, 1.0 - mix(brightness, darkest, 0.65), uLight);
  // The page colour itself stays blank, so text on it has nothing to compete with.
  ink = max(0.0, pow(ink, 0.82) - 0.085) / 0.915;
  float flicker = hash(cell + floor(uTime * 5.0 + seed * 40.0));
  ink += (flicker - 0.5) * 0.1 * step(0.02, ink);
  ink += flash * 0.7 + scramble * (flicker - 0.15) * 0.9;
  float level = floor(clamp(ink, 0.0, 0.999) * LEVELS);
  float glyph = texture2D(uAtlas, vec2((level + clamp(inCell.x, 0.04, 0.96)) / LEVELS, inCell.y)).r;

  vec3 paper = mix(vec3(0.035, 0.039, 0.047), vec3(0.965, 0.969, 0.957), uLight);
  vec3 lit = color / max(max(color.r, max(color.g, color.b)), 0.001);
  vec3 tint = mix(mix(color, lit, 0.55) * 1.12, color * 0.72, uLight);
  tint = mix(tint, mix(vec3(1.0), vec3(0.0), uLight), clamp(flash * 0.8, 0.0, 1.0));
  vec3 ground = mix(paper, color, mix(0.3, 0.24, uLight));
  vec3 result = mix(ground, tint, glyph);

  // Inside the lens the characters give way to the picture they were made from.
  float reach = distance(center, uLens.xy) + (seed - 0.5) * 46.0;
  float inside = step(reach, uLens.z) * step(1.0, uLens.z) * step(0.999, uProgress);
  vec3 picture = texture2D(uFull, pixel / uSize).rgb;
  result = mix(result, picture, inside);

  gl_FragColor = vec4(result, 1.0);
}
`;
