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
