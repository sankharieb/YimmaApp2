// constants/theme.ts
export type Palette = {
  background: string;
  text: string;
  border: string;
  card: string;
  muted: string;
  tabIconSelected: string;
  tabIconDefault: string;
  success: string;
  danger: string;
  warning: string;
  info: string;
};

export const Colors: { light: Palette; dark: Palette } = {
  light: {
    background: "#FFFFFF",
    text: "#111827",
    border: "#E5E7EB",
    card: "#F9FAFB",
    muted: "#6B7280",
    tabIconSelected: "#007AFF",
    tabIconDefault: "#8E8E93",
    success: "#16A34A",
    danger: "#DC2626",
    warning: "#D97706",
    info: "#0EA5E9",
  },
  dark: {
    background: "#000000",
    text: "#F9FAFB",
    border: "#303030",
    card: "#111827",
    muted: "#9CA3AF",
    tabIconSelected: "#0A84FF",
    tabIconDefault: "#8E8E93",
    success: "#22C55E",
    danger: "#EF4444",
    warning: "#F59E0B",
    info: "#38BDF8",
  },
};






