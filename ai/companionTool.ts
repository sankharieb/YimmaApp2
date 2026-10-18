import type {
  YimmaChildProfile,
  YimmaInstructionStyle,
  YimmaSensoryMode,
  YimmaVoiceLanguage,
} from "../domain/coreSpine";

export type CompanionTeachingPattern =
  | "pick_up_object"
  | "put_away_object"
  | "move_body_to_place"
  | "repeat_motion_on_body_part"
  | "activate_object"
  | "wait_and_hold"
  | "ask_for_help"
  | "classroom_social_signal"
  | "put_on_clothing"
  | "transition_step"
  | "generic_small_step";

export type CompanionActionFamily =
  | "body_care"
  | "classroom"
  | "social"
  | "transition"
  | "dressing"
  | "schoolwork"
  | "everyday";

export type CompanionTeachingToolPlan = {
  actionFamily: CompanionActionFamily;
  primaryPattern: CompanionTeachingPattern;
  teachingPatterns: CompanionTeachingPattern[];
  supportStyle: "body_teaching" | "visual_first" | "reassurance_first" | "social_translation";
  plannerMode?: "local_structured" | "cloud_structured";
  locked?: boolean;
  caregiverEdited?: boolean;
  microGoal: string;
  teachLine: string;
  bodyCue: string;
  completionCue: string;
  whyLine: string;
  fallbackCue: string;
};

type BuildArgs = {
  stepTitle?: string;
  stepTip?: string;
  actionId?: string;
  microLabel?: string;
  microSay?: string;
  objectLabel?: string;
  voiceLanguage?: YimmaVoiceLanguage;
  profile?: YimmaChildProfile | null;
  sensoryMode?: YimmaSensoryMode;
  instructionStyle?: YimmaInstructionStyle;
};

function norm(value?: string) {
  return String(value || "").trim().toLowerCase();
}

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function pick(language: YimmaVoiceLanguage | undefined, fi: string, en: string) {
  return language === "fi-FI" ? fi : en;
}

function withArticle(noun: string) {
  const clean = norm(noun);
  if (!clean) return "the item";
  if (clean.startsWith("the ")) return clean;
  const first = clean[0] || "";
  const article = ["a", "e", "i", "o", "u"].includes(first) ? "an" : "a";
  return `${article} ${clean}`;
}

function inferObjectLabel(text: string, fallback?: string) {
  const object = norm(fallback);
  if (object) return object;

  const pairs: Array<[string[], string]> = [
    [["toothbrush", "brush"], "toothbrush"],
    [["toothpaste"], "toothpaste"],
    [["sink", "faucet", "tap"], "sink"],
    [["soap"], "soap"],
    [["shirt"], "shirt"],
    [["pants", "trousers"], "pants"],
    [["socks", "sock"], "socks"],
    [["shoes", "shoe"], "shoes"],
    [["backpack", "bag"], "backpack"],
    [["chair", "seat"], "chair"],
    [["line"], "line spot"],
    [["teacher"], "teacher"],
    [["hand"], "hand"],
  ];

  for (const [terms, label] of pairs) {
    if (includesAny(text, terms)) return label;
  }

  return "item";
}

function inferBodyTarget(text: string) {
  if (includesAny(text, ["top teeth", "upper teeth"])) return "top teeth";
  if (includesAny(text, ["bottom teeth", "lower teeth"])) return "bottom teeth";
  if (includesAny(text, ["front teeth"])) return "front teeth";
  if (includesAny(text, ["teeth", "tooth"])) return "teeth";
  if (includesAny(text, ["mouth"])) return "mouth";
  if (includesAny(text, ["palms"])) return "palms";
  if (includesAny(text, ["thumbs"])) return "thumbs";
  if (includesAny(text, ["fingers"])) return "fingers";
  if (includesAny(text, ["hands", "hand"])) return "hands";
  if (includesAny(text, ["arms", "arm"])) return "arm";
  if (includesAny(text, ["shirt"])) return "shirt opening";
  if (includesAny(text, ["pants"])) return "pant legs";
  if (includesAny(text, ["socks"])) return "feet";
  if (includesAny(text, ["shoes"])) return "feet";
  return "";
}

function inferActionFamily(text: string, actionId: string): CompanionActionFamily {
  if (
    includesAny(text, ["brush", "wash", "bathroom", "toilet", "rinse", "soap", "teeth"]) ||
    includesAny(actionId, ["brush", "wash", "bathroom"])
  ) {
    return "body_care";
  }
  if (
    includesAny(text, ["shirt", "pants", "socks", "shoes", "dress", "backpack"]) ||
    includesAny(actionId, ["dress", "shoes", "backpack"])
  ) {
    return "dressing";
  }
  if (
    includesAny(text, ["homework", "schoolwork", "question", "answer", "read", "write"]) ||
    includesAny(actionId, ["homework"])
  ) {
    return "schoolwork";
  }
  if (
    includesAny(text, ["teacher", "line", "raise your hand", "my turn", "listen", "look at"]) ||
    includesAny(actionId, ["classroom"])
  ) {
    return "classroom";
  }
  if (includesAny(text, ["help", "turn", "friend", "teacher"])) {
    return "social";
  }
  if (includesAny(text, ["come here", "go to", "move to", "transition", "wait", "stop"])) {
    return "transition";
  }
  return "everyday";
}

function inferPrimaryPattern(text: string, actionId: string): CompanionTeachingPattern {
  if (includesAny(text, ["wait", "hold", "stay here", "pause"])) return "wait_and_hold";
  if (includesAny(text, ["ask for help", "need help", "help me"])) return "ask_for_help";
  if (includesAny(text, ["raise your hand", "my turn", "listen", "look at teacher", "line up"])) {
    return "classroom_social_signal";
  }
  if (includesAny(text, ["pick up", "take", "get", "find"])) return "pick_up_object";
  if (includesAny(text, ["put away", "put back", "return", "set down"])) return "put_away_object";
  if (includesAny(text, ["put on", "wear", "dress"])) return "put_on_clothing";
  if (includesAny(text, ["turn on", "turn off", "open", "close", "press", "flush"])) return "activate_object";
  if (includesAny(text, ["brush", "wash", "rub", "rinse", "scrub", "wipe"])) return "repeat_motion_on_body_part";
  if (includesAny(text, ["come here", "go to", "move", "walk", "sit down", "stand up"])) return "move_body_to_place";
  if (includesAny(actionId, ["brush", "wash", "bathroom", "dress", "classroom", "homework"])) {
    return "transition_step";
  }
  return "generic_small_step";
}

function buildPatternLines(args: {
  language?: YimmaVoiceLanguage;
  pattern: CompanionTeachingPattern;
  family: CompanionActionFamily;
  objectLabel: string;
  bodyTarget: string;
  rawText: string;
}) {
  const { language, pattern, family, objectLabel, bodyTarget, rawText } = args;
  const objectPhrase = withArticle(objectLabel);
  const target = bodyTarget || "this part";

  switch (pattern) {
    case "pick_up_object":
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "ota valeine valmiiksi", "get the tool ready"),
        teachLine: pick(
          language,
          `Etsi ${objectLabel} ja ota se kateesi.`,
          `Find ${objectPhrase} and get it into your hand.`
        ),
        bodyCue: pick(
          language,
          `Pida ${objectLabel} kasissasi valmiina seuraavaa osaa varten.`,
          `Keep the ${objectLabel} in your hand and ready for the next part.`
        ),
        completionCue: pick(
          language,
          `${objectLabel} on valmiina kadessasi`,
          `the ${objectLabel} is ready in your hand`
        ),
        whyLine: pick(
          language,
          `Tama valmistaa kehon seuraavaan pieneen vaiheeseen.`,
          `This gets your body ready for the next small step.`
        ),
        fallbackCue: pick(
          language,
          `voit koskea ${objectLabel} ensin ja nostaa sen sitten`,
          `you can touch the ${objectLabel} first and then pick it up`
        ),
      };
    case "put_away_object":
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "palauta valeine paikalleen", "return the tool to its place"),
        teachLine: pick(
          language,
          `Vie ${objectLabel} takaisin omalle paikalleen.`,
          `Bring the ${objectLabel} back to its place.`
        ),
        bodyCue: pick(
          language,
          `Laske se rauhallisesti alas kun olet oikeassa kohdassa.`,
          `Set it down gently when you are at the right spot.`
        ),
        completionCue: pick(
          language,
          `${objectLabel} on takaisin paikallaan`,
          `the ${objectLabel} is back in its place`
        ),
        whyLine: pick(
          language,
          `Takaisin laittaminen auttaa seuraavaa kertaa tuntumaan helpommalta.`,
          `Putting it back helps next time feel easier.`
        ),
        fallbackCue: pick(
          language,
          `voit vieda sen ensin lahelle omaa paikkaansa`,
          `you can move it close to its place first`
        ),
      };
    case "move_body_to_place":
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "siirra keho oikeaan paikkaan", "move your body to the right place"),
        teachLine: pick(
          language,
          `Liikuta kehoasi kohti ${objectLabel}.`,
          `Move your body toward the ${objectLabel}.`
        ),
        bodyCue: pick(
          language,
          `Ota yksi pieni askel kerrallaan kunnes kehosi pysahtyy sinne.`,
          `Take one small step at a time until your body stops there.`
        ),
        completionCue: pick(
          language,
          `kehosi on ${objectLabel}ssa`,
          `your body is at the ${objectLabel}`
        ),
        whyLine: pick(
          language,
          `Oikeaan paikkaan meneminen kertoo keholle mita tapahtuu seuraavaksi.`,
          `Getting to the right place tells your body what happens next.`
        ),
        fallbackCue: pick(
          language,
          `voit tehda vain yhden askeleen ensin`,
          `you can do just one step first`
        ),
      };
    case "repeat_motion_on_body_part":
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "tee pieni puhdistusliike", "do one small cleaning motion"),
        teachLine: pick(
          language,
          family === "body_care" && includesAny(rawText, ["brush"])
            ? `Vie ${objectLabel} kohtaan ${target} ja tee pieniä hitaita liikkeitä.`
            : `Tee pieniä hitaita liikkeitä kohdassa ${target}.`,
          family === "body_care" && includesAny(rawText, ["brush"])
            ? `Move the ${objectLabel} to your ${target} and make small slow movements.`
            : `Make small slow movements on the ${target}.`
        ),
        bodyCue: pick(
          language,
          `Pida huomio vain kohdassa ${target} taman yhden osan ajan.`,
          `Keep your attention on just the ${target} for this one part.`
        ),
        completionCue: pick(
          language,
          `${target} on saanut oman vuoronsa`,
          `the ${target} has had its turn`
        ),
        whyLine: pick(
          language,
          `Tama auttaa puhdistamaan yhden selkean kehon osan kerrallaan.`,
          `This helps clean one clear body part at a time.`
        ),
        fallbackCue: pick(
          language,
          `voit aloittaa yhdesta pienesta kohdasta ensin`,
          `you can start with one small section first`
        ),
      };
    case "activate_object":
      return {
        supportStyle: "visual_first" as const,
        microGoal: pick(language, "kaynnista tai muuta valeineen tila", "change the tool to the next state"),
        teachLine: pick(
          language,
          `Vie kasi ${objectLabel}lle ja tee yksi pieni painallus tai kaanto.`,
          `Move your hand to the ${objectLabel} and do one small press or turn.`
        ),
        bodyCue: pick(
          language,
          `Pysahdy kun huomaat etta asia on vaihtunut.`,
          `Stop when you notice the state has changed.`
        ),
        completionCue: pick(
          language,
          `${objectLabel} on muuttunut seuraavaan vaiheeseen`,
          `the ${objectLabel} has changed into the next step`
        ),
        whyLine: pick(
          language,
          `Tama auttaa valmistelemaan seuraavan pienen osan.`,
          `This prepares the next small part.`
        ),
        fallbackCue: pick(
          language,
          `voit kokeilla vain pienta liiketta ensin`,
          `you can try one tiny movement first`
        ),
      };
    case "wait_and_hold":
      return {
        supportStyle: "reassurance_first" as const,
        microGoal: pick(language, "pysy tassa rauhassa", "stay here calmly"),
        teachLine: pick(
          language,
          `Pida kehosi tassa yhden rauhallisen hetken ajan.`,
          `Keep your body here for one calm moment.`
        ),
        bodyCue: pick(
          language,
          `Sinun ei tarvitse tehda seuraavaa osaa viela.`,
          `You do not need to do the next part yet.`
        ),
        completionCue: pick(
          language,
          `kehosi pysyi tassa hetken`,
          `your body stayed here for a moment`
        ),
        whyLine: pick(
          language,
          `Odottaminenkin on oikea taito.`,
          `Waiting is a real skill too.`
        ),
        fallbackCue: pick(
          language,
          `voit odottaa vain yhden hengityksen verran ensin`,
          `you can wait for one breath first`
        ),
      };
    case "ask_for_help":
      return {
        supportStyle: "social_translation" as const,
        microGoal: pick(language, "kerro etta tarvitset apua", "show that you need help"),
        teachLine: pick(
          language,
          `Katso auttajaa ja sano tai nayta etta tarvitset apua.`,
          `Look at the helper and say or show that you need help.`
        ),
        bodyCue: pick(
          language,
          `Voit osoittaa vaikeaa kohtaa jos sanat tuntuvat raskailta.`,
          `You can point to the hard part if words feel heavy.`
        ),
        completionCue: pick(
          language,
          `toinen ihminen huomasi etta tarvitset apua`,
          `another person noticed that you need help`
        ),
        whyLine: pick(
          language,
          `Avun pyytaminen auttaa vaikean kohdan liikkumaan eteenpain.`,
          `Asking for help moves the hard part forward.`
        ),
        fallbackCue: pick(
          language,
          `voit sanoa vain apua tai nayttaa kohtaa`,
          `you can just say help or point to the part`
        ),
      };
    case "classroom_social_signal":
      return {
        supportStyle: "social_translation" as const,
        microGoal: pick(language, "tee yksi selkea koulumerkki", "do one clear school signal"),
        teachLine: pick(
          language,
          `Tee nyt yksi selkea koululiike.`,
          `Do one clear school movement now.`
        ),
        bodyCue: pick(
          language,
          includesAny(rawText, ["raise your hand"])
            ? `Nosta kasi ylos niin etta muut voivat nahda sen.`
            : includesAny(rawText, ["listen"])
              ? `Anna kehosi pysahtya ja korvien kuunnella.`
              : includesAny(rawText, ["look at teacher"])
                ? `Anna silmien katsoa opettajaa hetken.`
                : `Pidä keho rauhallisena taman yhden merkin ajan.`,
          includesAny(rawText, ["raise your hand"])
            ? `Lift your hand where other people can see it.`
            : includesAny(rawText, ["listen"])
              ? `Let your body get still and let your ears listen.`
              : includesAny(rawText, ["look at teacher"])
                ? `Let your eyes look at the teacher for a moment.`
                : `Keep your body calm for this one signal.`
        ),
        completionCue: pick(
          language,
          `kouluviesti tuli nakyviin`,
          `the school signal was shown`
        ),
        whyLine: pick(
          language,
          `Tama auttaa muita ihmisia tietamaan mita tarvitset tai mita olet tekemassa.`,
          `This helps other people know what you need or what you are doing.`
        ),
        fallbackCue: pick(
          language,
          `voit tehda vain yhden pienen koulumerkin ensin`,
          `you can do just one small school signal first`
        ),
      };
    case "put_on_clothing":
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "auta vaate keholle", "help the clothing onto your body"),
        teachLine: pick(
          language,
          `Vie ${objectLabel} rauhassa kohti kohtaa ${target}.`,
          `Move the ${objectLabel} calmly toward the ${target}.`
        ),
        bodyCue: pick(
          language,
          `Tee vain yksi pukeutumisliike kerrallaan.`,
          `Do only one dressing movement at a time.`
        ),
        completionCue: pick(
          language,
          `${objectLabel} on paremmin paikallaan`,
          `the ${objectLabel} is more on your body now`
        ),
        whyLine: pick(
          language,
          `Yksi vaatekappale kerrallaan tekee pukeutumisesta selkeampaa.`,
          `One clothing piece at a time makes dressing clearer.`
        ),
        fallbackCue: pick(
          language,
          `voit aloittaa yhdesta aukosta tai yhdesta jalasta ensin`,
          `you can start with one opening or one leg first`
        ),
      };
    case "transition_step":
      return {
        supportStyle: "reassurance_first" as const,
        microGoal: pick(language, "aloita seuraava pieni osa", "start the next small part"),
        teachLine: pick(
          language,
          `Tee nyt vain seuraava pieni osa.`,
          `Do only the next small part now.`
        ),
        bodyCue: pick(
          language,
          `Sinun ei tarvitse tehda koko tehtavaa kerralla.`,
          `You do not need to do the whole task at once.`
        ),
        completionCue: pick(
          language,
          `seuraava pieni osa alkoi`,
          `the next small part started`
        ),
        whyLine: pick(
          language,
          `Pieni alku auttaa isoa tehtavaa tuntumaan turvallisemmalta.`,
          `A small start helps a big task feel safer.`
        ),
        fallbackCue: pick(
          language,
          `voit aloittaa vain pysahtymalla oikeaan paikkaan`,
          `you can start just by stopping in the right place`
        ),
      };
    default:
      return {
        supportStyle: "body_teaching" as const,
        microGoal: pick(language, "tee yksi pieni vaihe", "do one small step"),
        teachLine: pick(
          language,
          `Tee vain tama yksi pieni vaihe nyt.`,
          `Do just this one small step now.`
        ),
        bodyCue: pick(
          language,
          `Pidä huomio vain tässä yhdessä osassa.`,
          `Keep your attention on just this one part.`
        ),
        completionCue: pick(
          language,
          `tama pieni osa on valmis`,
          `this small part is done`
        ),
        whyLine: pick(
          language,
          `Yksi pieni vaihe auttaa isoa tehtavaa etenemaan.`,
          `One small step helps a big task move forward.`
        ),
        fallbackCue: pick(
          language,
          `voit aloittaa vain katsomalla kohtaa ensin`,
          `you can start just by looking at the part first`
        ),
      };
  }
}

function adaptTeachingPlan(
  plan: CompanionTeachingToolPlan,
  args: BuildArgs
): CompanionTeachingToolPlan {
  const instructionStyle =
    args.instructionStyle ||
    args.profile?.communicationPreferences?.instructionStyle ||
    "balanced";
  const sensoryMode =
    args.sensoryMode ||
    args.profile?.regulationProfile?.sensoryMode ||
    "balanced";
  const primaryModes = args.profile?.communicationPreferences?.primaryModes || [];
  const usesVisualSupports = Boolean(args.profile?.communicationPreferences?.usesVisualSupports);
  const pace = args.profile?.communicationPreferences?.routinePace || "steady";
  const caregiverTune = args.profile?.learningProfile?.companionAdaptation;
  const strictness = caregiverTune?.teachingStrictness || "balanced";
  const warningPreferences = caregiverTune?.warningPreferences || {};
  const visualFirst =
    instructionStyle === "visual_first" ||
    usesVisualSupports ||
    Boolean(caregiverTune?.moreVisual);
  const gestureLed = primaryModes.includes("gesture") || primaryModes.includes("choice_board");
  const lowLanguage =
    sensoryMode === "low_stimulation" ||
    pace === "extra_gentle" ||
    Boolean(caregiverTune?.fewerWords);

  let next = { ...plan };
  const wantsConcrete =
    strictness === "more_concrete" || warningPreferences.abstract_language === "accept";
  const prefersNatural =
    strictness === "more_natural" && warningPreferences.abstract_language !== "accept";
  const shouldShortenMore =
    warningPreferences.too_many_words === "accept" || strictness === "more_concrete";
  const shouldKeepNaturalLength =
    warningPreferences.too_many_words === "dismiss" || strictness === "more_natural";
  const shouldStrengthenCompletion =
    warningPreferences.unclear_completion === "accept" || strictness === "more_concrete";
  const shouldAddBodyMovement =
    warningPreferences.not_enough_body_movement_language === "accept" ||
    caregiverTune?.moreBodyCues ||
    strictness === "more_concrete";
  const shouldReduceIdeaDensity =
    warningPreferences.too_many_ideas_in_teach_line === "accept" ||
    strictness === "more_concrete";

  if (visualFirst) {
    next.supportStyle = "visual_first";
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? `Katso ensin ${args.objectLabel || plan.microGoal}.`
        : `Look at ${args.objectLabel || "this part"} first.`;
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? "Tee sitten yksi pieni liike."
        : "Then do one small movement.";
  }

  if (wantsConcrete) {
    next.supportStyle =
      next.supportStyle === "social_translation" ? next.supportStyle : "body_teaching";
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? `Katso ${args.objectLabel || "tata kohtaa"} ensin. Tee sitten yksi selkea liike.`
        : `Look at ${args.objectLabel || "this part"} first. Then do one clear movement.`;
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? "Liikuta vain yhta kehon osaa kerrallaan."
        : "Move only one body part at a time.";
  } else if (prefersNatural && next.supportStyle !== "social_translation") {
    next.whyLine =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(`${next.whyLine} Tama voi tuntua rauhallisemmalta nain.`, next.whyLine)
        : firstShortClause(
            `${next.whyLine} This can feel calmer when it stays simple.`,
            next.whyLine
          );
  }

  if (gestureLed && next.primaryPattern === "ask_for_help") {
    next.supportStyle = "social_translation";
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? "Nayta tai osoita vaikea kohta auttajalle."
        : "Show or point to the hard part to the helper.";
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? "Sanoja ei tarvitse olla monta."
        : "You do not need many words.";
  }

  if (shouldAddBodyMovement) {
    next.supportStyle = next.supportStyle === "social_translation" ? next.supportStyle : "body_teaching";
    next.bodyCue = args.voiceLanguage === "fi-FI"
      ? firstShortClause(
          `${next.bodyCue || ""} Tee yksi pieni kehon liike kerrallaan.`,
          "Tee yksi pieni kehon liike kerrallaan."
        )
      : firstShortClause(
          `${next.bodyCue || ""} Do one small body movement at a time.`,
          "Do one small body movement at a time."
        );
  }

  if (caregiverTune?.moreReassurance) {
    next.fallbackCue =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(
            `${next.fallbackCue || ""} Voit aloittaa pienemmin ja Yimma pysyy kanssasi.`,
            "Voit aloittaa pienemmin."
          )
        : firstShortClause(
            `${next.fallbackCue || ""} You can start smaller and Yimma will stay with you.`,
            "You can start smaller."
          );
  }

  if (lowLanguage) {
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.teachLine, "Tee pieni osa.")
        : firstShortClause(next.teachLine, "Do one small part.");
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.bodyCue, "Yksi liike kerrallaan.")
        : firstShortClause(next.bodyCue, "One movement at a time.");
    next.whyLine =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.whyLine, "Tama auttaa.")
        : firstShortClause(next.whyLine, "This helps.");
    next.fallbackCue =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.fallbackCue, "Voit aloittaa pienemmin.")
        : firstShortClause(next.fallbackCue, "You can start smaller.");
  }

  if (shouldShortenMore && !shouldKeepNaturalLength) {
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.teachLine, "Tee yksi pieni osa.")
        : firstShortClause(next.teachLine, "Do one small part.");
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.bodyCue, "Yksi kehon liike.")
        : firstShortClause(next.bodyCue, "One body movement.");
    next.completionCue =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.completionCue, "Valmis kun tama osa on paikallaan.")
        : firstShortClause(next.completionCue, "Done when this part is in place.");
  }

  if (shouldReduceIdeaDensity) {
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? firstShortClause(next.teachLine, "Tee yksi pieni osa.")
        : firstShortClause(next.teachLine, "Do one small part.");
  }

  if (shouldStrengthenCompletion) {
    const completionCore = firstShortClause(
      next.completionCue,
      args.voiceLanguage === "fi-FI" ? "tama osa on paikallaan" : "this part is in place"
    ).replace(/[.!?]+$/, "");
    next.completionCue =
      args.voiceLanguage === "fi-FI"
        ? `Valmis kun ${completionCore}.`
        : `You are done when ${completionCore}.`;
  }

  if (
    sensoryMode === "low_stimulation" &&
    (next.primaryPattern === "wait_and_hold" || next.primaryPattern === "transition_step")
  ) {
    next.supportStyle = "reassurance_first";
    next.teachLine =
      args.voiceLanguage === "fi-FI"
        ? "Pysy tassa rauhassa."
        : "Stay here calmly.";
    next.bodyCue =
      args.voiceLanguage === "fi-FI"
        ? "Seuraavaa osaa ei tarvitse tehda viela."
        : "You do not need the next part yet.";
  }

  return next;
}

function firstShortClause(text: string, fallback: string) {
  const clean = String(text || "").trim();
  if (!clean) return fallback;
  const match = clean.match(/^.*?[.!?](?:\s|$)/);
  const first = (match?.[0] || clean).trim();
  if (first.length <= 42) return first;
  const words = first.split(/\s+/).slice(0, 7).join(" ").trim();
  return words ? `${words}.` : fallback;
}

export function buildCompanionTeachingTool(args: BuildArgs): CompanionTeachingToolPlan {
  const rawText = [
    norm(args.stepTitle),
    norm(args.stepTip),
    norm(args.actionId),
    norm(args.microLabel),
    norm(args.microSay),
    norm(args.objectLabel),
  ]
    .filter(Boolean)
    .join(" ");
  const actionId = norm(args.actionId);
  const objectLabel = inferObjectLabel(rawText, args.objectLabel || args.microLabel);
  const bodyTarget = inferBodyTarget(rawText);
  const actionFamily = inferActionFamily(rawText, actionId);
  const primaryPattern = inferPrimaryPattern(rawText, actionId);

  const teachingPatterns: CompanionTeachingPattern[] = [primaryPattern];
  if (actionFamily === "body_care" && !teachingPatterns.includes("repeat_motion_on_body_part")) {
    teachingPatterns.push("repeat_motion_on_body_part");
  }
  if (actionFamily === "classroom" && !teachingPatterns.includes("classroom_social_signal")) {
    teachingPatterns.push("classroom_social_signal");
  }
  if (actionFamily === "transition" && !teachingPatterns.includes("transition_step")) {
    teachingPatterns.push("transition_step");
  }

  const lines = buildPatternLines({
    language: args.voiceLanguage,
    pattern: primaryPattern,
    family: actionFamily,
    objectLabel,
    bodyTarget,
    rawText,
  });

  return adaptTeachingPlan(
    {
      actionFamily,
      primaryPattern,
      teachingPatterns,
      ...lines,
    },
    args
  );
}
