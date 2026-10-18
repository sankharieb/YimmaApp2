// ai/missionTaxonomy.ts
// ✅ Mission Taxonomy (v1)
// - Families: mission categories
// - Synonyms: detect intent from user text
// - Objects: for prop + step generation
// - Deterministic + safe defaults

export type MissionFamily =
  | "brush_teeth"
  | "wash_hands"
  | "brush_hair"
  | "shower_bath"
  | "get_dressed"
  | "tidy_room"
  | "put_away_toys"
  | "laundry_basket"
  | "make_bed"
  | "pack_backpack"
  | "shoes_away"
  | "set_table"
  | "clear_table"
  | "wipe_table"
  | "dishes"
  | "trash"
  | "calm"
  | "bedtime"
  | "generic";

export type TaxonomyObject =
  | "toothbrush"
  | "toothpaste"
  | "hairbrush"
  | "comb"
  | "mirror"
  | "soap"
  | "towel"
  | "water"
  | "sink"
  | "shampoo"
  | "bodywash"
  | "clothes"
  | "shirt"
  | "pants"
  | "socks"
  | "shoes"
  | "backpack"
  | "books"
  | "toys"
  | "bed"
  | "laundry"
  | "basket"
  | "trash"
  | "trashcan"
  | "table"
  | "plate"
  | "cup"
  | "fork"
  | "spoon"
  | "napkin"
  | "dishes"
  | "sponge";

export type ParsedHint = {
  family: MissionFamily;
  objects: TaxonomyObject[];
  place?: string;
};

export const FAMILY_SYNONYMS: Record<MissionFamily, string[]> = {
  brush_teeth: ["brush teeth", "brush your teeth", "toothbrush", "tooth paste", "toothpaste", "clean teeth"],
  wash_hands: ["wash hands", "wash your hands", "clean hands", "soap", "handwash"],
  brush_hair: ["brush hair", "brush your hair", "comb hair", "comb", "hairbrush", "detangle", "hair"],
  shower_bath: ["shower", "take a shower", "bath", "take a bath", "wash body", "clean body"],
  get_dressed: ["get dressed", "dress", "put on clothes", "shirt", "pants", "socks", "shoes"],
  tidy_room: ["tidy room", "clean room", "organize room", "pick up room", "room cleanup"],
  put_away_toys: ["put away toys", "clean up toys", "pick up toys", "toys away"],
  laundry_basket: ["laundry", "clothes in basket", "dirty clothes", "hamper", "basket", "put laundry away"],
  make_bed: ["make bed", "fix bed", "bed neat", "tidy bed"],
  pack_backpack: ["pack backpack", "backpack", "school bag", "pack bag", "put books in backpack"],
  shoes_away: ["shoes away", "put shoes away", "shoes in closet", "put shoes where they go"],
  set_table: ["set the table", "set table", "plates", "cups", "forks", "napkins"],
  clear_table: ["clear the table", "clear table", "take dishes", "put dishes away"],
  wipe_table: ["wipe table", "wipe the table", "clean table", "wipe down"],
  dishes: ["wash dishes", "do dishes", "clean dishes", "rinse dishes", "dishwasher"],
  trash: ["take out trash", "throw away", "trash", "garbage", "trash can"],
  calm: ["calm", "relax", "breathe", "breathing", "take a breath", "cool down"],
  bedtime: ["bedtime", "go to bed", "sleep", "night routine"],
  generic: [],
};

export const OBJECT_SYNONYMS: Record<TaxonomyObject, string[]> = {
  toothbrush: ["toothbrush", "brush"],
  toothpaste: ["toothpaste", "paste"],
  hairbrush: ["hairbrush", "brush hair", "brush"],
  comb: ["comb"],
  mirror: ["mirror"],
  soap: ["soap"],
  towel: ["towel"],
  water: ["water"],
  sink: ["sink"],
  shampoo: ["shampoo"],
  bodywash: ["body wash", "bodywash"],
  clothes: ["clothes", "clothing", "outfit"],
  shirt: ["shirt", "t-shirt", "tshirt"],
  pants: ["pants", "shorts"],
  socks: ["socks"],
  shoes: ["shoes", "sneakers"],
  backpack: ["backpack", "bag", "school bag"],
  books: ["books", "homework", "notebook"],
  toys: ["toys", "toy"],
  bed: ["bed", "blanket", "pillow"],
  laundry: ["laundry", "dirty clothes", "clothes"],
  basket: ["basket", "hamper"],
  trash: ["trash", "garbage"],
  trashcan: ["trash can", "trashcan", "bin"],
  table: ["table"],
  plate: ["plate", "plates"],
  cup: ["cup", "cups"],
  fork: ["fork", "forks"],
  spoon: ["spoon", "spoons"],
  napkin: ["napkin", "napkins"],
  dishes: ["dishes", "dish"],
  sponge: ["sponge"],
};

export const DEFAULT_OBJECTS_BY_FAMILY: Record<MissionFamily, TaxonomyObject[]> = {
  brush_teeth: ["toothbrush", "toothpaste", "sink", "water"],
  wash_hands: ["soap", "sink", "water", "towel"],
  brush_hair: ["hairbrush", "mirror"],
  shower_bath: ["water", "soap", "towel", "shampoo", "bodywash"],
  get_dressed: ["shirt", "pants", "socks", "shoes"],
  tidy_room: ["toys", "laundry", "basket", "trashcan"],
  put_away_toys: ["toys"],
  laundry_basket: ["laundry", "basket"],
  make_bed: ["bed"],
  pack_backpack: ["backpack", "books"],
  shoes_away: ["shoes"],
  set_table: ["table", "plate", "cup", "fork", "napkin"],
  clear_table: ["table", "dishes"],
  wipe_table: ["table", "sponge"],
  dishes: ["dishes", "sink", "water", "sponge"],
  trash: ["trash", "trashcan"],
  calm: [],
  bedtime: ["bed", "toothbrush", "water"],
  generic: [],
};

export const PLACE_HINTS: Array<{ contains: string[]; place: string }> = [
  { contains: ["sink", "bathroom"], place: "bathroom" },
  { contains: ["kitchen", "table", "dishes"], place: "kitchen" },
  { contains: ["bed", "pillow", "blanket"], place: "bedroom" },
  { contains: ["backpack", "school"], place: "entry" },
];
