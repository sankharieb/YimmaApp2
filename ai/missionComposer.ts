// ai/missionComposer.ts
// ✅ Mission Composer (v1)
// - Parsed hint + task -> real steps + mission-specific WHY/IMPACT/IDENTITY
// - This is the "connect-the-dots" engine

import type { MissionFamily, TaxonomyObject } from "./missionTaxonomy";
import type { KidProfile, MissionMode, MissionScript, MissionStep } from "./storygen";

function cleanText(v: any, max = 120) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
function uid(prefix = "st") {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`;
}

function hash32(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function seededRand(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function pick<T>(rnd: () => number, arr: T[]) {
  return arr[Math.floor(rnd() * arr.length)];
}

function modePrefix(mode: MissionMode) {
  if (mode === "calm") return "Calm Mission";
  if (mode === "selfcare") return "Self-Care Mission";
  if (mode === "help") return "Helper Mission";
  if (mode === "move") return "Move Mission";
  if (mode === "objects") return "Objects Mission";
  return "Mission";
}

function bestObject(objs: TaxonomyObject[], candidates: TaxonomyObject[]) {
  for (const c of candidates) if (objs.includes(c)) return c;
  return objs[0];
}

function teachCopyForFamily(args: {
  family: MissionFamily;
  task: string;
  mode: MissionMode;
  kid: KidProfile;
  rnd: () => number;
}) {
  const { family, task, mode, kid, rnd } = args;
  const t = cleanText(task, 70) || "this mission";
  const age = clamp(Number(kid?.age ?? 6), 2, 16);

  // Mission-specific WHY/IMPACT/IDENTITY (THIS fixes your screenshot issue)
  if (family === "brush_teeth") {
    return {
      why: pick(rnd, [
        "Brushing keeps your teeth clean and strong.",
        "Brushing helps keep sugar bugs away from your teeth.",
        "Clean teeth help you smile and feel good.",
      ]),
      impact: pick(rnd, [
        "Fresh breath makes talking to people feel easier.",
        "When you care for your teeth, grown-ups worry less.",
        "Healthy teeth help you eat and talk comfortably.",
      ]),
      identity: pick(rnd, ["I take care of my body.", "I keep my teeth healthy.", "I am building strong habits."]),
      caregiverTip:
        age <= 6
          ? "Caregiver tip: Do the first 10 seconds together, then let them finish a section. Praise effort."
          : "Caregiver tip: Let them lead. Use a timer and praise consistency, not perfection.",
    };
  }

  if (family === "brush_hair") {
    return {
      why: pick(rnd, [
        "Brushing your hair keeps it neat and comfy.",
        "Brushing removes tangles so it doesn’t hurt later.",
        "Neat hair helps your head feel good and ready.",
      ]),
      impact: pick(rnd, [
        "When you look neat, you feel more confident around others.",
        "Brushing helps you be ready faster for school and outings.",
        "Taking care of yourself shows pride and confidence.",
      ]),
      identity: pick(rnd, ["I can take care of myself.", "I am learning to look neat and ready.", "I practice self-care."]),
      caregiverTip:
        age <= 6
          ? "Caregiver tip: Start with gentle strokes. If tangles hurt, hold hair near the scalp and go slow."
          : "Caregiver tip: Offer choice: “Top first or sides first?” Keep it short and consistent.",
    };
  }

  if (family === "wash_hands") {
    return {
      why: pick(rnd, [
        "Washing hands removes germs so you stay healthy.",
        "Clean hands help keep your body safe from sickness.",
        "Washing hands keeps sticky stuff off your skin.",
      ]),
      impact: pick(rnd, [
        "Clean hands help protect your family and friends.",
        "When you wash hands, fewer people get sick.",
        "Clean hands keep shared toys and food safer.",
      ]),
      identity: pick(rnd, ["I protect my body.", "I make healthy choices.", "I keep myself and others safe."]),
      caregiverTip:
        age <= 6
          ? "Caregiver tip: Sing a short song while scrubbing. Make bubbles a game."
          : "Caregiver tip: Use a simple rule: soap + scrub + rinse + dry. Keep it quick.",
    };
  }

  if (family === "laundry_basket") {
    return {
      why: pick(rnd, [
        "Putting clothes in the basket keeps your room clean.",
        "Laundry in one place means less mess and less stress.",
        "Dirty clothes in the basket helps you find clean clothes fast.",
      ]),
      impact: pick(rnd, [
        "A clean room helps everyone move safely and find things.",
        "This helps grown-ups do laundry faster and easier.",
        "A tidy space feels calmer for your brain.",
      ]),
      identity: pick(rnd, ["I take care of my space.", "I help my home run smoothly.", "I can be responsible."]),
      caregiverTip:
        age <= 6
          ? "Caregiver tip: Make it a 60-second game: “Can we find 5 clothes?” Then stop."
          : "Caregiver tip: Give a target: “All clothes off the floor.” Praise completion.",
    };
  }

  if (family === "make_bed") {
    return {
      why: pick(rnd, [
        "Making your bed starts your day with a clean win.",
        "A made bed helps your room feel calm and organized.",
        "A tidy bed makes bedtime easier later.",
      ]),
      impact: pick(rnd, [
        "A neat room helps everyone feel less stressed.",
        "This helps you find things faster in the morning.",
        "Your space becomes easier to keep clean.",
      ]),
      identity: pick(rnd, ["I start strong.", "I can take care of my space.", "I finish what I start."]),
      caregiverTip:
        age <= 6
          ? "Caregiver tip: Only require 2 steps: pull blanket up + place pillow. That’s a win."
          : "Caregiver tip: Use a simple standard: blanket smooth, pillow up. Done.",
    };
  }

  // Helpful default (still task-aware)
  return {
    why:
      mode === "help"
        ? `Doing "${t}" helps your home and your people.`
        : mode === "calm"
          ? `Doing "${t}" helps your body feel safe and calm.`
          : mode === "selfcare"
            ? `Doing "${t}" helps you take care of your body.`
            : `Doing "${t}" helps you grow more independent.`,
    impact:
      mode === "help"
        ? "Your help matters. People can count on you."
        : mode === "calm"
          ? "Calm helps you make safe choices and solve problems."
          : "Practice builds confidence and makes life easier.",
    identity:
      mode === "help"
        ? "I am a helper."
        : mode === "calm"
          ? "I can calm my body."
          : "I try. I practice. I grow.",
    caregiverTip:
      age <= 6
        ? "Caregiver tip: Keep steps tiny and praise effort. Model one step, then let the child finish."
        : "Caregiver tip: Let the child lead. Offer a choice and praise effort.",
  };
}

function step(caption: string, say: string, motion: MissionStep["motion"], props: string[], durationMs: number): MissionStep {
  return {
    id: uid(),
    caption: cleanText(caption, 80) || "Next step",
    say: cleanText(say, 220) || cleanText(caption, 220) || "Next step",
    motion,
    props: props?.length ? props : undefined,
    durationMs: clamp(durationMs, 900, 12000),
  };
}

// Family step builders (realistic + kid friendly)
function buildSteps(family: MissionFamily, task: string, objects: TaxonomyObject[], rnd: () => number): MissionStep[] {
  const pep = ["Tiny step. Ready?", "Slow and steady.", "Nice work. Keep going.", "You’ve got this."];
  const P = (x: string[]) => pick(rnd, x);

  if (family === "brush_teeth") {
    return [
      step("Go to the sink", `Walk to the sink. ${P(pep)}`, "step", ["sink"], 2200),
      step("Pick up your toothbrush", "Pick up your toothbrush. Hold it like a pencil.", "reach", ["toothbrush"], 2400),
      step("Put toothpaste (tiny dot)", "Put a tiny dot of toothpaste. Just a little.", "tap", ["toothpaste", "toothbrush"], 2600),
      step("Brush top teeth (up and down)", "Brush top teeth. Up and down. Slow.", "brushUpDown", ["toothbrush"], 4200),
      step("Brush bottom teeth (up and down)", "Now bottom teeth. Up and down. Great job.", "brushUpDown", ["toothbrush"], 4200),
      step("Brush chewing teeth (circles)", "Now circles on the chewing teeth. Round and round.", "brushCircles", ["toothbrush"], 4200),
      step("Rinse with water", "Sip water… swish… rinse.", "rinse", ["water", "cup"], 2800),
      step("Spit (all done)", "Spit in the sink. All done with brushing!", "spit", ["sink"], 2200),
      step("Big smile!", "Show me your clean-teeth smile!", "smile", [], 2000),
      step("Celebrate!", "Yes! You did it! High five!", "celebrate", [], 2200),
    ];
  }

  if (family === "brush_hair") {
    const tool = bestObject(objects, ["hairbrush", "comb"]);
    const toolName = tool === "comb" ? "comb" : "brush";
    return [
      step("Find your brush", `Find your ${toolName}. ${P(pep)}`, "reach", [tool], 2400),
      step("Stand by the mirror", "Go near the mirror so you can see your hair.", "step", ["mirror"], 2400),
      step("Start gentle on the ends", "Start at the ends. Gentle strokes.", "brushUpDown", [tool], 3600),
      step("Brush the top", "Now brush the top. Slow and smooth.", "brushUpDown", [tool], 3600),
      step("Brush the sides", "Brush the sides. Soft and easy.", "brushUpDown", [tool], 3600),
      step("Check and fix one spot", "Look for one messy spot and fix it.", "point", ["mirror"], 2600),
      step("Big smile!", "You look neat and ready!", "smile", [], 2200),
      step("Celebrate!", "Nice job taking care of yourself!", "celebrate", [], 2200),
    ];
  }

  if (family === "wash_hands") {
    return [
      step("Go to the sink", "Let’s go to the sink.", "step", ["sink"], 2000),
      step("Turn water on", "Turn the water on. Not too hot.", "tap", ["water"], 2300),
      step("Wet your hands", "Wet both hands. Nice.", "rinse", ["water"], 2300),
      step("Pump soap", "One pump of soap.", "tap", ["soap"], 2300),
      step("Rub palms", "Rub palms together. Make bubbles!", "brushCircles", ["soap"], 3000),
      step("Scrub fingers", "Scrub between fingers.", "brushUpDown", ["soap"], 3000),
      step("Rinse off soap", "Rinse all the soap off.", "rinse", ["water"], 2800),
      step("Dry with towel", "Dry hands with a towel.", "hold", ["towel"], 2600),
      step("Celebrate!", "Clean hands! Great job!", "celebrate", [], 2200),
    ];
  }

  if (family === "laundry_basket") {
    return [
      step("Find the basket", "Find the laundry basket (or hamper).", "reach", ["basket"], 2400),
      step("Pick up 3 clothes", "Pick up three clothes from the floor.", "reach", ["laundry"], 2800),
      step("Put them in the basket", "Drop them in the basket. Nice!", "tap", ["basket"], 2200),
      step("Pick up 3 more", "Three more. You’re doing it.", "reach", ["laundry"], 2800),
      step("Put them in the basket", "Drop them in. Great job.", "tap", ["basket"], 2200),
      step("Quick check", "Look around. Any clothes left? Grab one.", "point", [], 2400),
      step("Celebrate!", "Room is cleaner! You helped a lot!", "celebrate", [], 2200),
    ];
  }

  if (family === "make_bed") {
    return [
      step("Pull blanket up", "Pull the blanket up to the pillows.", "hold", ["bed"], 3200),
      step("Smooth the blanket", "Smooth it with your hands. Nice.", "hold", ["bed"], 3000),
      step("Pillow up", "Put the pillow at the top.", "tap", ["bed"], 2600),
      step("One last look", "Look — your bed is neat!", "smile", ["bed"], 2200),
      step("Celebrate!", "Great start to your day!", "celebrate", [], 2200),
    ];
  }

  if (family === "calm") {
    return [
      step("Sit or stand still", "Let’s get still. Sit or stand.", "hold", [], 2200),
      step("Breathe in… out…", "Breathe in… and out… slow.", "inout", [], 4200),
      step("Shoulders soft", "Drop your shoulders. Soft and safe.", "breathe", [], 3200),
      step("Find one safe thing", "Point to one safe thing you can see.", "point", [], 3200),
      step("One more calm breath", "One more calm breath. You’re doing it.", "inout", [], 4200),
      step("Small smile", "Give yourself a small smile. Proud of you.", "smile", [], 2200),
      step("Celebrate!", "Nice calm body! Great job!", "celebrate", [], 2200),
    ];
  }

  // Generic: still useful + task-aware
  const base = cleanText(task, 60) || "your mission";
  return [
    step(`Start: ${base}`, `We start ${base}. One small step.`, "tap", [], 2600),
    step("Do the easiest part", "Pick the easiest part and do it now.", "point", [], 3200),
    step("Keep going (slow)", "Slow and steady. You’re doing it.", "hold", [], 3200),
    step("Check your work", "Check. Is it better than before? Good.", "smile", [], 2600),
    step("Celebrate!", "Yes! You finished a step. Great job!", "celebrate", [], 2200),
  ];
}

export function composeMissionScript(args: {
  task: string;
  mode: MissionMode;
  kid: KidProfile;
  family: MissionFamily;
  objects: TaxonomyObject[];
  from?: "fallback";
}): MissionScript {
  const cleanTask = cleanText(args.task, 120);
  const seed = hash32(`${args.family}|${args.mode}|${args.kid?.age ?? 6}|${cleanTask}`);
  const rnd = seededRand(seed);

  const title = `${modePrefix(args.mode)}: ${cleanText(cleanTask, 60) || "Mission"}`;

  const teach = teachCopyForFamily({
    family: args.family,
    task: cleanTask,
    mode: args.mode,
    kid: args.kid,
    rnd,
  });

  const steps = buildSteps(args.family, cleanTask, args.objects || [], rnd);

  return {
    title,
    steps: steps.slice(0, 14),
    autoSpeak: true,
    from: "fallback",
    ...teach,
  };
}
