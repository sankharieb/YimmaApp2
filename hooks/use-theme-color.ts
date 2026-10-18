// hooks/use-theme-color.ts
import { useColorScheme } from "react-native";

/**
 * Minimal in-file color palette so this hook never depends on "@/constants/theme".
 * You can expand these colors later without breaking types.
 */
const Colors = {
  light: {
    text: "#111827",
    background: "#FFFFFF",
    tint: "#2563EB",
    card: "#F9FAFB",
    border: "#E5E7EB",
    muted: "#6B7280",
  },
  dark: {
    text: "#F9FAFB",
    background: "#0B1220",
    tint: "#60A5FA",
    card: "#111827",
    border: "#1F2937",
    muted: "#9CA3AF",
  },
};

export type ThemeName = "light" | "dark";

/**
 * Returns a theme color by name (like Expo template).
 * Example: useThemeColor("background") or useThemeColor("text")
 */
export function useThemeColor(colorName: keyof typeof Colors.light, forced?: ThemeName) {
  const schemeRaw = useColorScheme();
  const scheme: ThemeName = forced ?? (schemeRaw === "dark" ? "dark" : "light");
  const palette = Colors[scheme] ?? Colors.light;
  return (palette as any)[colorName] ?? (Colors.light as any)[colorName] ?? "#000";
}
