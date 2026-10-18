function pickMusic({ mood }) {
  if (mood === "bright") return "sparkle";
  if (mood === "playful") return "bounce";
  return "happy";
}

function detectMoodFromStrokes(strokes = []) {
  const colors = new Set(strokes.map(s => String(s.color ?? "").toLowerCase()));
  const hasPink = colors.has("#ec4899");
  const hasSun = colors.has("#f59e0b");
  const hasSky = colors.has("#2563eb");
  if (hasSun && hasSky) return "bright";
  if (hasPink) return "playful";
  return "calm";
}

function ageNarration(ageBand, lines) {
  // keep it deterministic and progressive
  if (ageBand === "3-5") return lines.kid;
  if (ageBand === "9-12") return lines.preteen;
  if (ageBand === "13+") return lines.teen;
  return lines.mid;
}

export async function buildMagicStoryPlan(payload) {
  const profile = payload?.profile ?? {};
  const drawing = payload?.drawing ?? {};

  const ageBand = String(profile.ageBand ?? "6-8");
  const strokes = Array.isArray(drawing.strokes) ? drawing.strokes : [];

  const mood = detectMoodFromStrokes(strokes);

  // v1: assume “flower-like” story if lots of curves + pink/green; otherwise generic “wonder” story.
  const hasPink = strokes.some(s => String(s.color ?? "").toLowerCase() === "#ec4899");
  const hasGreen = strokes.some(s => String(s.color ?? "").toLowerCase() === "#10b981");
  const theme = (hasPink && hasGreen) ? "flower" : "wonder";

  const storyFlower = {
    title: ageNarration(ageBand, {
      kid: "The Friendly Flower",
      mid: "The Flower That Shared Joy",
      preteen: "The Flower and the Butterfly",
      teen: "A Small Ecosystem Moment"
    }),
    beats: [
      {
        id: "beat_1",
        action: "sway",
        narration: ageNarration(ageBand, {
          kid: "In a quiet garden, a friendly flower swayed softly.",
          mid: "In a quiet garden, a friendly flower swayed in the breeze.",
          preteen: "A flower moved gently as the air flowed around it.",
          teen: "The flower responded to airflow, bending slightly as pressure changed."
        })
      },
      {
        id: "beat_2",
        action: "butterfly_land",
        narration: ageNarration(ageBand, {
          kid: "A butterfly came and sat on the petals.",
          mid: "A butterfly floated in and rested gently on the petals.",
          preteen: "A butterfly landed to rest, folding its wings carefully.",
          teen: "A butterfly landed to conserve energy and regulate body temperature."
        })
      },
      {
        id: "beat_3",
        action: "sparkle",
        narration: ageNarration(ageBand, {
          kid: "The garden felt happy and safe.",
          mid: "The flower shared joy like warm sunlight, and the garden felt safe.",
          preteen: "The moment felt calm, like the whole garden took a breath.",
          teen: "Small interactions like this support pollination and healthy habitats."
        })
      }
    ],
    overlays: [
      { type: "butterfly", path: [[0.22,0.42],[0.44,0.33],[0.62,0.45]] }
    ]
  };

  const storyWonder = {
    title: ageNarration(ageBand, {
      kid: "A Magic Picture",
      mid: "A Drawing That Woke Up",
      preteen: "A Story Hidden in Lines",
      teen: "Motion, Meaning, and Design"
    }),
    beats: [
      {
        id: "beat_1",
        action: "sway",
        narration: ageNarration(ageBand, {
          kid: "Your drawing moved like it was saying hello.",
          mid: "Your drawing began to move, like it had a secret inside.",
          preteen: "The lines felt alive, like they were part of a bigger scene.",
          teen: "The shapes suggest motion—your design implies direction and energy."
        })
      },
      {
        id: "beat_2",
        action: "sparkle",
        narration: ageNarration(ageBand, {
          kid: "Little sparkles danced around it.",
          mid: "Soft sparkles danced around the picture as it came alive.",
          preteen: "Light seemed to flicker near the edges, like a story was forming.",
          teen: "Highlights and contrast draw the eye—your composition creates focus."
        })
      },
      {
        id: "beat_3",
        action: "settle",
        narration: ageNarration(ageBand, {
          kid: "And it felt calm.",
          mid: "Then it settled into a calm, safe moment.",
          preteen: "The scene became peaceful, like the end of a short film.",
          teen: "The scene resolves—closure is part of good storytelling."
        })
      }
    ],
    overlays: []
  };

  const base = (theme === "flower") ? storyFlower : storyWonder;

  return {
    title: base.title,
    musicTrackId: pickMusic({ mood }),
    fps: 24,
    framesPerStep: 18,
    stepLabels: ["Awaken", "Visitor", "Share"],
    visualSteps: [
      { icon: "sparkle", motion: "pulse", label: "The drawing wakes up" },
      { icon: "swish", motion: "bounce", label: "A new friend arrives" },
      { icon: "check", motion: "pulse", label: "A calm ending" }
    ],
    beats: base.beats,
    overlays: base.overlays,
    style: { showIcon: false }
  };
}
