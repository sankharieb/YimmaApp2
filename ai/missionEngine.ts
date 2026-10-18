// ai/missionEngine.ts
// ✅ FULL FILE — Mission Engine (v3.2)
// Goal: Unlimited missions without hard templates.
// Output: teach copy + REAL step-by-step mission steps (non-generic)
//
// v3.2 upgrade:
// ✅ NO "as any" — returns real MissionStep[]
// ✅ Uses WaitMode from storygen (matches v5.2)
// ✅ Filters/dedupes props
// ✅ Adds mode packs: help / move / objects / selfcare for better variety
// ✅ Keeps your skill packs (teeth, wash hands, toys away, clean room, dressed, calm)

import type { KidProfile, MissionMode, MissionStep, WaitMode } from "./storygen";

type Teach = {
  why: string;
  impact: string;
  identity: string;
  caregiverTip: string;
};

function cleanText(v: any, max = 140) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}
function norm(s: string) {
  return String(s || "").toLowerCase().trim();
}
function includesAny(t: string, keys: string[]) {
  return keys.some((k) => t.includes(k));
}
function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

function cleanProps(props?: string[]) {
  if (!props?.length) return undefined;
  const p = props.map((x) => cleanText(x, 24)).filter(Boolean);
  const u = uniq(p).slice(0, 6);
  return u.length ? u : undefined;
}

function step(
  i: number,
  caption: string,
  say: string | undefined,
  motion: MissionStep["motion"] = "hold",
  durationMs = 2600,
  props?: string[],
  extra?: {
    chant?: string;
    praise?: string;
    helpSay?: string;
    waitMode?: WaitMode;
  }
): MissionStep {
  return {
    id: `st_${i}`,
    caption: cleanText(caption, 80) || `Step ${i}`,
    say: cleanText(say ?? caption, 240) || cleanText(caption, 240),
    motion,
    durationMs: clamp(Math.round(Number(durationMs) || 2600), 900, 12000),
    props: cleanProps(props),
    chant: cleanText(extra?.chant ?? "", 90) || undefined,
    praise: cleanText(extra?.praise ?? "", 140) || undefined,
    helpSay: cleanText(extra?.helpSay ?? "", 240) || undefined,
    waitMode: extra?.waitMode ?? "confirm",
  };
}

// -----------------------
// Teach Copy (engine)
// -----------------------
export function generateMissionTeach(task: string, mode: MissionMode, kid: KidProfile): Teach {
  const t = norm(task);
  const name = cleanText(kid?.name || "Kid", 20);

  if (includesAny(t, ["tooth", "teeth", "brush teeth", "toothbrush"])) {
    return {
      why: "Brushing keeps your teeth clean and safe from cavities.",
      impact: "Healthy teeth help you eat, smile, and feel confident.",
      identity: "I take care of my body every day.",
      caregiverTip: `Keep it tiny: “${name}, one small brush, then we celebrate.” Repeat the same words each time.`,
    };
  }

  if (includesAny(t, ["wash hands", "soap", "clean hands"])) {
    return {
      why: "Washing hands removes germs so you don’t get sick.",
      impact: "Clean hands protect you and the people you love.",
      identity: "I protect my body and my family.",
      caregiverTip: "Use a short chant while scrubbing. Let the child press DONE after each part.",
    };
  }

  if (
    includesAny(t, ["toy", "toys"]) &&
    includesAny(t, ["put", "away", "clean up", "cleanup", "tidy", "organize", "out your toys"])
  ) {
    return {
      why: "Putting toys away makes your space safe and calm.",
      impact: "When toys are in the bin, you can find them faster next time.",
      identity: "I take care of my things. I am a helper.",
      caregiverTip: "Use micro-goals: 3 toys → celebrate → 3 toys. Keep it light and rhythmic.",
    };
  }

  if (includesAny(t, ["clean", "tidy", "pick up", "pickup", "organize", "room"])) {
    return {
      why: "Cleaning makes your space safe and helps your brain feel calm.",
      impact: "When things are in the right place, you can find what you need fast.",
      identity: "I take care of my space. I am a helper.",
      caregiverTip: "One category at a time. Praise effort. Offer choices: trash OR clothes first.",
    };
  }

  if (includesAny(t, ["dress", "get dressed", "shirt", "pants"])) {
    return {
      why: "Getting dressed keeps you comfortable and ready for the day.",
      impact: "When you can dress yourself, mornings are calmer for everyone.",
      identity: "I can get ready by myself. I am growing up.",
      caregiverTip: "Lay clothes in order. Use “first shirt, then celebrate”. Keep steps short.",
    };
  }

  if (mode === "help" || includesAny(t, ["help", "hurt", "stuck", "can't", "cannot", "scared"])) {
    return {
      why: "Asking for help keeps your body safe and helps grown-ups understand you.",
      impact: "When you ask for help, problems get smaller and you feel calmer.",
      identity: "I can ask for help. I am safe.",
      caregiverTip: "Model the words once, then let the child repeat or point to the button/picture.",
    };
  }

  if (mode === "calm" || includesAny(t, ["breathe", "breath", "calm", "relax"])) {
    return {
      why: "This helps your body feel safe when feelings get big.",
      impact: "When your body is calm, it’s easier to choose safe actions.",
      identity: "I can calm my body. I am safe and strong.",
      caregiverTip: "Model the first breath. Keep the pace slow. Let the child press DONE for control.",
    };
  }

  const taskShort = task ? `"${cleanText(task, 80)}"` : "this skill";
  return {
    why: `Practicing ${taskShort} helps you learn it step-by-step.`,
    impact: `When you practice ${taskShort}, your day gets easier and you feel proud.`,
    identity: "I try. I practice. I grow.",
    caregiverTip: "Praise effort first: “Good trying.” Then guide the next tiny step.",
  };
}

// -----------------------
// Objects extraction (helps props)
// -----------------------
function extractObjects(task: string): string[] {
  const t = norm(task);
  const objs: string[] = [];

  const map: Array<[string[], string]> = [
    [["tooth", "teeth", "toothbrush"], "toothbrush"],
    [["toothpaste", "paste"], "toothpaste"],
    [["soap"], "soap"],
    [["towel"], "towel"],
    [["water", "sink"], "water"],
    [["trash", "garbage"], "trash"],
    [["clothes", "hamper"], "clothes"],
    [["toy", "toys"], "toys"],
    [["book", "books"], "book"],
    [["bed"], "bed"],
    [["backpack", "bag"], "backpack"],
    [["shoes"], "shoes"],
    [["hair", "comb", "brush hair"], "hairbrush"],
    [["shirt"], "shirt"],
    [["pants"], "pants"],
    [["sock", "socks"], "socks"],
    [["plate", "dish"], "plate"],
    [["cup", "bottle"], "cup"],
  ];

  for (const [keys, val] of map) {
    if (includesAny(t, keys)) objs.push(val);
  }
  return uniq(objs);
}

// -----------------------
// Step Packs
// -----------------------
function choosePutToysAwaySteps(): MissionStep[] {
  return [
    step(1, "Find the toy bin", "Find the toy bin.", "point", 2200, ["toys"], {
      chant: "Bin, bin, toy bin!",
      praise: "Nice finding!",
      helpSay: "Look for the box/bin where toys go.",
    }),
    step(2, "Pick up 3 toys", "Pick up three toys.", "reach", 2600, ["toys"], {
      chant: "One, two, three!",
      praise: "Good picking up!",
      helpSay: "Just one toy is okay. Pick one.",
    }),
    step(3, "Put toys in the bin", "Drop them in the bin.", "hold", 2800, ["toys"], {
      chant: "Drop… plop!",
      praise: "Yes! Toys in!",
      helpSay: "Put the toy inside the bin.",
    }),
    step(4, "Pick up 3 more toys", "Three more toys.", "reach", 2600, ["toys"], {
      chant: "Three more, you can!",
      praise: "Good trying!",
      helpSay: "Pick one more toy.",
    }),
    step(5, "Put toys in the bin", "In the bin. Nice!", "hold", 2800, ["toys"], {
      chant: "In the bin—win!",
      praise: "Awesome helper!",
      helpSay: "Put it in the bin again.",
    }),
    step(6, "Look for toys on the floor", "Any toys left?", "point", 2200, ["toys"], {
      chant: "Scan, scan, scan!",
      praise: "Good looking!",
      helpSay: "Look under the table or couch.",
    }),
    step(7, "Put the last toys away", "Last ones in the bin.", "hold", 2800, ["toys"], {
      chant: "Last toys—boss!",
      praise: "You finished it!",
      helpSay: "One last toy. Put it in.",
    }),
    step(8, "Celebrate!", "You did it! High five!", "celebrate", 1800, undefined, {
      chant: "High five—alive!",
      praise: "So proud of you!",
      helpSay: "Raise your hand for a high five.",
      waitMode: "timer",
    }),
  ];
}

function chooseTeethSteps(): MissionStep[] {
  return [
    step(1, "Go to the sink", "Go to the sink.", "step", 2200, ["water"], {
      chant: "Sink time!",
      praise: "Nice walking!",
      helpSay: "Walk to the bathroom sink.",
    }),
    step(2, "Pick up your toothbrush", "Pick up your toothbrush.", "reach", 2200, ["toothbrush"], {
      chant: "Brush, brush!",
      praise: "Good hands!",
      helpSay: "Grab the toothbrush handle.",
    }),
    step(3, "Tiny dot of toothpaste", "Put a tiny dot of toothpaste.", "tap", 2400, ["toothpaste", "toothbrush"], {
      chant: "Dot-dot-dot!",
      praise: "Perfect tiny dot!",
      helpSay: "Just a small dot. Like a pea.",
    }),
    step(4, "Brush top teeth", "Brush the top teeth. Up and down.", "brushUpDown", 3400, ["toothbrush"], {
      chant: "Up… down… up… down…",
      praise: "Great brushing!",
      helpSay: "Small up-down moves on the top teeth.",
    }),
    step(5, "Brush bottom teeth", "Brush the bottom teeth. Up and down.", "brushUpDown", 3400, ["toothbrush"], {
      chant: "Up… down… nice and slow.",
      praise: "Nice and steady!",
      helpSay: "Brush the bottom teeth slowly.",
    }),
    step(6, "Brush chewing teeth", "Now circles on the back teeth.", "brushCircles", 3600, ["toothbrush"], {
      chant: "Circle, circle!",
      praise: "Good circles!",
      helpSay: "Brush the back teeth like little circles.",
    }),
    step(7, "Rinse with water", "Take water and rinse.", "rinse", 2600, ["water"], {
      chant: "Swish and rinse!",
      praise: "Nice rinse!",
      helpSay: "Put water in mouth, then spit.",
    }),
    step(8, "Spit (all done)", "Spit it out. All done.", "spit", 2200, ["water"], {
      chant: "Spit—done!",
      praise: "All done!",
      helpSay: "Spit into the sink.",
    }),
    step(9, "Big smile!", "Show me your big smile!", "smile", 1600, undefined, {
      chant: "Smile time!",
      praise: "Beautiful smile!",
      helpSay: "Lift your cheeks—smile!",
      waitMode: "timer",
    }),
    step(10, "Celebrate!", "High five — you did it!", "celebrate", 1600, undefined, {
      chant: "High five!",
      praise: "You did it!",
      helpSay: "Touch my hand—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseWashHandsSteps(): MissionStep[] {
  return [
    step(1, "Turn on the water", "Turn on the water.", "tap", 2000, ["water"], {
      chant: "Water on!",
      praise: "Nice!",
      helpSay: "Use your hand to turn the handle.",
    }),
    step(2, "Get hands wet", "Wet your hands.", "hold", 2000, ["water"], {
      chant: "Wet-wet!",
      praise: "Good!",
      helpSay: "Put both hands under water.",
    }),
    step(3, "Add soap", "Press soap once.", "tap", 2000, ["soap"], {
      chant: "Soap pop!",
      praise: "Nice soap!",
      helpSay: "One pump is enough.",
    }),
    step(4, "Rub palms together", "Rub your palms together.", "hold", 2600, undefined, {
      chant: "Rub-rub-rub!",
      praise: "Good rubbing!",
      helpSay: "Hands together—rub.",
    }),
    step(5, "Scrub backs of hands", "Scrub the backs of your hands.", "hold", 2600, undefined, {
      chant: "Backs, backs!",
      praise: "Nice scrub!",
      helpSay: "Rub the top of each hand.",
    }),
    step(6, "Between fingers", "Scrub between fingers.", "hold", 2600, undefined, {
      chant: "In-between!",
      praise: "Great job!",
      helpSay: "Slide fingers between fingers.",
    }),
    step(7, "Rinse soap off", "Rinse the soap off.", "rinse", 2400, ["water"], {
      chant: "Rinse, rinse!",
      praise: "Clean hands!",
      helpSay: "Water washes bubbles away.",
    }),
    step(8, "Dry hands", "Dry your hands.", "hold", 2000, ["towel"], {
      chant: "Dry-dry!",
      praise: "All dry!",
      helpSay: "Use the towel to dry.",
    }),
    step(9, "All done!", "All done. Nice job!", "smile", 1600, undefined, {
      chant: "All done!",
      praise: "Proud of you!",
      helpSay: "Hands are clean now.",
      waitMode: "timer",
    }),
  ];
}

function chooseDressedSteps(): MissionStep[] {
  return [
    step(1, "Pick your clothes", "Pick your clothes.", "point", 2200, ["clothes"], {
      chant: "Pick, pick!",
      praise: "Nice choosing!",
      helpSay: "Choose shirt and pants.",
    }),
    step(2, "Put on your shirt", "Shirt on.", "hold", 2600, ["shirt"], {
      chant: "Shirt first!",
      praise: "Good trying!",
      helpSay: "Head through the hole, then arms.",
    }),
    step(3, "Put on your pants", "Pants on.", "hold", 2600, ["pants"], {
      chant: "Pants next!",
      praise: "Nice work!",
      helpSay: "One leg, then the other.",
    }),
    step(4, "Put on socks", "Socks on.", "hold", 2200, ["socks"], {
      chant: "Sock, sock!",
      praise: "Comfy!",
      helpSay: "Open sock, toes in, pull up.",
    }),
    step(5, "Check — comfy?", "Does it feel comfy?", "point", 2200, undefined, {
      chant: "Comfy check!",
      praise: "Nice checking!",
      helpSay: "Is anything twisted? Fix it.",
    }),
    step(6, "Celebrate!", "High five — you did it!", "celebrate", 1800, undefined, {
      chant: "High five!",
      praise: "You did it!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseCleanRoomSteps(): MissionStep[] {
  return [
    step(1, "Find trash", "Find trash first.", "point", 2200, ["trash"], {
      chant: "Trash dash!",
      praise: "Nice finding!",
      helpSay: "Look for wrappers or paper.",
    }),
    step(2, "Throw trash away", "Trash in the trash can.", "tap", 2400, ["trash"], {
      chant: "In it—win it!",
      praise: "Good job!",
      helpSay: "Put it inside the trash can.",
    }),
    step(3, "Clothes in hamper", "Clothes in the hamper.", "reach", 2600, ["clothes"], {
      chant: "Hamper time!",
      praise: "Nice!",
      helpSay: "Put clothes in the basket.",
    }),
    step(4, "Toys in bin", "Toys in the toy bin.", "hold", 3000, ["toys"], {
      chant: "Bin, bin!",
      praise: "Helper!",
      helpSay: "Pick one toy and put it in.",
    }),
    step(5, "Books on shelf", "Books on the shelf.", "hold", 2600, ["book"], {
      chant: "Books, books!",
      praise: "Nice stacking!",
      helpSay: "Put books together on a shelf.",
    }),
    step(6, "Make the bed", "Pull blanket up. Smooth it.", "hold", 3200, ["bed"], {
      chant: "Pull and smooth!",
      praise: "Nice bed!",
      helpSay: "Pull blanket to the top.",
    }),
    step(7, "Final check", "Look again. What’s left?", "point", 2200, undefined, {
      chant: "Check, check!",
      praise: "Good looking!",
      helpSay: "Look around the floor again.",
    }),
    step(8, "Celebrate!", "You did it! High five!", "celebrate", 1800, undefined, {
      chant: "High five!",
      praise: "So proud!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseHelpSteps(objs: string[]): MissionStep[] {
  const prop = objs.length ? [objs[0]] : undefined;
  return [
    step(1, "Stop and get safe", "Stop your body. Get safe.", "hold", 2200, prop, {
      chant: "Stop body!",
      praise: "Good stopping!",
      helpSay: "Hands down. Feet still.",
    }),
    step(2, "Show me what you need", "Point to what you need.", "point", 2400, prop, {
      chant: "Point, point!",
      praise: "Good pointing!",
      helpSay: "Point with your finger.",
    }),
    step(3, "Use your help words", "Say: “Help please.”", "wave", 2400, prop, {
      chant: "Help please!",
      praise: "Great words!",
      helpSay: "You can say: help please.",
    }),
    step(4, "Wait for a grown-up", "Wait. A grown-up is coming.", "hold", 3000, prop, {
      chant: "Wait, wait!",
      praise: "Nice waiting!",
      helpSay: "Breathe while waiting.",
      waitMode: "timer",
    }),
    step(5, "Tell what happened", "Say one thing: “I’m stuck.”", "tap", 2400, prop, {
      chant: "I’m stuck!",
      praise: "Good telling!",
      helpSay: "Use short words.",
    }),
    step(6, "Celebrate asking for help", "You did the right thing. High five!", "celebrate", 1800, prop, {
      chant: "High five!",
      praise: "So proud of you!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseMoveSteps(): MissionStep[] {
  return [
    step(1, "Stand tall", "Stand tall like a strong tree.", "hold", 2200, undefined, {
      chant: "Strong tree!",
      praise: "Nice body!",
      helpSay: "Feet on the floor.",
    }),
    step(2, "Reach up", "Reach up to the sky.", "reach", 2400, undefined, {
      chant: "Up, up!",
      praise: "Great reach!",
      helpSay: "Hands up high.",
    }),
    step(3, "March 10 steps", "March: 1 to 10.", "step", 3800, undefined, {
      chant: "March, march!",
      praise: "Good marching!",
      helpSay: "Lift knees gently.",
    }),
    step(4, "Shake arms", "Shake your arms out.", "wave", 2600, undefined, {
      chant: "Shake-shake!",
      praise: "Nice shaking!",
      helpSay: "Shake hands like water drops.",
    }),
    step(5, "Deep breath", "Breathe in… and out.", "breathe", 4200, undefined, {
      chant: "In… out…",
      praise: "Calm and strong!",
      helpSay: "Slow breath.",
      waitMode: "timer",
    }),
    step(6, "Celebrate!", "You moved your body! High five!", "celebrate", 1800, undefined, {
      chant: "High five!",
      praise: "Great moving!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseObjectsSteps(objs: string[]): MissionStep[] {
  const a = objs[0] || "something red";
  const b = objs[1] || "something soft";
  const c = objs[2] || "a cup or bottle";

  return [
    step(1, "Look around", "Look around the room.", "point", 2200, undefined, {
      chant: "Look, look!",
      praise: "Good looking!",
      helpSay: "Use your eyes to scan.",
    }),
    step(2, `Find: ${a}`, `Find ${a}.`, "reach", 2800, [a], {
      chant: "Found it!",
      praise: "Nice finding!",
      helpSay: "Pick it up gently.",
    }),
    step(3, `Find: ${b}`, `Find ${b}.`, "reach", 2800, [b], {
      chant: "Found it!",
      praise: "Great job!",
      helpSay: "Look near your bed or couch.",
    }),
    step(4, `Find: ${c}`, `Find ${c}.`, "reach", 2800, [c], {
      chant: "Found it!",
      praise: "Awesome!",
      helpSay: "Look on the table or counter.",
    }),
    step(5, "Put them back", "Put the items back where they belong.", "hold", 3200, undefined, {
      chant: "Back it goes!",
      praise: "So responsible!",
      helpSay: "One at a time.",
      waitMode: "timer",
    }),
    step(6, "Celebrate!", "You found objects! High five!", "celebrate", 1800, undefined, {
      chant: "High five!",
      praise: "Great focus!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseSelfCareSteps(objs: string[]): MissionStep[] {
  const hasWater = objs.includes("water") || objs.includes("cup");
  const props = hasWater ? ["water"] : undefined;

  return [
    step(1, "Get a drink", hasWater ? "Get your water." : "Get a drink if you can.", "reach", 2400, props, {
      chant: "Drink time!",
      praise: "Nice!",
      helpSay: "Find your cup/bottle.",
    }),
    step(2, "Small sip", "Take one small sip.", "hold", 2200, props, {
      chant: "Sip sip!",
      praise: "Good sipping!",
      helpSay: "Just a tiny sip is okay.",
    }),
    step(3, "Wipe your face", "Wipe your face gently.", "hold", 2400, undefined, {
      chant: "Wipe-wipe!",
      praise: "All clean!",
      helpSay: "Use a towel or your sleeve.",
    }),
    step(4, "Stretch shoulders", "Roll shoulders slowly.", "hold", 3200, undefined, {
      chant: "Roll-roll!",
      praise: "Nice stretch!",
      helpSay: "Small circles.",
    }),
    step(5, "Deep breath", "Breathe in… and out.", "breathe", 4200, undefined, {
      chant: "In… out…",
      praise: "So calm!",
      helpSay: "Slow breath.",
      waitMode: "timer",
    }),
    step(6, "Celebrate!", "You cared for your body. High five!", "celebrate", 1800, undefined, {
      chant: "High five!",
      praise: "Proud of you!",
      helpSay: "Hands up—high five!",
      waitMode: "timer",
    }),
  ];
}

function chooseGenericSteps(task: string, objs: string[]): MissionStep[] {
  const t = cleanText(task, 80) || "this task";
  const prop = objs.length ? [objs[0]] : undefined;

  return [
    step(1, "Get ready", "Let’s get ready.", "step", 2200, prop, {
      chant: "Ready, ready!",
      praise: "Nice start!",
      helpSay: "Stand up and get ready.",
    }),
    step(2, "Find what you need", "Find what you need.", "reach", 2600, prop, {
      chant: "Find it!",
      praise: "Good looking!",
      helpSay: "Look for the thing you need.",
    }),
    step(3, `Start: ${t}`, `Start ${t}.`, "hold", 3200, prop, {
      chant: "Start time!",
      praise: "Good trying!",
      helpSay: "Do the first small part.",
    }),
    step(4, "One small step", "One small step at a time.", "hold", 3200, prop, {
      chant: "Tiny step!",
      praise: "Nice!",
      helpSay: "Just one small thing.",
    }),
    step(5, "Check your work", "Look. Is it done?", "point", 2200, prop, {
      chant: "Check!",
      praise: "Good checking!",
      helpSay: "Look carefully—done?",
    }),
    step(6, "Finish and celebrate", "You did it! Nice job!", "celebrate", 1800, prop, {
      chant: "Yay!",
      praise: "Proud of you!",
      helpSay: "We are finished now.",
      waitMode: "timer",
    }),
  ];
}

// -----------------------
// Public: Step Generator
// -----------------------
export function generateMissionSteps(task: string, mode: MissionMode, kid: KidProfile): MissionStep[] {
  const t = norm(task);
  const objs = extractObjects(task);

  // Strong task-based packs
  if (includesAny(t, ["tooth", "teeth", "brush teeth", "toothbrush"])) return chooseTeethSteps();
  if (includesAny(t, ["wash hands", "clean hands", "soap"])) return chooseWashHandsSteps();

  if (
    includesAny(t, ["toy", "toys"]) &&
    includesAny(t, ["away", "put", "clean up", "cleanup", "tidy", "organize", "out your toys"])
  ) {
    return choosePutToysAwaySteps();
  }

  if (includesAny(t, ["clean", "tidy", "pick up", "pickup", "organize", "room"])) return chooseCleanRoomSteps();
  if (includesAny(t, ["dress", "get dressed", "shirt", "pants"])) return chooseDressedSteps();

  // Mode packs (make “Kids Daily vs Caregiver” feel consistent and not bland)
  if (mode === "help" || includesAny(t, ["help", "hurt", "stuck", "can't", "cannot", "scared"])) return chooseHelpSteps(objs);
  if (mode === "move" || includesAny(t, ["move", "exercise", "jump", "dance", "run"])) return chooseMoveSteps();
  if (mode === "objects" || includesAny(t, ["find", "look for", "objects", "things"])) return chooseObjectsSteps(objs);
  if (mode === "selfcare" || includesAny(t, ["drink", "water", "rest", "snack", "wash face"])) return chooseSelfCareSteps(objs);

  // Calm pack
  if (mode === "calm" || includesAny(t, ["breathe", "breath", "calm", "relax"])) {
    return [
      step(1, "Find a comfy spot", "Sit or stand comfy.", "hold", 2200, undefined, {
        chant: "Comfy spot!",
        praise: "Nice!",
        helpSay: "Sit down or stand still.",
      }),
      step(2, "Hands on belly", "Hands on belly.", "hold", 2200, undefined, {
        chant: "Hands here!",
        praise: "Good!",
        helpSay: "Put hands on tummy.",
      }),
      step(3, "Breathe in", "Breathe in slowly.", "inout", 3200, undefined, {
        chant: "In…",
        praise: "Nice breath!",
        helpSay: "Smell the flower—breathe in.",
      }),
      step(4, "Breathe out", "Breathe out slowly.", "inout", 3200, undefined, {
        chant: "Out…",
        praise: "Good job!",
        helpSay: "Blow the candle—breathe out.",
      }),
      step(5, "Three more breaths", "Three more slow breaths.", "breathe", 5200, undefined, {
        chant: "In… out…",
        praise: "So calm!",
        helpSay: "Do it again—slow.",
      }),
      step(6, "Smile", "Nice calming.", "smile", 1600, undefined, {
        chant: "Smile!",
        praise: "Proud of you!",
        helpSay: "Relax your face.",
        waitMode: "timer",
      }),
    ];
  }

  // Default
  return chooseGenericSteps(task, objs);
}