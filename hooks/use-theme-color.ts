

type ThemeProps = { light?: string; dark?: string };
type ColorToken =
  | "text" | "background" | "tint" | "icon"
  | "tabIconDefault" | "tabIconSelected"
  | "card" | "border"
  | "success" | "warning" | "danger"
  | "accentA" | "accentB";

export function useThemeColor(props: ThemeProps, colorName: ColorToken): string {
  // normalize any return to "light" | "dark"
  const raw = (useColorScheme?.() as string) || "light";
  const scheme: "light" | "dark" = raw === "dark" ? "dark" : "light";

  const palette = (Colors as any)?.[scheme] ?? Colors.light ?? {};
  const fallback = scheme === "dark" ? "#0b1220" : "#ffffff";

  // prefer explicit overrides if provided
  return (props as any)?.[scheme] ?? palette[colorName] ?? fallback;
}






