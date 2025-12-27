import { useThemeColor } from '@hooks/use-theme-color';
import { View, type ViewProps } from 'react-native';

export type ThemedViewProps = ViewProps & {
  lightColor?: string;
  darkColor?: string;
  backgroundRole?: 'background' | 'card';
};

export function ThemedView({ style, lightColor, darkColor, backgroundRole = 'background', ...rest }: ThemedViewProps) {
  const backgroundColor = useThemeColor({ light: lightColor, dark: darkColor }, backgroundRole);
  return <View {...rest} style={[{ backgroundColor }, style]} />;
}

export default ThemedView;






