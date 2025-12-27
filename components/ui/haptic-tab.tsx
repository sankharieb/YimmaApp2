import * as Haptics from 'expo-haptics';
import { Pressable, type PressableProps } from 'react-native';

export type HapticTabProps = PressableProps & {
  intensity?: 'light' | 'medium' | 'heavy';
};

export function HapticTab({ intensity = 'light', onPress, ...rest }: HapticTabProps) {
  return (
    <Pressable
      {...rest}
      onPress={async (e) => {
        try {
          if (intensity === 'heavy') await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
          else if (intensity === 'medium') await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          else await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        } catch {}
        onPress?.(e);
      }}
    />
  );
}

export default HapticTab;






