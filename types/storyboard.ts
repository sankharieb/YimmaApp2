export type StoryboardScene = {
  id: string;
  order: number;
  sceneTitle: string;
  environment: string;
  mascotAction: string;
  childFocus: string;
  teachingGoal: string;
  visualCue: string;
  reinforcement: string;
};

export type Storyboard = {
  id: string;
  missionId: string;
  title: string;
  environment: string;
  scenes: StoryboardScene[];
  reuseStatus?: "draft" | "approved";
};
