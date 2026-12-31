/** Design tokens from the Scriptr Figma file (same values as the web app's theme). */
export const color = {
  page: "#f7f7f7",
  surface: "#ffffff",
  sunken: "#f2f2f2",
  hairline: "#ececec",
  inverse: "#17191c",
  onInverse: "#ffffff",
  ink: "#000000",
  body: "#1f2328",
  secondary: "#5c6570",
  faint: "#9aa1a9",
  coral: "#ff7c50",
  accent: "#c4421d",
  accentSoft: "#fff1ec",
  study: "#a150ff",
  studyTint: "#f3edff",
  danger: "#c62828",
  // Editor and sheet greys from the sermon note frames.
  text: "#1a1a1a",
  icon: "#292d32",
  muted: "#a0a0a0",
  grey: "#8a8a8a",
  field: "#f7f7f7",
  sep: "#f0f0f0",
  rule: "#efefef",
  tray: "#f2f2f2",
  segTrack: "#e4e4e4",
  grabber: "#e0e0e0",
  trayGrabber: "#c9c9c9",
  coralLight: "#ffb399",
  scrim: "rgba(0,0,0,0.32)",
} as const;

export const font = {
  regular: "RethinkSans_400Regular",
  medium: "RethinkSans_500Medium",
  semibold: "RethinkSans_600SemiBold",
  bold: "RethinkSans_700Bold",
} as const;

/** Rethink Sans is set with slightly tight tracking in the design (-2%). */
export const track = (size: number) => -0.02 * size;

export const radius = { chip: 999, field: 16, card: 24 } as const;
