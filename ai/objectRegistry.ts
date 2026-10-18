// ai/objectRegistry.ts
// ✅ FULL FILE — Yimma Object Registry (v1)
// ✅ Maps routine step text to real object assets
// ✅ First-pass rule engine for routine playback
// ✅ Safe, deterministic, no AI dependency

export type ObjectAsset = {
  key: string;
  label: string;
  category:
    | "bathroom"
    | "bedroom"
    | "calm"
    | "cleaning"
    | "clothing"
    | "kitchen"
    | "school"
    | "toys";
  source: any;
};

export const OBJECTS: Record<string, ObjectAsset> = {
  // bathroom
  toothbrush: {
    key: "toothbrush",
    label: "Toothbrush",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_toothbrush.png"),
  },
  toothpaste: {
    key: "toothpaste",
    label: "Toothpaste",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_toothpaste.png"),
  },
  cup_rinse: {
    key: "cup_rinse",
    label: "Rinse Cup",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_cup_for_rinsing.png"),
  },
  sink: {
    key: "sink",
    label: "Sink",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_sink.png"),
  },
  toilet: {
    key: "toilet",
    label: "Toilet",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_toilet.png"),
  },
  toilet_paper: {
    key: "toilet_paper",
    label: "Toilet Paper",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_toilet_paper.png"),
  },
  towel: {
    key: "towel",
    label: "Towel",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_towel.png"),
  },
  soap: {
    key: "soap",
    label: "Soap",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_bar_soap.png"),
  },
  soap_dispenser: {
    key: "soap_dispenser",
    label: "Soap Dispenser",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_soap_dispenser.png"),
  },
  mirror: {
    key: "mirror",
    label: "Mirror",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_mirror.png"),
  },
  hairbrush: {
    key: "hairbrush",
    label: "Hairbrush",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_hairbrush.png"),
  },
  comb: {
    key: "comb",
    label: "Comb",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_comb.png"),
  },
  bathtub: {
    key: "bathtub",
    label: "Bathtub",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_bathtub.png"),
  },
  shower_head: {
    key: "shower_head",
    label: "Shower Head",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_shower_head.png"),
  },
  shampoo: {
    key: "shampoo",
    label: "Shampoo",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_shampoo_bottle.png"),
  },
  body_wash: {
    key: "body_wash",
    label: "Body Wash",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_body_wash_bottle.png"),
  },
  washcloth: {
    key: "washcloth",
    label: "Washcloth",
    category: "bathroom",
    source: require("../assets/environments/hygiene/object_washcloth.png"),
  },
  step_stool: {
    key: "step_stool",
    label: "Step Stool",
    category: "bathroom",
    source: require("../assets/environments/bathroom/object_step_stool.png"),
  },

  // bedroom
  bed: {
    key: "bed",
    label: "Bed",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_bed.png"),
  },
  pillow: {
    key: "pillow",
    label: "Pillow",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_pillow.png"),
  },
  blanket: {
    key: "blanket",
    label: "Blanket",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_blanket.png"),
  },
  lamp: {
    key: "lamp",
    label: "Lamp",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_bedside_lamp.png"),
  },
  book: {
    key: "book",
    label: "Book",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_book.png"),
  },
  stuffed_animal: {
    key: "stuffed_animal",
    label: "Stuffed Animal",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_stuffed_animal.png"),
  },
  toy_box: {
    key: "toy_box",
    label: "Toy Box",
    category: "bedroom",
    source: require("../assets/environments/bedroom/object_toy_box.png"),
  },

  // calm
  headphones: {
    key: "headphones",
    label: "Headphones",
    category: "calm",
    source: require("../assets/environments/calm/object_headphones.png"),
  },
  weighted_blanket: {
    key: "weighted_blanket",
    label: "Weighted Blanket",
    category: "calm",
    source: require("../assets/environments/calm/object_weighted_blanket.png"),
  },
  calm_jar: {
    key: "calm_jar",
    label: "Calm Jar",
    category: "calm",
    source: require("../assets/environments/calm/object_calm_jar.png"),
  },
  breathing_bubble: {
    key: "breathing_bubble",
    label: "Breathing Bubble",
    category: "calm",
    source: require("../assets/environments/calm/object_breathing_bubble.png"),
  },
  sensory_ball: {
    key: "sensory_ball",
    label: "Sensory Ball",
    category: "calm",
    source: require("../assets/environments/calm/object_sensory_ball.png"),
  },
  fidget_toy: {
    key: "fidget_toy",
    label: "Fidget Toy",
    category: "calm",
    source: require("../assets/environments/calm/object_fidget_toy.png"),
  },
  timer: {
    key: "timer",
    label: "Timer",
    category: "calm",
    source: require("../assets/environments/calm/object_timer.png"),
  },

  // cleaning / toys
  broom: {
    key: "broom",
    label: "Broom",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_broom.png"),
  },
  dustpan: {
    key: "dustpan",
    label: "Dustpan",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_dustpan.png"),
  },
  sponge: {
    key: "sponge",
    label: "Sponge",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_cleaning_sponge.png"),
  },
  laundry_basket: {
    key: "laundry_basket",
    label: "Laundry Basket",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_laundry_basket.png"),
  },
  folded_clothes: {
    key: "folded_clothes",
    label: "Folded Clothes",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_folded_clothes.png"),
  },
  trash_can: {
    key: "trash_can",
    label: "Trash Can",
    category: "cleaning",
    source: require("../assets/environments/cleaning/object_trash_can.png"),
  },
  toy: {
    key: "toy",
    label: "Toy",
    category: "toys",
    source: require("../assets/environments/toys/object_toy.png"),
  },
  toy_car: {
    key: "toy_car",
    label: "Toy Car",
    category: "toys",
    source: require("../assets/environments/toys/object_toy_car.png"),
  },
  building_blocks: {
    key: "building_blocks",
    label: "Blocks",
    category: "toys",
    source: require("../assets/environments/toys/object_building_blocks.png"),
  },
  puzzle_pieces: {
    key: "puzzle_pieces",
    label: "Puzzle Pieces",
    category: "toys",
    source: require("../assets/environments/toys/object_puzzle_pieces.png"),
  },

  // clothing
  shirt: {
    key: "shirt",
    label: "Shirt",
    category: "clothing",
    source: require("../assets/environments/clothing/object_shirt.png"),
  },
  pants: {
    key: "pants",
    label: "Pants",
    category: "clothing",
    source: require("../assets/environments/clothing/object_pants.png"),
  },
  socks: {
    key: "socks",
    label: "Socks",
    category: "clothing",
    source: require("../assets/environments/clothing/object_socks.png"),
  },
  shoes: {
    key: "shoes",
    label: "Shoes",
    category: "clothing",
    source: require("../assets/environments/clothing/object_shoes.png"),
  },
  pajamas: {
    key: "pajamas",
    label: "Pajamas",
    category: "clothing",
    source: require("../assets/environments/clothing/object_pajamas.png"),
  },
  jacket: {
    key: "jacket",
    label: "Jacket",
    category: "clothing",
    source: require("../assets/environments/clothing/object_jacket.png"),
  },
  backpack: {
    key: "backpack",
    label: "Backpack",
    category: "clothing",
    source: require("../assets/environments/school/object_backpack.png"),
  },

  // kitchen
  bowl: {
    key: "bowl",
    label: "Bowl",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_bowl.png"),
  },
  spoon: {
    key: "spoon",
    label: "Spoon",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_spoon.png"),
  },
  fork: {
    key: "fork",
    label: "Fork",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_fork.png"),
  },
  cup: {
    key: "cup",
    label: "Cup",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_cup.png"),
  },
  water_bottle: {
    key: "water_bottle",
    label: "Water Bottle",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_water_bottle.png"),
  },
  lunch_box: {
    key: "lunch_box",
    label: "Lunch Box",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_lunch_box.png"),
  },
  cereal_bowl: {
    key: "cereal_bowl",
    label: "Cereal Bowl",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_cereal_bowl.png"),
  },
  sandwich: {
    key: "sandwich",
    label: "Sandwich",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_sandwich.png"),
  },
  apple: {
    key: "apple",
    label: "Apple",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_apple.png"),
  },
  banana: {
    key: "banana",
    label: "Banana",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_banana.png"),
  },
  milk: {
    key: "milk",
    label: "Milk",
    category: "kitchen",
    source: require("../assets/environments/kitchen/object_milk_carton.png"),
  },

  // school
  notebook: {
    key: "notebook",
    label: "Notebook",
    category: "school",
    source: require("../assets/environments/school/object_notebook.png"),
  },
  pencil: {
    key: "pencil",
    label: "Pencil",
    category: "school",
    source: require("../assets/environments/school/object_pencil.png"),
  },
  crayons: {
    key: "crayons",
    label: "Crayons",
    category: "school",
    source: require("../assets/environments/school/object_crayons.png"),
  },
  colored_pencils: {
    key: "colored_pencils",
    label: "Colored Pencils",
    category: "school",
    source: require("../assets/environments/school/object_colored_pencils.png"),
  },
  glue_stick: {
    key: "glue_stick",
    label: "Glue Stick",
    category: "school",
    source: require("../assets/environments/school/object_glue_stick.png"),
  },
  scissors: {
    key: "scissors",
    label: "Kid-Safe Scissors",
    category: "school",
    source: require("../assets/environments/school/object_kid_safe_scissors.png"),
  },
  chair: {
    key: "chair",
    label: "Chair",
    category: "school",
    source: require("../assets/environments/school/object_chair.png"),
  },
  school_desk: {
    key: "school_desk",
    label: "School Desk",
    category: "school",
    source: require("../assets/environments/school/object_school_desk.png"),
  },
};

const RULES: Array<{ keywords: string[]; objects: string[] }> = [
  { keywords: ["brush teeth", "toothbrush", "toothpaste"], objects: ["toothbrush", "toothpaste", "cup_rinse", "sink"] },
  { keywords: ["bathroom", "toilet", "potty"], objects: ["toilet", "toilet_paper", "sink", "soap_dispenser"] },
  { keywords: ["wash hands", "wash"], objects: ["sink", "soap_dispenser", "towel"] },
  { keywords: ["shower", "bath"], objects: ["bathtub", "shower_head", "shampoo", "body_wash", "washcloth"] },
  { keywords: ["comb hair", "hair", "brush hair"], objects: ["mirror", "hairbrush", "comb"] },

  { keywords: ["get dressed", "dress", "clothes"], objects: ["shirt", "pants", "socks", "shoes"] },
  { keywords: ["pajamas", "bedtime"], objects: ["pajamas", "bed", "pillow", "blanket"] },
  { keywords: ["shoes", "backpack"], objects: ["shoes", "backpack"] },

  { keywords: ["snack", "water", "drink"], objects: ["bowl", "spoon", "water_bottle", "apple", "banana"] },
  { keywords: ["breakfast", "cereal"], objects: ["cereal_bowl", "spoon", "milk"] },
  { keywords: ["lunch"], objects: ["lunch_box", "sandwich", "water_bottle"] },

  { keywords: ["quiet time", "sensory", "calm"], objects: ["headphones", "weighted_blanket", "calm_jar"] },
  { keywords: ["breathe", "breathing"], objects: ["breathing_bubble", "calm_jar"] },
  { keywords: ["timer"], objects: ["timer"] },

  { keywords: ["put toys away", "toys away", "clean up toys"], objects: ["toy", "toy_car", "building_blocks", "toy_box"] },
  { keywords: ["movement break", "move"], objects: ["sensory_ball", "timer"] },
  { keywords: ["clean", "sweep"], objects: ["broom", "dustpan", "trash_can"] },
  { keywords: ["laundry", "fold clothes"], objects: ["laundry_basket", "folded_clothes"] },

  { keywords: ["check backpack", "school", "homework"], objects: ["backpack", "notebook", "pencil"] },
  { keywords: ["draw", "color"], objects: ["crayons", "colored_pencils", "notebook"] },
];

const SCHOOL_OBJECT_KEYS = new Set([
  "backpack",
  "book",
  "notebook",
  "pencil",
  "crayons",
  "colored_pencils",
  "glue_stick",
  "scissors",
  "chair",
  "school_desk",
]);

const CLEANUP_OBJECT_KEYS = new Set([
  "toy",
  "toy_car",
  "building_blocks",
  "puzzle_pieces",
  "toy_box",
  "broom",
  "dustpan",
  "trash_can",
  "laundry_basket",
  "folded_clothes",
]);

function isSchoolFocusedStep(hay: string) {
  return (
    hay.includes("homework") ||
    hay.includes("school") ||
    hay.includes("notebook") ||
    hay.includes("pencil") ||
    hay.includes("worksheet") ||
    hay.includes("desk") ||
    hay.includes("backpack")
  );
}

export function getObjectsForStep(stepTitle?: string, stepTip?: string): ObjectAsset[] {
  const hay = `${String(stepTitle ?? "").toLowerCase()} ${String(stepTip ?? "").toLowerCase()}`.trim();
  if (!hay) return [];

  const keys = new Set<string>();

  for (const rule of RULES) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      rule.objects.forEach((k) => keys.add(k));
    }
  }

  if (isSchoolFocusedStep(hay)) {
    for (const key of [...keys]) {
      if (CLEANUP_OBJECT_KEYS.has(key)) {
        keys.delete(key);
      }
    }

    if (![...keys].some((key) => SCHOOL_OBJECT_KEYS.has(key))) {
      ["notebook", "pencil", "school_desk"].forEach((key) => keys.add(key));
    }
  }

  return [...keys]
    .map((k) => OBJECTS[k])
    .filter(Boolean)
    .slice(0, 4);
}
