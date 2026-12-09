// Clip names verified against the uploaded rigs. These choices never change gameplay.
export const GUN_CLIPS = {
  idle: "root|MC_X4_idle", walk: "root|MC_X4_walk_fwd_loop", run: "root|MC_X4_run_loop",
  fire: "root|MC_X4_shoot", reload: "root|MC_X4_reload", inspect: "root|MC_X4_inspect",
} as const;
export function locomotionClip(moving: boolean, sprint: boolean, aiming: boolean) {
  return moving ? sprint && !aiming ? GUN_CLIPS.run : GUN_CLIPS.walk : GUN_CLIPS.idle;
}
export function playerAnimation(moving: boolean, sprint: boolean, crouch: boolean) {
  return { moving, speed: crouch ? .65 : sprint ? 1.6 : 1, mode: moving ? sprint && !crouch ? "run" : "walk" : "idle" };
}
export const FIST_WIDTH = .42;