import type { RoutineActionId } from "./routineVisuals";

export type RoutineCoachingCue = {
  id: string;
  atSec: number;
  text: string;
};

const YIMMA_START_LINE = "Aloitetaan.";
const YIMMA_SLOW_LINE = "";
const YIMMA_PRAISE_LINE = "Hyva tyo.";

function withYimmaTone(text: string, lead?: string, close?: string) {
  return [lead, text, close].filter(Boolean).join(" ");
}

export function getMicroActionCoachingLine(args: {
  actionId: RoutineActionId;
  microActionId?: string;
  objectLabel?: string;
}): string {
  const id = String(args.microActionId || "").toLowerCase();
  const objectLabel = String(args.objectLabel || "this part").trim().toLowerCase();

  if (args.actionId === "wash_hands") {
    if (id.includes("go_to_sink")) return withYimmaTone("Going straight to the sink helps your body get ready for the next steps.", YIMMA_START_LINE);
    if (id.includes("turn_on_faucet")) return withYimmaTone("A small amount of water is enough. We just need clean running water.", YIMMA_SLOW_LINE);
    if (id.includes("wet_hands")) return withYimmaTone("Wet hands help the soap spread across your skin more easily.", YIMMA_SLOW_LINE);
    if (id.includes("get_soap")) return withYimmaTone("Soap helps loosen dirt and germs so they can wash away.", YIMMA_START_LINE);
    if (id.includes("rub_palms")) return withYimmaTone("Palm to palm is a strong start because those parts touch many things.", YIMMA_SLOW_LINE);
    if (id.includes("rub_backs")) return withYimmaTone("The backs of hands get touched too, so they need soap as well.", YIMMA_SLOW_LINE);
    if (id.includes("rub_fingers")) return withYimmaTone("Between fingers is important because germs can hide in tiny spaces.", YIMMA_SLOW_LINE);
    if (id.includes("rub_thumbs")) return withYimmaTone("Thumbs are easy to miss, so give both thumbs a turn.", YIMMA_SLOW_LINE);
    if (id.includes("rub_wrists")) return withYimmaTone("Washing a little past the hands helps finish the clean-up.", YIMMA_SLOW_LINE);
    if (id.includes("rinse")) return withYimmaTone("Rinsing carries the soap, dirt, and germs off your hands.", YIMMA_PRAISE_LINE);
    if (id.includes("turn_off_faucet")) return withYimmaTone("Turning the water off means this step is almost done.", YIMMA_PRAISE_LINE);
    if (id.includes("dry")) return withYimmaTone("Dry hands help stop germs from sticking around on wet skin.", YIMMA_PRAISE_LINE);
  }

  if (args.actionId === "brush_teeth") {
    if (id.includes("pick_toothbrush")) return withYimmaTone("Holding the toothbrush first helps your body get ready for brushing.", YIMMA_START_LINE);
    if (id.includes("pick_toothpaste")) return withYimmaTone("A small bit of toothpaste is enough to help clean your teeth.", YIMMA_SLOW_LINE);
    if (id.includes("add_toothpaste")) return withYimmaTone("You only need a little toothpaste. Small is strong.", YIMMA_SLOW_LINE);
    if (id.includes("top_teeth")) return withYimmaTone("Brushing the top teeth helps clean food and sugar away.", YIMMA_SLOW_LINE);
    if (id.includes("bottom_teeth")) return withYimmaTone("Bottom teeth need the same care as the top ones.", YIMMA_SLOW_LINE);
    if (id.includes("front_teeth")) return withYimmaTone("Front teeth help with biting and smiling, so they matter too.", YIMMA_SLOW_LINE);
    if (id.includes("spit")) return withYimmaTone("Spitting into the sink helps clear the toothpaste out of your mouth.", YIMMA_PRAISE_LINE);
    if (id.includes("rinse_mouth")) return withYimmaTone("Rinsing leaves your mouth feeling fresh and clean.", YIMMA_PRAISE_LINE);
    if (id.includes("rinse_brush")) return withYimmaTone("A clean toothbrush is ready for the next brushing time.", YIMMA_PRAISE_LINE);
    if (id.includes("put_away")) return withYimmaTone("Putting the toothbrush back keeps your space ready for next time.", YIMMA_PRAISE_LINE);
  }

  if (args.actionId === "homework_focus") {
    if (id.includes("find_desk")) return withYimmaTone("A steady spot can help your brain feel more ready to focus.", YIMMA_START_LINE);
    if (id.includes("open_notebook")) return withYimmaTone("Opening to the right page helps shrink the job into one clear start.", YIMMA_SLOW_LINE);
    if (id.includes("pick_pencil")) return withYimmaTone("Having your pencil ready means your body can stay with the task.", YIMMA_SLOW_LINE);
    if (id.includes("start_first_part")) return withYimmaTone("Starting the first small part is often the hardest and bravest step.", YIMMA_PRAISE_LINE);
  }

  if (args.actionId === "cleanup_toys") {
    if (id.includes("find_toy")) return withYimmaTone("Looking for one item first makes cleaning feel smaller and easier.", YIMMA_START_LINE);
    if (id.includes("pick_toy") || id.includes("pick_blocks")) return withYimmaTone("One item at a time is still real cleaning progress.", YIMMA_SLOW_LINE);
    if (id.includes("put_away")) return withYimmaTone("Putting things back where they belong helps the room feel calm.", YIMMA_PRAISE_LINE);
  }

  if (args.actionId === "bathroom_toilet") {
    if (id.includes("toilet_paper")) return withYimmaTone("Wiping carefully helps your body stay clean and comfortable.", YIMMA_SLOW_LINE);
    if (id.includes("flush")) return withYimmaTone("Flushing helps keep the bathroom ready for the next person.", YIMMA_PRAISE_LINE);
    if (id.includes("get_soap") || id.includes("rub_hands") || id.includes("rinse_hands")) {
      return withYimmaTone("Washing hands after the bathroom helps stop germs from spreading.", YIMMA_SLOW_LINE);
    }
  }

  if (args.actionId === "calm_breathing") {
    if (id.includes("breathe_in")) return withYimmaTone("Breathing in slowly can help your body feel steady.", YIMMA_SLOW_LINE);
    if (id.includes("breathe_out")) return withYimmaTone("Long slow breaths out can help your muscles soften.", YIMMA_SLOW_LINE);
    if (id.includes("repeat")) return withYimmaTone("Repeating one more calm breath helps your body practice settling.", YIMMA_PRAISE_LINE);
  }

  return withYimmaTone(
    `${objectLabel.charAt(0).toUpperCase()}${objectLabel.slice(1)} matters in this step, and taking your time is okay.`,
    YIMMA_SLOW_LINE
  );
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function uniqueSortedSeconds(values: number[], totalSec: number) {
  const out: number[] = [];
  const seen = new Set<number>();

  for (const raw of values) {
    const sec = clamp(Math.round(raw), 4, Math.max(4, totalSec - 2));
    if (seen.has(sec)) continue;
    seen.add(sec);
    out.push(sec);
  }

  return out.sort((a, b) => a - b);
}

function buildCues(
  prefix: string,
  totalSec: number,
  lines: string[],
  preferredMoments?: number[]
): RoutineCoachingCue[] {
  if (totalSec <= 5 || !lines.length) return [];

  const fallbackMoments = [
    totalSec * 0.28,
    totalSec * 0.56,
    totalSec * 0.82,
  ];
  const moments = uniqueSortedSeconds(preferredMoments?.length ? preferredMoments : fallbackMoments, totalSec);

  return moments.slice(0, lines.length).map((atSec, index) => ({
    id: `${prefix}_${index + 1}`,
    atSec,
    text: lines[index],
  }));
}

function washHandsCues(totalSec: number) {
  return buildCues(
      "wash_hands",
      totalSec,
      [
      withYimmaTone("Soap helps lift dirt and germs off your hands.", YIMMA_START_LINE),
      withYimmaTone("Rub your palms and the backs of your hands together.", YIMMA_SLOW_LINE),
      withYimmaTone("Go between your fingers too. Tiny spaces can hold germs.", YIMMA_SLOW_LINE),
      withYimmaTone("Clean hands help protect your eyes, mouth, food, and other people.", YIMMA_PRAISE_LINE),
      ],
    [7, 16, 28]
  );
}

function brushTeethCues(totalSec: number) {
  return buildCues(
      "brush_teeth",
      totalSec,
      [
      withYimmaTone("Brushing helps clean away food and sugar from your teeth.", YIMMA_START_LINE),
      withYimmaTone("Move gently across the front, top, and bottom teeth.", YIMMA_SLOW_LINE),
      withYimmaTone("Clean teeth help keep your mouth healthy and your breath fresh.", YIMMA_SLOW_LINE),
      withYimmaTone("Each little brushing motion helps protect your smile.", YIMMA_PRAISE_LINE),
      ],
    [7, 17, 30]
  );
}

function homeworkCues(totalSec: number) {
  return buildCues(
      "homework_focus",
      totalSec,
      [
      withYimmaTone("Starting one small part helps your brain feel ready.", YIMMA_START_LINE),
      withYimmaTone("You do not have to finish everything at once. One problem at a time works.", YIMMA_SLOW_LINE),
      withYimmaTone("Practice helps your brain remember and get stronger.", YIMMA_SLOW_LINE),
      withYimmaTone("Checking your work helps you notice what you already know.", YIMMA_PRAISE_LINE),
      ],
    [8, 22, 40]
  );
}

function cleanupCues(totalSec: number) {
  return buildCues(
      "cleanup_toys",
      totalSec,
      [
      withYimmaTone("Picking up one thing at a time makes cleaning easier.", YIMMA_START_LINE),
      withYimmaTone("Putting objects back in their place helps your room feel calm.", YIMMA_SLOW_LINE),
      withYimmaTone("A clean space makes it easier to find what you need later.", YIMMA_SLOW_LINE),
      withYimmaTone("Every item you put away is real progress.", YIMMA_PRAISE_LINE),
      ],
    [8, 19, 31]
  );
}

function calmBreathingCues(totalSec: number) {
  return buildCues(
      "calm_breathing",
      totalSec,
      [
      withYimmaTone("Slow breaths can help your body feel safer and softer.", YIMMA_START_LINE),
      withYimmaTone("Breathing out slowly tells your body it can settle.", YIMMA_SLOW_LINE),
      withYimmaTone("A calm body can listen, learn, and try again.", YIMMA_PRAISE_LINE),
      ],
    [6, 14, 24]
  );
}

function bathroomCues(totalSec: number) {
  return buildCues(
      "bathroom_toilet",
      totalSec,
      [
      withYimmaTone("Bathroom steps help keep your body clean and cared for.", YIMMA_START_LINE),
      withYimmaTone("Taking each part in order helps your body know what comes next.", YIMMA_SLOW_LINE),
      withYimmaTone("Washing hands at the end helps stop germs from spreading.", YIMMA_SLOW_LINE),
      withYimmaTone("You are taking care of your body one safe step at a time.", YIMMA_PRAISE_LINE),
      ],
    [8, 19, 31]
  );
}

function genericCues(totalSec: number, stepTitle: string) {
  return buildCues(
      "generic",
      totalSec,
      [
      withYimmaTone(`You are working on ${stepTitle}. One small part at a time is enough.`, YIMMA_START_LINE),
      withYimmaTone("Small actions add up to a full success.", YIMMA_SLOW_LINE),
      withYimmaTone("Taking your time can still be strong progress.", YIMMA_PRAISE_LINE),
    ]
  );
}

export function buildRoutineCoachingCues(args: {
  actionId: RoutineActionId;
  totalSec: number;
  stepTitle: string;
}): RoutineCoachingCue[] {
  switch (args.actionId) {
    case "wash_hands":
      return washHandsCues(args.totalSec);
    case "brush_teeth":
      return brushTeethCues(args.totalSec);
    case "homework_focus":
      return homeworkCues(args.totalSec);
    case "cleanup_toys":
      return cleanupCues(args.totalSec);
    case "calm_breathing":
      return calmBreathingCues(args.totalSec);
    case "bathroom_toilet":
      return bathroomCues(args.totalSec);
    default:
      return genericCues(args.totalSec, args.stepTitle);
  }
}
