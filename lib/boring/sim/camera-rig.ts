import { angleDelta } from "lib/boring/world/geometry";

export type CameraTarget = {
  x: number;
  z: number;
  heading: number;
  speed: number;
  driving: boolean;
};

export type CameraPose = {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
};

const DEGREES = Math.PI / 180;
const STEP = Math.PI / 4;
const HALF_LIFE = 0.14;
const CALM_HALF_LIFE = 0.28;
const BASE_FOV = 38;
/** Speed at which look-ahead, pull-back and field of view reach their full amount. */
const FULL_SPEED = 25;
const ZOOM_LEVELS = [0.7, 0.84, 1, 1.2, 1.42];
const ROTATION_HOLD = 3.5;

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const settle = (dt: number, halfLife: number) => 1 - Math.pow(2, -dt / halfLife);

/** Angled overhead follow camera. Every blend is exponential in time, never per frame. */
export class CameraRig {
  yaw = 0;
  private reducedMotion: boolean;
  private focusX = 0;
  private focusZ = 0;
  private goalX = 0;
  private goalZ = 0;
  private heading = 0;
  /** Yaw before the player's own rotation is added. */
  private base = 0;
  private offset = 0;
  private offsetTarget = 0;
  private sinceRotation = Infinity;
  private running = 0;
  private driving = 0;
  private wasDriving = false;
  private pace = 0;
  private zoomIndex = 2;
  private zoomLevel = 1;
  private ready = false;
  private readonly pose: CameraPose = {
    position: [0, 0, 0],
    lookAt: [0, 0, 0],
    fov: BASE_FOV,
  };

  constructor(options: { reducedMotion: boolean }) {
    this.reducedMotion = options.reducedMotion;
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
  }

  /** 1 turns the view 45° to the right, -1 to the left. */
  rotate(direction: -1 | 1) {
    this.offsetTarget -= direction * STEP;
    this.sinceRotation = 0;
  }

  /** 1 moves in, -1 moves out. */
  zoom(direction: -1 | 1) {
    this.zoomIndex = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, this.zoomIndex - direction));
  }

  /** Cuts straight to the target, looking the way it faces. */
  snap(target: CameraTarget) {
    this.base = target.heading;
    this.offset = 0;
    this.offsetTarget = 0;
    this.yaw = target.heading;
    this.heading = target.heading;
    this.driving = target.driving ? 1 : 0;
    this.wasDriving = target.driving;
    this.pace = clamp01(Math.abs(target.speed) / FULL_SPEED);
    this.zoomLevel = ZOOM_LEVELS[this.zoomIndex];
    this.running = 0;
    this.aim(target);
    this.focusX = this.goalX;
    this.focusZ = this.goalZ;
    this.ready = true;
  }

  /** The returned object is reused by the next call. */
  update(dt: number, target: CameraTarget): CameraPose {
    if (!this.ready) this.snap(target);
    if (dt > 0) {
      const calm = this.reducedMotion;
      this.turn(dt, target);
      const pace = target.driving ? clamp01(Math.abs(target.speed) / FULL_SPEED) : 0;
      this.pace += (pace - this.pace) * settle(dt, calm ? 0.7 : 0.35);
      this.driving += (Number(target.driving) - this.driving) * settle(dt, calm ? 0.5 : 0.3);
      this.zoomLevel += (ZOOM_LEVELS[this.zoomIndex] - this.zoomLevel) * settle(dt, 0.14);
      this.follow(dt, target);
    }
    return this.place();
  }

  private get lag() {
    return (this.reducedMotion ? CALM_HALF_LIFE : HALF_LIFE) / Math.LN2;
  }

  /** Look-ahead point, led by the follow lag so that the lead on screen is the one intended. */
  private aim(target: CameraTarget) {
    const { speed, heading } = target;
    const lead = target.driving
      ? Math.max(0, speed < 0 ? 4 + speed : 4 + 3 * clamp01(speed / FULL_SPEED))
      : 0.8 + 0.3 * speed;
    const ahead = lead + speed * this.lag;
    this.goalX = target.x + Math.sin(heading) * ahead;
    this.goalZ = target.z + Math.cos(heading) * ahead;
  }

  /** Exact exponential follow of a goal moving evenly through the frame. */
  private follow(dt: number, target: CameraTarget) {
    const fromX = this.goalX;
    const fromZ = this.goalZ;
    this.aim(target);
    const { lag } = this;
    const fade = Math.exp(-dt / lag);
    const trailX = ((this.goalX - fromX) / dt) * lag;
    const trailZ = ((this.goalZ - fromZ) / dt) * lag;
    this.focusX = this.goalX - trailX + (this.focusX - fromX + trailX) * fade;
    this.focusZ = this.goalZ - trailZ + (this.focusZ - fromZ + trailZ) * fade;
  }

  private turn(dt: number, target: CameraTarget) {
    // Aim at the middle of this frame's turn, which keeps the result alike at any frame rate.
    const heading = this.heading + angleDelta(this.heading, target.heading) / 2;
    this.heading = target.heading;
    this.sinceRotation += dt;
    if (target.driving !== this.wasDriving) {
      // Keep the current view across boarding and leaving.
      this.base += this.offset;
      this.offsetTarget -= this.offset;
      this.offset = 0;
      this.wasDriving = target.driving;
    }
    const delta = angleDelta(this.base, heading);
    if (target.driving) {
      this.running = 0;
      const speed = Math.max(0, target.speed);
      const rate = speed < 0.4 ? 0 : 0.5 + 2.7 * clamp01(speed / 12);
      this.base += delta * (1 - Math.exp(-rate * (this.reducedMotion ? 0.6 : 1) * dt));
      if (this.sinceRotation > ROTATION_HOLD) this.offsetTarget *= Math.pow(2, -dt / 0.6);
    } else {
      this.running = target.speed > 4 ? this.running + dt : 0;
      const view = angleDelta(this.yaw, heading);
      const drifting = this.running > 1.5 && this.sinceRotation > ROTATION_HOLD;
      // Running sideways or towards the camera must not set it spinning.
      if (drifting && !this.reducedMotion && Math.abs(view) < 1.2) {
        this.base += view * (1 - Math.exp(-0.2 * dt));
      }
    }
    const quick = settle(dt, this.reducedMotion ? 0.25 : 0.11);
    this.offset += (this.offsetTarget - this.offset) * quick;
    this.yaw = this.base + this.offset;
  }

  private place() {
    const { pose } = this;
    const kick = this.reducedMotion ? 0 : this.pace;
    const distance = (24 + 10 * this.driving + 5 * kick) * this.zoomLevel;
    const pitch = (56 - 2 * this.driving - 1.5 * kick) * DEGREES;
    const back = Math.cos(pitch) * distance;
    pose.lookAt[0] = this.focusX;
    pose.lookAt[1] = 0.8;
    pose.lookAt[2] = this.focusZ;
    pose.position[0] = this.focusX - Math.sin(this.yaw) * back;
    pose.position[1] = 0.8 + Math.sin(pitch) * distance;
    pose.position[2] = this.focusZ - Math.cos(this.yaw) * back;
    pose.fov = BASE_FOV + 3 * kick;
    return pose;
  }
}
