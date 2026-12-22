import type { CameraPose, CameraShot, Vec3 } from "lib/boring/contract";
import { angleDelta } from "lib/boring/world/geometry";
import type { World } from "lib/boring/world/world";

export type CameraTarget = {
  x: number;
  z: number;
  heading: number;
  speed: number;
  driving: boolean;
};

const DEGREES = Math.PI / 180;

type Framing = {
  distance: number;
  pivot: number;
  shoulder: number;
  fov: number;
  /** Field of view at `fast` m/s; it starts to open at `slow`. */
  fastFov: number;
  slow: number;
  fast: number;
  /** Radians above the horizon: lowest, resting and highest. */
  pitch: [low: number, rest: number, high: number];
  /** Pressed closer than `hidden` the player is gone, beyond `shown` fully there. */
  hidden: number;
  shown: number;
  /** How far the view tips up when something solid is right behind. */
  lift: number;
};

const ON_FOOT: Framing = {
  distance: 3.6,
  pivot: 1.55,
  shoulder: 0.45,
  fov: 58,
  fastFov: 64,
  slow: 5.5,
  fast: 9,
  pitch: [-15 * DEGREES, 10 * DEGREES, 50 * DEGREES],
  hidden: 0.5,
  shown: 1.1,
  lift: 22 * DEGREES,
};

const DRIVING: Framing = {
  distance: 6.5,
  pivot: 1.7,
  shoulder: 0,
  fov: 60,
  fastFov: 70,
  slow: 4,
  fast: 24,
  pitch: [-5 * DEGREES, 9 * DEGREES, 35 * DEGREES],
  hidden: 1.4,
  shown: 2.6,
  lift: 34 * DEGREES,
};

const FOLLOW_HALF_LIFE = 0.06;
const HEADING_HALF_LIFE = 0.25;
const EASE_OUT_HALF_LIFE = 0.08;
/** Seconds after the last look before the view goes back to resting. */
const FOOT_IDLE = 2.5;
const DRIVE_IDLE = 1.5;
/** Fastest turn back behind someone running at an angle to the view, in rad/s. */
const RECENTRE = 0.9;
/** Kept between the camera and any wall. */
const WALL_GAP = 0.2;
/** A jump this long is a teleport, not a movement. */
const TELEPORT = 6;
/** Seconds to go from the end of a scripted shot to behind the player. */
const LANDING = 0.9;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const clamp01 = (value: number) => clamp(value, 0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const settle = (dt: number, halfLife: number) => 1 - Math.pow(2, -dt / halfLife);
const ease = (t: number) => t * t * (3 - 2 * t);

/** Third-person orbit camera. Every blend is exponential in time, never per frame. */
export class CameraRig {
  /** Where the view points, for camera-relative walking. */
  yaw = 0;
  /** Holding this shows what is behind the vehicle. */
  lookBack = false;
  private readonly world: World;
  private reducedMotion: boolean;
  /** Yaw of the view without the free look of a driver. */
  private behind = 0;
  private glance = 0;
  private pitch = ON_FOOT.pitch[1];
  private lift = 0;
  private sinceLook = Infinity;
  private driving = 0;
  private wasDriving = false;
  private fov = ON_FOOT.fov;
  private extent = ON_FOOT.distance;
  private focusX = 0;
  private focusZ = 0;
  private goalX = 0;
  private goalZ = 0;
  private ready = false;
  private shot: CameraShot | null = null;
  private shotTime = 0;
  /** 1 on the scripted shot, 0 behind the player. */
  private scripted = 0;
  private readonly shotPosition: Vec3 = [0, 0, 0];
  private readonly shotLookAt: Vec3 = [0, 0, 0];
  private readonly head: Vec3 = [0, 0, 0];
  private readonly pivot: Vec3 = [0, 0, 0];
  private readonly eye: Vec3 = [0, 0, 0];
  private readonly pose: CameraPose = {
    position: [0, 0, 0],
    lookAt: [0, 0, 0],
    fov: ON_FOOT.fov,
    playerFade: 1,
  };

  constructor(options: { world: World; reducedMotion: boolean }) {
    this.world = options.world;
    this.reducedMotion = options.reducedMotion;
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value;
  }

  /** Turns the view, in radians: `dx` to the right, `dy` downwards. */
  look(dx: number, dy: number) {
    if (this.wasDriving) this.glance = angleDelta(0, this.glance - dx);
    else this.behind = angleDelta(0, this.behind - dx);
    const [low, , high] = this.framing.pitch;
    this.pitch = clamp(this.pitch + dy, low, high);
    this.sinceLook = 0;
  }

  /**
   * Plays a scripted move and then lands behind the player. While a shot is playing another one
   * replaces it, and null lands at once.
   */
  cut(shot: CameraShot | null) {
    if (shot) {
      this.shot = shot;
      this.shotTime = 0;
      this.scripted = 1;
    } else if (this.shot) {
      this.shotTime = this.shot.seconds;
    }
  }

  /** A scripted shot is playing or landing, which hides the HUD. */
  get cutting() {
    return this.shot !== null;
  }

  /** Straight to behind the target, dropping any free look. */
  snap(target: CameraTarget) {
    this.behind = target.heading;
    this.glance = 0;
    this.yaw = target.heading;
    this.driving = target.driving ? 1 : 0;
    this.wasDriving = target.driving;
    [, this.pitch] = this.framing.pitch;
    this.lift = 0;
    this.sinceLook = Infinity;
    this.fov = this.wantedFov(target.speed);
    this.extent = this.framing.distance;
    this.goalX = target.x;
    this.goalZ = target.z;
    this.focusX = target.x;
    this.focusZ = target.z;
    this.ready = true;
  }

  /** The returned object is reused by the next call. */
  update(dt: number, target: CameraTarget): CameraPose {
    const jump = Math.hypot(target.x - this.goalX, target.z - this.goalZ);
    if (!this.ready || jump > TELEPORT) this.snap(target);
    if (dt > 0) {
      this.turn(dt, target);
      this.driving += (Number(target.driving) - this.driving) * settle(dt, 0.15);
      this.fov += (this.wantedFov(target.speed) - this.fov) * settle(dt, 0.18);
      this.follow(dt, target);
    }
    this.place(dt, target);
    this.playShot(dt);
    return this.pose;
  }

  private get framing() {
    return this.wasDriving ? DRIVING : ON_FOOT;
  }

  private wantedFov(speed: number) {
    const { fov, fastFov, slow, fast } = this.framing;
    if (this.reducedMotion) return fov;
    return mix(fov, fastFov, clamp01((Math.abs(speed) - slow) / (fast - slow)));
  }

  private turn(dt: number, target: CameraTarget) {
    this.sinceLook += dt;
    if (target.driving !== this.wasDriving) {
      // Keep the current view across boarding and leaving.
      this.behind += this.glance;
      this.glance = 0;
      this.sinceLook = Infinity;
      this.wasDriving = target.driving;
    }
    const [low, rest, high] = this.framing.pitch;
    const delta = angleDelta(this.behind, target.heading);
    if (target.driving) {
      this.behind += delta * settle(dt, HEADING_HALF_LIFE);
      if (this.sinceLook > DRIVE_IDLE) {
        this.glance -= this.glance * settle(dt, HEADING_HALF_LIFE);
        this.pitch += (rest - this.pitch) * settle(dt, HEADING_HALF_LIFE);
      }
    } else if (this.sinceLook > FOOT_IDLE && target.speed > 1) {
      // Nothing for a run sideways or towards the camera, which would set it spinning.
      if (Math.abs(delta) < Math.PI / 2) {
        this.behind += RECENTRE * Math.sin(2 * delta) * dt;
      }
      this.pitch += (rest - this.pitch) * settle(dt, 0.6);
    }
    this.pitch = clamp(this.pitch, low, high);
    const reverse = this.lookBack && target.driving ? Math.PI : 0;
    this.yaw = this.behind + this.glance + reverse;
  }

  /** Exact exponential follow of a goal moving evenly through the frame. */
  private follow(dt: number, target: CameraTarget) {
    const fromX = this.goalX;
    const fromZ = this.goalZ;
    this.goalX = target.x;
    this.goalZ = target.z;
    const lag = FOLLOW_HALF_LIFE / Math.LN2;
    const fade = Math.exp(-dt / lag);
    const trailX = ((this.goalX - fromX) / dt) * lag;
    const trailZ = ((this.goalZ - fromZ) / dt) * lag;
    this.focusX = this.goalX - trailX + (this.focusX - fromX + trailX) * fade;
    this.focusZ = this.goalZ - trailZ + (this.focusZ - fromZ + trailZ) * fade;
  }

  /** Clear distance behind the pivot at this pitch, up to `distance`. */
  private roomAt(pitch: number, distance: number) {
    const { pivot, eye } = this;
    const flat = Math.cos(pitch) * distance;
    eye[0] = pivot[0] - Math.sin(this.yaw) * flat;
    eye[1] = pivot[1] + Math.sin(pitch) * distance;
    eye[2] = pivot[2] - Math.cos(this.yaw) * flat;
    return this.world.raycast(pivot, eye, WALL_GAP) * distance;
  }

  private place(dt: number, target: CameraTarget) {
    const { pose, head, pivot, driving, world } = this;
    const distance = mix(ON_FOOT.distance, DRIVING.distance, driving);
    const height = mix(ON_FOOT.pivot, DRIVING.pivot, driving);
    const shoulder = mix(ON_FOOT.shoulder, DRIVING.shoulder, driving);
    head[0] = target.x;
    head[1] = height;
    head[2] = target.z;
    // Screen right is the opposite of left of travel, which is [cos, -sin].
    pivot[0] = this.focusX - Math.cos(this.yaw) * shoulder;
    pivot[1] = height;
    pivot[2] = this.focusZ + Math.sin(this.yaw) * shoulder;
    // The shoulder and the follow lag must not carry the pivot through a wall.
    const reach = world.raycast(head, pivot, WALL_GAP);
    pivot[0] = mix(head[0], pivot[0], reach);
    pivot[2] = mix(head[2], pivot[2], reach);

    const room = this.roomAt(this.pitch, distance);
    const { hidden, shown, lift } = this.framing;
    const wanted = lift * clamp01(1.25 * (1 - room / distance));
    this.lift += (wanted - this.lift) * settle(dt, 0.12);
    const pitch = this.pitch + this.lift;
    const clear = this.roomAt(pitch, distance);
    this.extent = Math.min(
      clear,
      this.extent + (distance - this.extent) * settle(dt, EASE_OUT_HALF_LIFE)
    );
    this.roomAt(pitch, this.extent);
    pose.position[0] = this.eye[0];
    pose.position[1] = Math.max(0.3, this.eye[1]);
    pose.position[2] = this.eye[2];
    pose.lookAt[0] = pivot[0];
    pose.lookAt[1] = pivot[1];
    pose.lookAt[2] = pivot[2];
    // Pressed right up against the pivot there is no direction left to look in.
    if (this.extent < 0.5) {
      pose.lookAt[0] += Math.sin(this.yaw);
      pose.lookAt[1] -= Math.tan(pitch);
      pose.lookAt[2] += Math.cos(this.yaw);
    }
    pose.fov = this.fov;
    pose.playerFade = clamp01((this.extent - hidden) / (shown - hidden));
  }

  private playShot(dt: number) {
    const { shot, pose, shotPosition, shotLookAt } = this;
    if (!shot) return;
    this.shotTime += dt;
    const along = shot.seconds > 0 ? ease(clamp01(this.shotTime / shot.seconds)) : 1;
    if (this.shotTime > shot.seconds) this.scripted = Math.max(0, this.scripted - dt / LANDING);
    if (this.scripted === 0) {
      this.shot = null;
      return;
    }
    const weight = ease(this.scripted);
    for (let axis = 0; axis < 3; axis += 1) {
      shotPosition[axis] = mix(shot.from[axis], shot.to[axis], along);
      shotLookAt[axis] = shot.lookAt[axis];
      pose.position[axis] = mix(pose.position[axis], shotPosition[axis], weight);
      pose.lookAt[axis] = mix(pose.lookAt[axis], shotLookAt[axis], weight);
    }
    pose.playerFade = mix(pose.playerFade, 1, weight);
  }
}
