export type MissionRegulationStrategy = {
  id: string;
  label: string;
  shortScript: string;
  mascotBehavior: string;
  caregiverPrompt: string;
  visualCue: string;
  successMarker: string;
  sensoryLevel: string;
};

export const missionRegulationStrategies: MissionRegulationStrategy[] = [
  {
    id: "deep_breath",
    label: "Deep Breath",
    shortScript: "Smell the flower. Blow out the candle.",
    mascotBehavior: "Yimma puts both hands on the tummy and takes one slow breath in and one slow breath out.",
    caregiverPrompt: "Use one short breath script and model the breath with your own body.",
    visualCue: "Breathing hands on tummy or a flower-and-candle visual.",
    successMarker: "Breathing slows and the body looks a little softer.",
    sensoryLevel: "Low sensory",
  },
  {
    id: "break_request",
    label: "Break Request",
    shortScript: "I need a break.",
    mascotBehavior: "Yimma points to a break card, uses calm words, and walks to a quiet break spot.",
    caregiverPrompt: "Prompt the break words or break card before the child becomes overwhelmed.",
    visualCue: "Break card or picture of the calm break spot.",
    successMarker: "Child asks for a break with words, sign, or visual support instead of escalating.",
    sensoryLevel: "Low sensory",
  },
  {
    id: "help_request",
    label: "Help Request",
    shortScript: "Help me, please.",
    mascotBehavior: "Yimma looks at the helper, raises a hand, and asks for help with a calm voice.",
    caregiverPrompt: "Model the help words once, then pause so the child can copy or point.",
    visualCue: "Help card, raised hand visual, or helper picture.",
    successMarker: "Child uses a safe help request instead of staying stuck or upset.",
    sensoryLevel: "Low sensory",
  },
];

export function getMissionRegulationStrategy(id: string) {
  return missionRegulationStrategies.find((strategy) => strategy.id === id) ?? null;
}
