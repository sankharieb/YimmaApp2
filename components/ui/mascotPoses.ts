// components/ui/mascotPoses.ts
// Yimma mascot pose registry
// Central place for all mascot image states

export type MascotPose =
  | "idle"
  | "point"
  | "celebrate"
  | "help"
  | "think"
  | "brush"
  | "wash"
  | "breathe"
  | "wave";

export const mascotPoses: Record<MascotPose, any> = {
  idle: require("../../assets/mascot/poses/mascot_pose_idle.png"),
  point: require("../../assets/mascot/poses/mascot_pose_point_right.png"),
  celebrate: require("../../assets/mascot/poses/mascot_pose_celebrate_v4.png"),
  help: require("../../assets/mascot/poses/mascot_expression_help.png"),
  think: require("../../assets/mascot/expressions/mascot_expression_think.png"),

  brush: require("../../assets/mascot/poses/mascot_pose_brush_hair_v1.png"),
  wash: require("../../assets/mascot/poses/mascot_pose_wash.png"),
  breathe: require("../../assets/mascot/poses/mascot_pose_breathe.png"),
  wave: require("../../assets/mascot/poses/mascot_pose_wave.png"),
};
