// data/stories.ts
// Local story catalog, favorites, progress, and per-story quizzes.

import AsyncStorage from "@react-native-async-storage/async-storage";

export type QuizQuestion = {
  q: string;
  choices: string[];
  correctIndex: number;
};

export type Story = {
  id: string;
  title: string;
  level: "starter" | "easy" | "medium" | "advanced";
  topics?: string[];
  coverEmoji?: string;
  text: string;
  quiz?: QuizQuestion[];
};

export type StoryProgress = {
  id: string;
  pageIndex: number;
  updatedAt: number;
  finished?: boolean;
};

const FAV_KEY = "yimma.stories.v1:favs";
const PROG_KEY = "yimma.stories.v1:progress";

// ---- SAMPLE STORIES + QUIZZES ----
const CATALOG: Story[] = [
  {
    id: "morning-routine",
    title: "My Morning Routine",
    level: "starter",
    coverEmoji: "ðŸŒž",
    topics: ["self-care", "independence"],
    text:
      "I wake up and stretch my arms. I make my bed. I brush my teeth with small circles. " +
      "I wash my face with warm water. I put on clean clothes. I eat breakfast to get energy. " +
      "I check my backpack for the day. I feel proud. My day begins!",
    quiz: [
      {
        q: "What comes after waking up?",
        choices: ["Eating breakfast", "Making the bed", "Going to school", "Taking a nap"],
        correctIndex: 1,
      },
      {
        q: "How do I brush my teeth?",
        choices: ["Fast and hard", "With small circles", "Only at night", "With soda"],
        correctIndex: 1,
      },
      {
        q: "Why do I eat breakfast?",
        choices: ["To get energy", "To watch TV", "To stay up late", "For dessert"],
        correctIndex: 0,
      },
    ],
  },
  {
    id: "feelings-at-school",
    title: "Feelings at School",
    level: "easy",
    coverEmoji: "ðŸ«",
    topics: ["emotion", "communication"],
    text:
      "Sometimes I feel happy when I learn. Sometimes I feel worried when work is hard. " +
      "If I feel upset, I can take a deep breath. I can tell a teacher how I feel. " +
      "I can ask for help. My feelings are okay. I can do my best.",
    quiz: [
      {
        q: "What can I do if I feel upset?",
        choices: ["Run away", "Take a deep breath", "Yell loudly", "Do nothing"],
        correctIndex: 1,
      },
      {
        q: "Who can I tell my feelings to?",
        choices: ["A teacher", "No one", "A stranger online", "Only friends"],
        correctIndex: 0,
      },
      {
        q: "Are my feelings okay?",
        choices: ["No", "Only if happy", "Yes", "Only if quiet"],
        correctIndex: 2,
      },
    ],
  },
  {
    id: "grocery-helpers",
    title: "Grocery Helpers",
    level: "medium",
    coverEmoji: "ðŸ›’",
    topics: ["community", "life-skills"],
    text:
      "We make a list before we go to the store. We look for fruit and vegetables. " +
      "We read labels and choose good prices. I help carry a basket and follow the list. " +
      "At the checkout, we say hello and pay. Working together feels great.",
    quiz: [
      {
        q: "What do we make before going to the store?",
        choices: ["A song", "A list", "A picture", "A video"],
        correctIndex: 1,
      },
      {
        q: "What do we read to choose good prices?",
        choices: ["Labels", "Novels", "Maps", "Menus"],
        correctIndex: 0,
      },
      {
        q: "What do we do at the checkout?",
        choices: ["Run", "Hide", "Say hello and pay", "Take photos only"],
        correctIndex: 2,
      },
    ],
  },
  {
    id: "first-job-day",
    title: "First Day at My Job",
    level: "advanced",
    coverEmoji: "ðŸ’¼",
    topics: ["transition", "confidence"],
    text:
      "Today I arrive on time and greet my team. I review my tasks and organize my station. " +
      "When I am unsure, I ask clear questions. If I feel stress, I pause to breathe and reset. " +
      "I learn, I try, and I improve. I finish my shift with pride.",
    quiz: [
      {
        q: "What do I do if Iâ€™m unsure?",
        choices: ["Guess silently", "Ask clear questions", "Quit", "Ignore it"],
        correctIndex: 1,
      },
      {
        q: "How do I handle stress?",
        choices: ["Pause to breathe and reset", "Shout", "Leave early", "Never work again"],
        correctIndex: 0,
      },
      {
        q: "How do I start the day?",
        choices: ["Arrive late", "Arrive on time and greet my team", "Skip work", "Hide"],
        correctIndex: 1,
      },
    ],
  },
];

// ---- Public API ----

export async function listStories(): Promise<Story[]> {
  return CATALOG.slice();
}

export async function getFavorites(): Promise<string[]> {
  const raw = await AsyncStorage.getItem(FAV_KEY);
  if (!raw) return [];
  try {
    const ids: string[] = JSON.parse(raw);
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export async function toggleFavorite(id: string): Promise<string[]> {
  const favs = await getFavorites();
  const next = favs.includes(id) ? favs.filter((x) => x !== id) : [id, ...favs].slice(0, 200);
  await AsyncStorage.setItem(FAV_KEY, JSON.stringify(next));
  return next;
}

export async function getProgress(id: string): Promise<StoryProgress | undefined> {
  const raw = await AsyncStorage.getItem(PROG_KEY);
  if (!raw) return undefined;
  try {
    const all: StoryProgress[] = JSON.parse(raw);
    return (all || []).find((p) => p.id === id);
  } catch {
    return undefined;
  }
}

export async function saveProgress(update: StoryProgress): Promise<void> {
  const raw = await AsyncStorage.getItem(PROG_KEY);
  let all: StoryProgress[] = [];
  if (raw) {
    try { all = JSON.parse(raw) || []; } catch { all = []; }
  }
  const idx = all.findIndex((p) => p.id === update.id);
  if (idx >= 0) all[idx] = update;
  else all.unshift(update);
  if (all.length > 300) all = all.slice(0, 300);
  await AsyncStorage.setItem(PROG_KEY, JSON.stringify(all));
}






