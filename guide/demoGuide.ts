import { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type DemoStep = {
  id: string;
  title: string;
  body: string;
  targetTab: 'emotion' | 'speech' | 'lifeskills' | 'insights' | 'about' | 'safechat' | 'sensory';
};

const STORAGE_KEY = 'yimma.demo.seen.v1';

export const DEMO_STEPS: DemoStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to Yimma',
    body: 'A supportive coach that helps kids transition to adulthood—through practice, positive feedback, and caregiver insight.',
    targetTab: 'about',
  },
  {
    id: 'emotion',
    title: 'Emotion Mirror',
    body: 'Gentle self-awareness. Capture a moment and label feelings to build emotional vocabulary.',
    targetTab: 'emotion',
  },
  {
    id: 'speech',
    title: 'Speech Coach',
    body: 'Practice words with audio prompts. We’ll add pronunciation feedback next (Phase 2).',
    targetTab: 'speech',
  },
  {
    id: 'lifeskills',
    title: 'Life Skills (AI)',
    body: 'Personalized “Today’s Plan” and weekly auto-tuning help build real independence.',
    targetTab: 'lifeskills',
  },
  {
    id: 'insights',
    title: 'Caregiver Insights',
    body: 'A weekly snapshot of progress, top wins, and AI focus for next week—great for grant demos.',
    targetTab: 'insights',
  },
  {
    id: 'sensory',
    title: 'Sensory Room',
    body: 'Calming visual modes that can adapt to arousal levels in Phase 3.',
    targetTab: 'sensory',
  },
  {
    id: 'done',
    title: 'You’re ready!',
    body: 'That’s the core of Yimma today. You can replay this tour from the About tab anytime.',
    targetTab: 'about',
  },
];

export function useDemoGuide() {
  const [visible, setVisible] = useState(false);
  const [idx, setIdx] = useState(0);
  const [seen, setSeen] = useState<boolean | null>(null);

  // load seen flag
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        setSeen(raw === '1');
      } catch {
        setSeen(false);
      }
    })();
  }, []);

  // auto-start on first run
  useEffect(() => {
    if (seen === false) {
      setIdx(0);
      setVisible(true);
    }
  }, [seen]);

  const step = DEMO_STEPS[Math.max(0, Math.min(idx, DEMO_STEPS.length - 1))];

  const start = useCallback(() => {
    setIdx(0);
    setVisible(true);
  }, []);

  const next = useCallback(async () => {
    if (idx < DEMO_STEPS.length - 1) {
      setIdx((i) => i + 1);
    } else {
      setVisible(false);
      await AsyncStorage.setItem(STORAGE_KEY, '1');
      setSeen(true);
    }
  }, [idx]);

  const skip = useCallback(async () => {
    setVisible(false);
    await AsyncStorage.setItem(STORAGE_KEY, '1');
    setSeen(true);
  }, []);

  const reset = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setSeen(false);
    setIdx(0);
  }, []);

  const targetTab = step?.targetTab;

  return {
    // state
    visible,
    idx,
    step,
    targetTab,
    // actions
    start,
    next,
    skip,
    reset,
    // helpers
    steps: DEMO_STEPS,
    hasSeen: !!seen,
    ready: seen !== null,
  };
}






