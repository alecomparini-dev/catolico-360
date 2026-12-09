export interface AvatarCalibration {
  readonly height: number;
  readonly perspectiveCompPct: number;
  readonly walkSpeed: number;
  readonly cameraFollowHeightPct: number;
}

export const DEFAULT_AVATAR_CALIBRATION: AvatarCalibration = {
  height: 175,
  perspectiveCompPct: 15,
  walkSpeed: 130,
  cameraFollowHeightPct: 75,
};
