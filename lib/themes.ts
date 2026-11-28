export type ThemeId = "aurora" | "daylight" | "archival" | "graphite" | "quant" | "sovereign";

export type ThemeScheme = "light" | "dark";

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  subtitle: string;
  scheme: ThemeScheme;
  /** Preview chips only; never used for rendering surfaces. */
  swatch: { canvas: string; surface: string; accent: string };
}

export const THEMES: ThemeDefinition[] = [
  {
    id: "aurora",
    name: "Aurora Paper",
    subtitle: "Luminous halftone",
    scheme: "light",
    swatch: { canvas: "#FDFDFB", surface: "#FFFFFF", accent: "#E06B38" },
  },
  {
    id: "daylight",
    name: "Daylight",
    subtitle: "Corporate standard",
    scheme: "light",
    swatch: { canvas: "#F6F7F9", surface: "#FFFFFF", accent: "#1D4ED8" },
  },
  {
    id: "archival",
    name: "Archival Paper",
    subtitle: "Warm editorial",
    scheme: "light",
    swatch: { canvas: "#F3EFE6", surface: "#FAF8F3", accent: "#C23B22" },
  },
  {
    id: "graphite",
    name: "Graphite",
    subtitle: "Neutral dark",
    scheme: "dark",
    swatch: { canvas: "#0D0F12", surface: "#14171C", accent: "#3B82F6" },
  },
  {
    id: "quant",
    name: "Quant Terminal",
    subtitle: "Trading desk",
    scheme: "dark",
    swatch: { canvas: "#100F0D", surface: "#171512", accent: "#E59A1A" },
  },
  {
    id: "sovereign",
    name: "Sovereign Pine",
    subtitle: "Pine & brass",
    scheme: "dark",
    swatch: { canvas: "#0B1210", surface: "#111B18", accent: "#CFA861" },
  },
];

export const LIGHT_THEMES: ThemeDefinition[] = THEMES.filter(
  (theme) => theme.scheme === "light",
);

export const DARK_THEMES: ThemeDefinition[] = THEMES.filter(
  (theme) => theme.scheme === "dark",
);

export const THEME_STORAGE_KEY = "cortexgate_theme";

export const DEFAULT_THEME: ThemeId = "aurora";

export function isThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === "string" && THEMES.some((theme) => theme.id === value)
  );
}

export function themeById(id: ThemeId): ThemeDefinition {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}
