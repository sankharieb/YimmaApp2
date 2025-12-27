import { useThemeColor } from '@hooks/use-theme-color';
import { Text, type TextProps } from 'react-native';

export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  kind?: 'title' | 'subtitle' | 'default' | 'muted';
};

export function ThemedText({ style, lightColor, darkColor, kind = 'default', ...rest }: ThemedTextProps) {
  const color = useThemeColor({ light: lightColor, dark: darkColor }, 'text');
  return (
    <Text
      {...rest}
      style={[
        { color, fontWeight: '600' },
        kind === 'title' && { fontSize: 22, fontWeight: '900' },
        kind === 'subtitle' && { fontSize: 16, opacity: 0.9 },
        kind === 'muted' && { opacity: 0.7 },
        style,
      ]}
    />
  );
}

export default ThemedText;






