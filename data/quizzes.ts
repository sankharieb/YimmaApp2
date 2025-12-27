// data/quizzes.ts
// Store quiz attempts per story. Keeps brief history.

import AsyncStorage from "@react-native-async-storage/async-storage";

export type QuizAttempt = {
  storyId: string;
  ts: number;
  total: number;
  correct: number;
  answers: number[]; // indices chosen by user
};

const KEY = "yimma.quizzes.v1";

export async function saveQuizAttempt(attempt: QuizAttempt): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY);
  let all: QuizAttempt[] = [];
  if (raw) {
    try { all = JSON.parse(raw) || []; } catch { all = []; }
  }
  all.unshift(attempt);
  if (all.length > 500) all = all.slice(0, 500);
  await AsyncStorage.setItem(KEY, JSON.stringify(all));
}

export async function getRecentQuizAttempts(limit = 20): Promise<QuizAttempt[]> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return [];
  try {
    const all: QuizAttempt[] = JSON.parse(raw) || [];
    return all.slice(0, limit);
  } catch {
    return [];
  }
}






