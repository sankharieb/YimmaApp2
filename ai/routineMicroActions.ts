import type { YimmaVoiceLanguage } from "../domain/coreSpine";

export type MicroAction = {
  id: string;
  label: string;
  objectKey: string;
  objectLabel?: string;
  say: string;
  durationMs: number;
  teachingPatternType?:
    | "body_part_focus"
    | "move_to_target"
    | "hold_position"
    | "wait_regulation"
    | "social_signal"
    | "help_request"
    | "transition_ready";
  teach?: string;
  bodyCue?: string;
  completionCue?: string;
  why?: string;
  fallbackCue?: string;
};

type BuildArgs = {
  title?: string;
  tip?: string;
  narration?: string;
  actionId?:
    | "brush_teeth"
    | "wash_hands"
    | "bathroom_toilet"
    | "get_dressed"
    | "shoes_backpack"
    | "snack_drink"
    | "calm_breathing"
    | "wake_up"
    | "cleanup_toys"
    | "homework_focus"
    | "classroom_action"
    | "generic";
  voiceLanguage?: YimmaVoiceLanguage;
};

function norm(v?: string) {
  return String(v || "").toLowerCase().trim();
}

function textOf(args: BuildArgs) {
  return `${norm(args.title)} ${norm(args.tip)} ${norm(args.narration)}`.trim();
}

function step(
  id: string,
  label: string,
  objectKey: string,
  say: string,
  durationMs = 2600,
  extras: Partial<
    Pick<
      MicroAction,
      | "objectLabel"
      | "teachingPatternType"
      | "teach"
      | "bodyCue"
      | "completionCue"
      | "why"
      | "fallbackCue"
    >
  > = {}
): MicroAction {
  const calmDurationMs = Math.round(durationMs * 1.35);
  return { id, label, objectKey, say, durationMs: calmDurationMs, ...extras };
}

function includesAny(text: string, terms: string[]) {
  return terms.some((t) => text.includes(t));
}

function isFi(language?: YimmaVoiceLanguage) {
  return language === "fi-FI";
}

function movementStep(
  language: YimmaVoiceLanguage | undefined,
  config: {
    id: string;
    labelEn: string;
    labelFi: string;
    objectKey: string;
    sayEn: string;
    sayFi: string;
    durationMs?: number;
    objectLabelEn?: string;
    objectLabelFi?: string;
    teachEn: string;
    teachFi: string;
    bodyCueEn: string;
    bodyCueFi: string;
    completionCueEn: string;
    completionCueFi: string;
    whyEn: string;
    whyFi: string;
    fallbackCueEn: string;
    fallbackCueFi: string;
    teachingPatternType?: MicroAction["teachingPatternType"];
  }
) {
  const fi = isFi(language);
  return step(
    config.id,
    fi ? config.labelFi : config.labelEn,
    config.objectKey,
    fi ? config.sayFi : config.sayEn,
    config.durationMs,
    {
      objectLabel: fi ? config.objectLabelFi : config.objectLabelEn,
      teach: fi ? config.teachFi : config.teachEn,
      bodyCue: fi ? config.bodyCueFi : config.bodyCueEn,
      completionCue: fi ? config.completionCueFi : config.completionCueEn,
      why: fi ? config.whyFi : config.whyEn,
      fallbackCue: fi ? config.fallbackCueFi : config.fallbackCueEn,
      teachingPatternType: config.teachingPatternType,
    }
  );
}

function inferMovementTeachingKind(text: string) {
  if (
    includesAny(text, [
      "raise your hand",
      "raise hand",
      "put your hand up",
      "hand up",
      "raise my hand",
    ])
  ) {
    return "raise_hand";
  }

  if (includesAny(text, ["sit down", "sit on chair", "take a seat", "sit in chair"])) {
    return "sit_down";
  }

  if (includesAny(text, ["line up", "stand in line", "go to line", "wait in line"])) {
    return "line_up";
  }

  if (
    includesAny(text, [
      "ask for help",
      "get help",
      "need help",
      "tell teacher you need help",
      "ask the teacher for help",
    ])
  ) {
    return "ask_for_help";
  }

  if (includesAny(text, ["come here", "come with me", "come to me", "walk here"])) {
    return "come_here";
  }

  if (includesAny(text, ["stand up", "get up", "stand"])) {
    return "stand_up";
  }

  if (includesAny(text, ["wait", "wait here", "stay here", "stop and wait"])) {
    return "wait";
  }

  if (includesAny(text, ["my turn", "your turn next", "take my turn"])) {
    return "my_turn";
  }

  if (includesAny(text, ["listen", "listening ears", "listen now"])) {
    return "listen";
  }

  if (includesAny(text, ["look at teacher", "look at the teacher", "eyes on teacher"])) {
    return "look_at_teacher";
  }

  return null;
}

function buildBathroomToiletSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("bathroom_go_to_toilet", "Mene vessaan", "toilet", "Mene vessaan.", 2600),
      step("bathroom_use_toilet", "Kayta vessaa", "toilet", "Kayta vessaa.", 3200),
      step("bathroom_toilet_paper", "Ota vessapaperia", "toilet_paper", "Ota vessapaperia kun olet valmis.", 2800),
      step("bathroom_flush", "Huuhtele", "toilet", "Huuhtele vessa lopuksi.", 2400),
      step("bathroom_go_to_sink", "Mene altaalle", "sink", "Nyt mene altaalle.", 2200),
      step("bathroom_turn_on_faucet", "Avaa hana", "sink", "Avaa hana.", 2400),
      step("bathroom_get_soap", "Ota saippuaa", "soap_dispenser", "Laita saippuaa kasiin.", 2400),
      step("bathroom_rub_hands", "Hiero kasia", "soap", "Hiero kasia yhteen saippualla.", 3000),
      step("bathroom_rinse_hands", "Huuhtele kadet", "sink", "Huuhtele kadet vedella.", 2600),
      step("bathroom_turn_off_faucet", "Sulje hana", "sink", "Sulje hana.", 2200),
      step("bathroom_dry_hands", "Kuivaa kadet", "towel", "Kuivaa kadet pyyhkeella.", 2600),
    ];
  }

  return [
    step("bathroom_go_to_toilet", "Go to the toilet", "toilet", "Go to the toilet.", 2600),
    step("bathroom_use_toilet", "Use the toilet", "toilet", "Use the toilet.", 3200),
    step("bathroom_toilet_paper", "Use toilet paper", "toilet_paper", "Use toilet paper when you are done.", 2800),
    step("bathroom_flush", "Flush", "toilet", "Flush the toilet after you are done.", 2400),
    step("bathroom_go_to_sink", "Go to the sink", "sink", "Now go to the sink.", 2200),
    step("bathroom_turn_on_faucet", "Turn on the faucet", "sink", "Turn on the faucet.", 2400),
    step("bathroom_get_soap", "Use soap", "soap_dispenser", "Put soap on your hands.", 2400),
    step("bathroom_rub_hands", "Rub hands together", "soap", "Rub your hands together with soap.", 3000),
    step("bathroom_rinse_hands", "Rinse hands", "sink", "Rinse your hands with water.", 2600),
    step("bathroom_turn_off_faucet", "Turn off the faucet", "sink", "Turn off the faucet.", 2200),
    step("bathroom_dry_hands", "Dry hands", "towel", "Dry your hands with the towel.", 2600),
  ];
}

function buildWashHandsSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      movementStep(language, {
        id: "wash_go_to_sink",
        labelEn: "Go to the sink",
        labelFi: "Mene altaalle",
        objectKey: "sink",
        sayEn: "Go to the sink.",
        sayFi: "Mene altaalle.",
        durationMs: 2200,
        teachEn: "Walk all the way to the sink first.",
        teachFi: "Kavele ensin perille altaalle.",
        bodyCueEn: "Move your feet until your body stops in front of the sink.",
        bodyCueFi: "Liikuta jalkoja kunnes kehosi pysahtyy altaan eteen.",
        completionCueEn: "your body is stopped in front of the sink",
        completionCueFi: "kehosi pysahtyy altaan eteen",
        whyEn: "Going all the way to the sink tells your body where handwashing happens.",
        whyFi: "Perille altaalle meneminen kertoo keholle, missa kasienpesu tapahtuu.",
        fallbackCueEn: "you can walk there with one slow step at a time",
        fallbackCueFi: "voit kavella sinne yksi hidas askel kerrallaan",
      }),
      movementStep(language, {
        id: "wash_turn_on_faucet",
        labelEn: "Turn on the faucet",
        labelFi: "Avaa hana",
        objectKey: "sink",
        sayEn: "Turn on the faucet.",
        sayFi: "Avaa hana.",
        durationMs: 2400,
        teachEn: "Reach your hand to the faucet and turn it a little.",
        teachFi: "Vie kasi hanalle ja kaanna sita vahan.",
        bodyCueEn: "Use one hand to twist or push until the water starts.",
        bodyCueFi: "Käytä yhtä kättä ja kierrä tai paina kunnes vesi alkaa tulla.",
        completionCueEn: "water is coming out",
        completionCueFi: "vettä tulee hanasta",
        whyEn: "A little water gets your hands ready for washing.",
        whyFi: "Pieni määrä vettä valmistaa kädet pesuun.",
        fallbackCueEn: "you can try a tiny turn first",
        fallbackCueFi: "voit kokeilla ensin ihan pientä kääntöä",
      }),
      movementStep(language, {
        id: "wash_wet_hands",
        labelEn: "Wet hands",
        labelFi: "Kastele kadet",
        objectKey: "sink",
        sayEn: "Wet your hands with water.",
        sayFi: "Kastele kadet vedella.",
        durationMs: 2400,
        teachEn: "Put both hands under the water.",
        teachFi: "Vie molemmat kadet veden alle.",
        bodyCueEn: "Keep your hands there until both feel wet.",
        bodyCueFi: "Pidä kädet siellä kunnes molemmat tuntuvat märiltä.",
        completionCueEn: "both hands feel wet",
        completionCueFi: "molemmat kädet tuntuvat märiltä",
        whyEn: "Wet hands help soap spread better.",
        whyFi: "Märät kädet auttavat saippuaa leviämään paremmin.",
        fallbackCueEn: "you can wet one hand and then the other",
        fallbackCueFi: "voit kastella ensin toisen käden ja sitten toisen",
      }),
      movementStep(language, {
        id: "wash_get_soap",
        labelEn: "Get soap",
        labelFi: "Ota saippuaa",
        objectKey: "soap_dispenser",
        sayEn: "Put soap on your hands.",
        sayFi: "Laita saippuaa kasiin.",
        durationMs: 2400,
        teachEn: "Move one hand to the soap and get one pump or one small bit.",
        teachFi: "Vie toinen käsi saippualle ja ota yksi pumppaus tai pieni määrä.",
        bodyCueEn: "Keep the soap in your hand instead of letting it slide away.",
        bodyCueFi: "Pidä saippua kädessäsi niin ettei se valu pois.",
        completionCueEn: "soap is sitting on your hands",
        completionCueFi: "saippuaa on käsissäsi",
        whyEn: "Soap helps lift dirt and germs off your skin.",
        whyFi: "Saippua auttaa nostamaan likaa ja pöpöjä pois iholta.",
        fallbackCueEn: "you can ask for one pump of help first",
        fallbackCueFi: "voit pyytää apua yhteen pumppaukseen ensin",
      }),
      movementStep(language, {
        id: "wash_rub_palms",
        labelEn: "Rub palms together",
        labelFi: "Hiero kadenpohjat",
        objectKey: "soap",
        sayEn: "Rub your palms together.",
        sayFi: "Hiero kadenpohjat yhteen.",
        durationMs: 2400,
        teachEn: "Press your palms together and rub them back and forth.",
        teachFi: "Paina kämmenet vastakkain ja hiero niitä edestakaisin.",
        bodyCueEn: "Keep both hands touching while they slide.",
        bodyCueFi: "Pidä molemmat kädet kiinni toisissaan kun ne liukuvat.",
        completionCueEn: "both palms feel slippery with soap",
        completionCueFi: "molemmat kämmenet tuntuvat liukkailta saippuasta",
        whyEn: "Your palms touch many things during the day.",
        whyFi: "Kämmenet koskettavat monia asioita päivän aikana.",
        fallbackCueEn: "you can do three slow rubs first",
        fallbackCueFi: "voit tehdä ensin kolme hidasta hieraisua",
      }),
      movementStep(language, {
        id: "wash_rub_backs",
        labelEn: "Rub the backs of hands",
        labelFi: "Hiero kasien paalliset",
        objectKey: "soap",
        sayEn: "Rub the backs of your hands.",
        sayFi: "Hiero kasien paalliset.",
        durationMs: 2400,
        teachEn: "Turn one hand over and rub the back, then switch.",
        teachFi: "Käännä toinen käsi ympäri ja hiero päällinen, sitten vaihda.",
        bodyCueEn: "Let one hand scrub across the top of the other.",
        bodyCueFi: "Anna toisen käden hangata toisen päältä.",
        completionCueEn: "both hand backs have had a turn",
        completionCueFi: "molemmat käsien päälliset on pesty",
        whyEn: "The backs of your hands need soap too.",
        whyFi: "Myös käsien päälliset tarvitsevat saippuaa.",
        fallbackCueEn: "you can wash one hand back at a time",
        fallbackCueFi: "voit pestä yhden käden päällisen kerrallaan",
      }),
      movementStep(language, {
        id: "wash_rub_fingers",
        labelEn: "Rub between fingers",
        labelFi: "Hiero sormien valit",
        objectKey: "soap",
        sayEn: "Rub between your fingers.",
        sayFi: "Hiero sormien valit.",
        durationMs: 2600,
        teachEn: "Open your fingers a little and slide them together.",
        teachFi: "Avaa sormia vähän ja liu'uta niitä toisiaan vasten.",
        bodyCueEn: "Let the soap reach into the little spaces.",
        bodyCueFi: "Anna saippuan mennä myös pieniin väleihin.",
        completionCueEn: "soap has touched the spaces between fingers",
        completionCueFi: "saippua on käynyt sormien väleissä",
        whyEn: "Germs can hide between fingers.",
        whyFi: "Pöpöjä voi piiloutua sormien väleihin.",
        fallbackCueEn: "you can do one finger gap at a time",
        fallbackCueFi: "voit tehdä yhden sormivälin kerrallaan",
      }),
      movementStep(language, {
        id: "wash_rub_thumbs",
        labelEn: "Rub your thumbs",
        labelFi: "Hiero peukalot",
        objectKey: "soap",
        sayEn: "Rub around both thumbs.",
        sayFi: "Hiero molemmat peukalot.",
        durationMs: 2400,
        teachEn: "Wrap one hand around your thumb and turn it, then switch.",
        teachFi: "Laita toinen käsi peukalon ympärille ja pyöritä, sitten vaihda.",
        bodyCueEn: "Give each thumb its own turn.",
        bodyCueFi: "Anna kummallekin peukalolle oma vuoro.",
        completionCueEn: "both thumbs have been rubbed",
        completionCueFi: "molemmat peukalot on hierottu",
        whyEn: "Thumbs get used a lot and are easy to miss.",
        whyFi: "Peukaloita käytetään paljon ja ne on helppo unohtaa.",
        fallbackCueEn: "you can do one thumb first",
        fallbackCueFi: "voit tehdä ensin yhden peukalon",
      }),
      movementStep(language, {
        id: "wash_rub_wrists",
        labelEn: "Rub your wrists",
        labelFi: "Hiero ranteet",
        objectKey: "soap",
        sayEn: "Rub your wrists with soap.",
        sayFi: "Hiero ranteet saippualla.",
        durationMs: 2400,
        teachEn: "Move a little past your hands and rub around your wrists.",
        teachFi: "Mene vähän käsiä pidemmälle ja hiero ranteiden ympäri.",
        bodyCueEn: "Make one small circle on each wrist.",
        bodyCueFi: "Tee pieni ympyrä molempien ranteiden ympärille.",
        completionCueEn: "each wrist has had one soapy turn",
        completionCueFi: "molemmat ranteet on pesty kerran",
        whyEn: "This helps finish the clean edge around your hands.",
        whyFi: "Tämä auttaa viimeistelemään puhtaan reunan käsien ympärille.",
        fallbackCueEn: "you can wash one wrist first",
        fallbackCueFi: "voit pestä ensin yhden ranteen",
      }),
      movementStep(language, {
        id: "wash_rinse",
        labelEn: "Rinse hands",
        labelFi: "Huuhtele kadet",
        objectKey: "sink",
        sayEn: "Rinse the soap off your hands.",
        sayFi: "Huuhtele saippua pois kasista.",
        durationMs: 2600,
        teachEn: "Put both hands back under the water and let the soap wash away.",
        teachFi: "Vie molemmat kädet takaisin veden alle ja anna saippuan huuhtoutua pois.",
        bodyCueEn: "Turn your hands until the slippery soap is gone.",
        bodyCueFi: "Kääntele käsiä kunnes liukas saippua on poissa.",
        completionCueEn: "your hands do not feel soapy anymore",
        completionCueFi: "kädet eivät tunnu enää saippuaisilta",
        whyEn: "Rinsing carries the soap, dirt, and germs away.",
        whyFi: "Huuhtelu vie saippuan, lian ja pöpöt pois.",
        fallbackCueEn: "you can rinse one hand and then the other",
        fallbackCueFi: "voit huuhdella ensin toisen käden ja sitten toisen",
      }),
      movementStep(language, {
        id: "wash_turn_off_faucet",
        labelEn: "Turn off the faucet",
        labelFi: "Sulje hana",
        objectKey: "sink",
        sayEn: "Turn off the faucet.",
        sayFi: "Sulje hana.",
        durationMs: 2200,
        teachEn: "Reach back to the faucet and turn the water off.",
        teachFi: "Vie käsi takaisin hanalle ja sulje vesi.",
        bodyCueEn: "Use the same turning or pushing move until the water stops.",
        bodyCueFi: "Käytä samaa kääntöä tai painallusta kunnes vesi loppuu.",
        completionCueEn: "the water has stopped",
        completionCueFi: "veden tulo on loppunut",
        whyEn: "Turning the water off helps finish the washing step.",
        whyFi: "Veden sulkeminen auttaa päättämään pesuvaiheen.",
        fallbackCueEn: "you can try one little turn at a time",
        fallbackCueFi: "voit kokeilla yhtä pientä kääntöä kerrallaan",
      }),
      movementStep(language, {
        id: "wash_dry",
        labelEn: "Dry hands",
        labelFi: "Kuivaa kadet",
        objectKey: "towel",
        sayEn: "Dry your hands with the towel.",
        sayFi: "Kuivaa kadet pyyhkeella.",
        durationMs: 2400,
        teachEn: "Pick up the towel and press it on both hands.",
        teachFi: "Ota pyyhe ja painele sillä molemmat kädet kuiviksi.",
        bodyCueEn: "Pat or rub until your hands do not feel wet.",
        bodyCueFi: "Painele tai hiero kunnes kädet eivät tunnu märiltä.",
        completionCueEn: "your hands feel dry",
        completionCueFi: "kädet tuntuvat kuivilta",
        whyEn: "Dry hands stay cleaner than wet hands.",
        whyFi: "Kuivat kädet pysyvät puhtaampina kuin märät kädet.",
        fallbackCueEn: "you can dry one hand and then the other",
        fallbackCueFi: "voit kuivata ensin toisen käden ja sitten toisen",
      }),
    ];
  }

  return [
    movementStep(language, {
      id: "wash_go_to_sink",
      labelEn: "Go to the sink",
      labelFi: "Mene altaalle",
      objectKey: "sink",
      sayEn: "Go to the sink.",
      sayFi: "Mene altaalle.",
      durationMs: 2200,
      teachEn: "Walk all the way to the sink first.",
      teachFi: "Kavele ensin perille altaalle.",
      bodyCueEn: "Move your feet until your body stops in front of the sink.",
      bodyCueFi: "Liikuta jalkoja kunnes kehosi pysahtyy altaan eteen.",
      completionCueEn: "your body is stopped in front of the sink",
      completionCueFi: "kehosi pysahtyy altaan eteen",
      whyEn: "Going all the way to the sink tells your body where handwashing happens.",
      whyFi: "Perille altaalle meneminen kertoo keholle, missa kasienpesu tapahtuu.",
      fallbackCueEn: "you can walk there with one slow step at a time",
      fallbackCueFi: "voit kavella sinne yksi hidas askel kerrallaan",
    }),
    movementStep(language, {
      id: "wash_turn_on_faucet",
      labelEn: "Turn on the faucet",
      labelFi: "Avaa hana",
      objectKey: "sink",
      sayEn: "Turn on the faucet.",
      sayFi: "Avaa hana.",
      durationMs: 2400,
      teachEn: "Reach your hand to the faucet and turn it a little.",
      teachFi: "Vie kasi hanalle ja kaanna sita vahan.",
      bodyCueEn: "Use one hand to twist or push until the water starts.",
      bodyCueFi: "Käytä yhtä kättä ja kierrä tai paina kunnes vesi alkaa tulla.",
      completionCueEn: "water is coming out",
      completionCueFi: "vettä tulee hanasta",
      whyEn: "A little water gets your hands ready for washing.",
      whyFi: "Pieni määrä vettä valmistaa kädet pesuun.",
      fallbackCueEn: "you can try a tiny turn first",
      fallbackCueFi: "voit kokeilla ensin ihan pientä kääntöä",
    }),
    movementStep(language, {
      id: "wash_wet_hands",
      labelEn: "Wet hands",
      labelFi: "Kastele kadet",
      objectKey: "sink",
      sayEn: "Wet your hands with water.",
      sayFi: "Kastele kadet vedella.",
      durationMs: 2400,
      teachEn: "Put both hands under the water.",
      teachFi: "Vie molemmat kadet veden alle.",
      bodyCueEn: "Keep your hands there until both feel wet.",
      bodyCueFi: "Pidä kädet siellä kunnes molemmat tuntuvat märiltä.",
      completionCueEn: "both hands feel wet",
      completionCueFi: "molemmat kädet tuntuvat märiltä",
      whyEn: "Wet hands help soap spread better.",
      whyFi: "Märät kädet auttavat saippuaa leviämään paremmin.",
      fallbackCueEn: "you can wet one hand and then the other",
      fallbackCueFi: "voit kastella ensin toisen käden ja sitten toisen",
    }),
    movementStep(language, {
      id: "wash_get_soap",
      labelEn: "Get soap",
      labelFi: "Ota saippuaa",
      objectKey: "soap_dispenser",
      sayEn: "Put soap on your hands.",
      sayFi: "Laita saippuaa kasiin.",
      durationMs: 2400,
      teachEn: "Move one hand to the soap and get one pump or one small bit.",
      teachFi: "Vie toinen käsi saippualle ja ota yksi pumppaus tai pieni määrä.",
      bodyCueEn: "Keep the soap in your hand instead of letting it slide away.",
      bodyCueFi: "Pidä saippua kädessäsi niin ettei se valu pois.",
      completionCueEn: "soap is sitting on your hands",
      completionCueFi: "saippuaa on käsissäsi",
      whyEn: "Soap helps lift dirt and germs off your skin.",
      whyFi: "Saippua auttaa nostamaan likaa ja pöpöjä pois iholta.",
      fallbackCueEn: "you can ask for one pump of help first",
      fallbackCueFi: "voit pyytää apua yhteen pumppaukseen ensin",
    }),
    movementStep(language, {
      id: "wash_rub_palms",
      labelEn: "Rub palms together",
      labelFi: "Hiero kadenpohjat",
      objectKey: "soap",
      sayEn: "Rub your palms together.",
      sayFi: "Hiero kadenpohjat yhteen.",
      durationMs: 2400,
      teachEn: "Press your palms together and rub them back and forth.",
      teachFi: "Paina kämmenet vastakkain ja hiero niitä edestakaisin.",
      bodyCueEn: "Keep both hands touching while they slide.",
      bodyCueFi: "Pidä molemmat kädet kiinni toisissaan kun ne liukuvat.",
      completionCueEn: "both palms feel slippery with soap",
      completionCueFi: "molemmat kämmenet tuntuvat liukkailta saippuasta",
      whyEn: "Your palms touch many things during the day.",
      whyFi: "Kämmenet koskettavat monia asioita päivän aikana.",
      fallbackCueEn: "you can do three slow rubs first",
      fallbackCueFi: "voit tehdä ensin kolme hidasta hieraisua",
    }),
    movementStep(language, {
      id: "wash_rub_backs",
      labelEn: "Rub the backs of hands",
      labelFi: "Hiero kasien paalliset",
      objectKey: "soap",
      sayEn: "Rub the backs of your hands.",
      sayFi: "Hiero kasien paalliset.",
      durationMs: 2400,
      teachEn: "Turn one hand over and rub the back, then switch.",
      teachFi: "Käännä toinen käsi ympäri ja hiero päällinen, sitten vaihda.",
      bodyCueEn: "Let one hand scrub across the top of the other.",
      bodyCueFi: "Anna toisen käden hangata toisen päältä.",
      completionCueEn: "both hand backs have had a turn",
      completionCueFi: "molemmat käsien päälliset on pesty",
      whyEn: "The backs of your hands need soap too.",
      whyFi: "Myös käsien päälliset tarvitsevat saippuaa.",
      fallbackCueEn: "you can wash one hand back at a time",
      fallbackCueFi: "voit pestä yhden käden päällisen kerrallaan",
    }),
    movementStep(language, {
      id: "wash_rub_fingers",
      labelEn: "Rub between fingers",
      labelFi: "Hiero sormien valit",
      objectKey: "soap",
      sayEn: "Rub between your fingers.",
      sayFi: "Hiero sormien valit.",
      durationMs: 2600,
      teachEn: "Open your fingers a little and slide them together.",
      teachFi: "Avaa sormia vähän ja liu'uta niitä toisiaan vasten.",
      bodyCueEn: "Let the soap reach into the little spaces.",
      bodyCueFi: "Anna saippuan mennä myös pieniin väleihin.",
      completionCueEn: "soap has touched the spaces between fingers",
      completionCueFi: "saippua on käynyt sormien väleissä",
      whyEn: "Germs can hide between fingers.",
      whyFi: "Pöpöjä voi piiloutua sormien väleihin.",
      fallbackCueEn: "you can do one finger gap at a time",
      fallbackCueFi: "voit tehdä yhden sormivälin kerrallaan",
    }),
    movementStep(language, {
      id: "wash_rub_thumbs",
      labelEn: "Rub your thumbs",
      labelFi: "Hiero peukalot",
      objectKey: "soap",
      sayEn: "Rub around both thumbs.",
      sayFi: "Hiero molemmat peukalot.",
      durationMs: 2400,
      teachEn: "Wrap one hand around your thumb and turn it, then switch.",
      teachFi: "Laita toinen käsi peukalon ympärille ja pyöritä, sitten vaihda.",
      bodyCueEn: "Give each thumb its own turn.",
      bodyCueFi: "Anna kummallekin peukalolle oma vuoro.",
      completionCueEn: "both thumbs have been rubbed",
      completionCueFi: "molemmat peukalot on hierottu",
      whyEn: "Thumbs get used a lot and are easy to miss.",
      whyFi: "Peukaloita käytetään paljon ja ne on helppo unohtaa.",
      fallbackCueEn: "you can do one thumb first",
      fallbackCueFi: "voit tehdä ensin yhden peukalon",
    }),
    movementStep(language, {
      id: "wash_rub_wrists",
      labelEn: "Rub your wrists",
      labelFi: "Hiero ranteet",
      objectKey: "soap",
      sayEn: "Rub your wrists with soap.",
      sayFi: "Hiero ranteet saippualla.",
      durationMs: 2400,
      teachEn: "Move a little past your hands and rub around your wrists.",
      teachFi: "Mene vähän käsiä pidemmälle ja hiero ranteiden ympäri.",
      bodyCueEn: "Make one small circle on each wrist.",
      bodyCueFi: "Tee pieni ympyrä molempien ranteiden ympärille.",
      completionCueEn: "each wrist has had one soapy turn",
      completionCueFi: "molemmat ranteet on pesty kerran",
      whyEn: "This helps finish the clean edge around your hands.",
      whyFi: "Tämä auttaa viimeistelemään puhtaan reunan käsien ympärille.",
      fallbackCueEn: "you can wash one wrist first",
      fallbackCueFi: "voit pestä ensin yhden ranteen",
    }),
    movementStep(language, {
      id: "wash_rinse",
      labelEn: "Rinse hands",
      labelFi: "Huuhtele kadet",
      objectKey: "sink",
      sayEn: "Rinse the soap off your hands.",
      sayFi: "Huuhtele saippua pois kasista.",
      durationMs: 2600,
      teachEn: "Put both hands back under the water and let the soap wash away.",
      teachFi: "Vie molemmat kädet takaisin veden alle ja anna saippuan huuhtoutua pois.",
      bodyCueEn: "Turn your hands until the slippery soap is gone.",
      bodyCueFi: "Kääntele käsiä kunnes liukas saippua on poissa.",
      completionCueEn: "your hands do not feel soapy anymore",
      completionCueFi: "kädet eivät tunnu enää saippuaisilta",
      whyEn: "Rinsing carries the soap, dirt, and germs away.",
      whyFi: "Huuhtelu vie saippuan, lian ja pöpöt pois.",
      fallbackCueEn: "you can rinse one hand and then the other",
      fallbackCueFi: "voit huuhdella ensin toisen käden ja sitten toisen",
    }),
    movementStep(language, {
      id: "wash_turn_off_faucet",
      labelEn: "Turn off the faucet",
      labelFi: "Sulje hana",
      objectKey: "sink",
      sayEn: "Turn off the faucet.",
      sayFi: "Sulje hana.",
      durationMs: 2200,
      teachEn: "Reach back to the faucet and turn the water off.",
      teachFi: "Vie käsi takaisin hanalle ja sulje vesi.",
      bodyCueEn: "Use the same turning or pushing move until the water stops.",
      bodyCueFi: "Käytä samaa kääntöä tai painallusta kunnes vesi loppuu.",
      completionCueEn: "the water has stopped",
      completionCueFi: "veden tulo on loppunut",
      whyEn: "Turning the water off helps finish the washing step.",
      whyFi: "Veden sulkeminen auttaa päättämään pesuvaiheen.",
      fallbackCueEn: "you can try one little turn at a time",
      fallbackCueFi: "voit kokeilla yhtä pientä kääntöä kerrallaan",
    }),
    movementStep(language, {
      id: "wash_dry",
      labelEn: "Dry hands",
      labelFi: "Kuivaa kadet",
      objectKey: "towel",
      sayEn: "Dry your hands with the towel.",
      sayFi: "Kuivaa kadet pyyhkeella.",
      durationMs: 2400,
      teachEn: "Pick up the towel and press it on both hands.",
      teachFi: "Ota pyyhe ja painele sillä molemmat kädet kuiviksi.",
      bodyCueEn: "Pat or rub until your hands do not feel wet.",
      bodyCueFi: "Painele tai hiero kunnes kädet eivät tunnu märiltä.",
      completionCueEn: "your hands feel dry",
      completionCueFi: "kädet tuntuvat kuivilta",
      whyEn: "Dry hands stay cleaner than wet hands.",
      whyFi: "Kuivat kädet pysyvät puhtaampina kuin märät kädet.",
      fallbackCueEn: "you can dry one hand and then the other",
      fallbackCueFi: "voit kuivata ensin toisen käden ja sitten toisen",
    }),
  ];
}

function buildBrushTeethSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("brush_pick_toothbrush", "Ota hammasharja", "toothbrush", "Ota hammasharja.", 2200, {
        teach: "Etsi hammasharja ja ota se kateesi.",
        bodyCue: "Pidä harjaa kädessä niin että se osoittaa poispäin kasvoista.",
        completionCue: "harja on valmiina kädessäsi",
        why: "Hammasharja on työkalu joka tekee hampaiden puhdistuksen mahdolliseksi.",
        fallbackCue: "voit ottaa harjasta kiinni ensin yhdellä kädellä",
      }),
      step("brush_pick_toothpaste", "Ota hammastahna", "toothpaste", "Ota hammastahna.", 2200, {
        teach: "Ota hammastahna toiseen käteen valmiiksi.",
        bodyCue: "Pidä harja ja tahna lähellä toisiaan.",
        completionCue: "harja ja tahna ovat molemmat käsissäsi",
        why: "Kun molemmat välineet ovat valmiina, hampaiden harjaus on helpompi aloittaa.",
        fallbackCue: "voit ottaa tahnan ensin vain näkyviin harjan viereen",
      }),
      step("brush_add_toothpaste", "Laita tahnaa harjaan", "toothpaste", "Laita vahan hammastahnaa harjaan.", 2600, {
        teach: "Avaa tahna ja purista vain pieni määrä harjan päähän.",
        bodyCue: "Pidä harja paikallaan samalla kun tahna tulee ulos.",
        completionCue: "harjan päällä on pieni määrä tahnaa",
        why: "Pieni määrä tahnaa riittää auttamaan puhdistuksessa.",
        fallbackCue: "voit pyytää apua korkin avaamiseen tai puristaa vain vähän",
      }),
      step("brush_top_teeth", "Harjaa ylahaampaat", "toothbrush", "Harjaa ylahaampaat.", 3000, {
        teach: "Vie harja ylähammasriville ja harjaa pieniä liikkeitä.",
        bodyCue: "Liikuta harjaa hitaasti pitkin ylähammasriviä.",
        completionCue: "ylähammasrivi on saanut oman harjausvuoron",
        why: "Ylähampaisiin jää helposti ruokaa ja sokeria.",
        fallbackCue: "voit aloittaa vain yhdestä yläkulmasta",
      }),
      step("brush_bottom_teeth", "Harjaa alahaampaat", "toothbrush", "Harjaa alahaampaat.", 3000, {
        teach: "Siirrä harja alahampaille ja jatka pieniä liikkeitä.",
        bodyCue: "Anna harjan kulkea hitaasti alahampaiden päällä.",
        completionCue: "alahammasrivi on saanut oman harjausvuoron",
        why: "Myös alahampaat tarvitsevat harjausta pysyäkseen puhtaina.",
        fallbackCue: "voit tehdä ensin vain yhden pienen osan alahampaista",
      }),
      step("brush_front_teeth", "Harjaa etuhampaat", "toothbrush", "Harjaa etuhampaat.", 2800, {
        teach: "Harjaa vielä etuhampaat, jotta hymyn etuosa puhdistuu.",
        bodyCue: "Liikuta harjaa etuhampaiden kohdalla rauhallisesti ylös ja alas tai pieniä liikkeitä.",
        completionCue: "etuhampaat ovat saaneet oman harjausvuoron",
        why: "Etuhampaat näkyvät paljon ja tarvitsevat puhdistuksen myös.",
        fallbackCue: "voit harjata vain etuhampaiden keskikohdan ensin",
      }),
      step("brush_spit", "Sylje", "sink", "Sylje altaaseen.", 2200, {
        teach: "Vie suu altaan kohdalle ja sylje ylimääräinen tahna pois.",
        bodyCue: "Pidä kasvot lähellä allasta ennen kuin syljet.",
        completionCue: "ylimääräinen tahna on poissa suusta",
        why: "Sylkeminen vie ylimääräisen tahnan pois suusta.",
        fallbackCue: "voit pysähtyä ensin altaan kohdalle ja sylkeä sitten",
      }),
      step("brush_rinse_mouth", "Huuhtele suu", "cup_rinse", "Huuhtele suu.", 2400, {
        teach: "Ota vähän vettä suuhun, pyöräytä sitä ja sylje pois.",
        bodyCue: "Pidä vesi suussa vain hetken ennen kuin syljet sen pois.",
        completionCue: "suu tuntuu puhtaammalta ja tahna on huuhdeltu pois",
        why: "Huuhtelu auttaa suuta tuntumaan puhtaalta ja raikkaalta.",
        fallbackCue: "voit ottaa vain pienen vesimäärän ensin",
      }),
      step("brush_rinse_brush", "Huuhtele harja", "sink", "Huuhtele hammasharja.", 2200, {
        teach: "Vie harja veden alle ja anna tahnan huuhtoutua pois.",
        bodyCue: "Käännä harjaa hieman veden alla, jotta harjakset puhdistuvat.",
        completionCue: "harjassa ei näy enää tahnaa",
        why: "Harjan huuhtelu valmistaa sen seuraavaa kertaa varten.",
        fallbackCue: "voit huuhdella ensin vain harjan pään",
      }),
      step("brush_put_away", "Laita harja takaisin", "toothbrush", "Laita hammasharja takaisin.", 2200, {
        teach: "Vie harja takaisin omalle paikalleen.",
        bodyCue: "Laske harja varovasti siihen paikkaan missä se odottaa.",
        completionCue: "harja on takaisin omalla paikallaan",
        why: "Takaisin laittaminen pitää kylpyhuoneen järjestyksessä ja harjan valmiina seuraavaa kertaa varten.",
        fallbackCue: "voit ensin vain viedä harjan lähelle omaa paikkaa",
      }),
    ];
  }

  return [
    step("brush_pick_toothbrush", "Pick up toothbrush", "toothbrush", "Pick up your toothbrush.", 2200, {
      teach: "Find your toothbrush and get it into your hand.",
      bodyCue: "Hold the toothbrush in your hand with the brush end pointing away from your face.",
      completionCue: "the toothbrush is ready in your hand",
      why: "The toothbrush is the tool that makes brushing possible.",
      fallbackCue: "you can start by touching the toothbrush and then picking it up",
    }),
    step("brush_pick_toothpaste", "Pick up toothpaste", "toothpaste", "Pick up your toothpaste.", 2200, {
      teach: "Pick up your toothpaste in the other hand so both tools are ready.",
      bodyCue: "Keep the toothbrush and toothpaste close together.",
      completionCue: "both brushing tools are in your hands",
      why: "Having both tools ready makes brushing easier to start.",
      fallbackCue: "you can place the toothpaste next to the toothbrush first",
    }),
    step("brush_add_toothpaste", "Put toothpaste on brush", "toothpaste", "Put a small toothpaste on your toothbrush.", 2600, {
      teach: "Open the toothpaste and squeeze a small amount onto the brush.",
      bodyCue: "Keep the brush still while the toothpaste goes onto the bristles.",
      completionCue: "a small bit of toothpaste is sitting on the brush",
      why: "A small amount of toothpaste is enough to help clean your teeth.",
      fallbackCue: "you can ask for help opening the cap or squeeze just a tiny bit first",
    }),
    step("brush_top_teeth", "Brush top teeth", "toothbrush", "Brush your top teeth.", 3000, {
      teach: "Move the toothbrush to your top teeth and brush with small slow movements.",
      bodyCue: "Let the brush travel along the top row of teeth.",
      completionCue: "the top row has had a turn with the toothbrush",
      why: "Food and sugar can stay on the top teeth.",
      fallbackCue: "you can begin with just one top corner",
    }),
    step("brush_bottom_teeth", "Brush bottom teeth", "toothbrush", "Brush your bottom teeth.", 3000, {
      teach: "Move the toothbrush to your bottom teeth and keep the small movements going.",
      bodyCue: "Let the brush travel slowly along the bottom row.",
      completionCue: "the bottom row has had a turn with the toothbrush",
      why: "Bottom teeth need brushing too to stay clean.",
      fallbackCue: "you can brush one small bottom section first",
    }),
    step("brush_front_teeth", "Brush front teeth", "toothbrush", "Brush the front of your teeth.", 2800, {
      teach: "Brush the front teeth too so the front of your smile gets cleaned.",
      bodyCue: "Move the brush gently over the front teeth with small strokes.",
      completionCue: "the front teeth have had a turn with the toothbrush",
      why: "The front teeth need cleaning too and they show in your smile.",
      fallbackCue: "you can start with just the middle front teeth",
    }),
    step("brush_spit", "Spit", "sink", "Spit into the sink.", 2200, {
      teach: "Bring your mouth close to the sink and spit the extra toothpaste out.",
      bodyCue: "Keep your face close to the sink before you spit.",
      completionCue: "the extra toothpaste is out of your mouth",
      why: "Spitting removes the extra toothpaste from your mouth.",
      fallbackCue: "you can stop at the sink first and spit after that",
    }),
    step("brush_rinse_mouth", "Rinse mouth", "cup_rinse", "Rinse your mouth.", 2400, {
      teach: "Take a little water into your mouth, swish it, and spit it out.",
      bodyCue: "Keep the water in your mouth for one short moment before spitting.",
      completionCue: "your mouth feels cleaner and the toothpaste is rinsed away",
      why: "Rinsing helps your mouth feel clean and fresh after brushing.",
      fallbackCue: "you can start with just a little water first",
    }),
    step("brush_rinse_brush", "Rinse toothbrush", "sink", "Rinse your toothbrush.", 2200, {
      teach: "Put the toothbrush under the water and wash the toothpaste off.",
      bodyCue: "Turn the brush a little under the water so the bristles get clean.",
      completionCue: "the toothbrush does not have toothpaste on it anymore",
      why: "Rinsing the toothbrush gets it ready for next time.",
      fallbackCue: "you can rinse just the brush head first",
    }),
    step("brush_put_away", "Put toothbrush away", "toothbrush", "Put your toothbrush back.", 2200, {
      teach: "Bring the toothbrush back to its place when you are finished.",
      bodyCue: "Set it down gently where it belongs.",
      completionCue: "the toothbrush is back in its place",
      why: "Putting it back keeps the bathroom organized and ready for next time.",
      fallbackCue: "you can move it close to its place first",
    }),
  ];
}

function buildDressSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      movementStep(language, {
        id: "dress_pick_shirt",
        labelEn: "Pick shirt",
        labelFi: "Ota paita",
        objectKey: "shirt",
        sayEn: "Pick your shirt.",
        sayFi: "Ota paita.",
        durationMs: 2200,
        teachEn: "Find your shirt and hold it where you can see it.",
        teachFi: "Etsi paita ja pidä sitä niin että näet sen hyvin.",
        bodyCueEn: "Use your hands to open the shirt instead of bunching it up.",
        bodyCueFi: "Käytä käsiäsi paidan avaamiseen sen sijaan että rutistat sen kasaan.",
        completionCueEn: "the shirt is in your hands and easy to see",
        completionCueFi: "paita on käsissäsi ja näkyy helposti",
        whyEn: "Seeing the shirt clearly helps your body know what goes on first.",
        whyFi: "Paidan näkeminen selkeästi auttaa kehoa tietämään mikä tulee ensin.",
        fallbackCueEn: "you can hold just the top of the shirt first",
        fallbackCueFi: "voit pitää ensin kiinni vain paidan yläosasta",
      }),
      movementStep(language, {
        id: "dress_put_on_shirt",
        labelEn: "Put on shirt",
        labelFi: "Laita paita paalle",
        objectKey: "shirt",
        sayEn: "Put on your shirt.",
        sayFi: "Laita paita paalle.",
        durationMs: 3000,
        teachEn: "Find the neck hole, put your head through, then push both arms through.",
        teachFi: "Etsi pääaukko, vie pää siitä läpi ja työnnä sitten molemmat kädet hihoihin.",
        bodyCueEn: "Pull the shirt down until it sits on your shoulders and tummy.",
        bodyCueFi: "Vedä paitaa alas kunnes se on hartioilla ja vatsan päällä.",
        completionCueEn: "your head and both arms are in the shirt",
        completionCueFi: "pää ja molemmat kädet ovat paidassa",
        whyEn: "Putting on the shirt covers your top half and gets your body ready.",
        whyFi: "Paidan pukeminen peittää ylävartalon ja valmistaa kehoa päivään.",
        fallbackCueEn: "you can do head first, then one arm at a time",
        fallbackCueFi: "voit tehdä ensin pään ja sitten yhden käden kerrallaan",
      }),
      movementStep(language, {
        id: "dress_pick_pants",
        labelEn: "Pick pants",
        labelFi: "Ota housut",
        objectKey: "pants",
        sayEn: "Pick your pants.",
        sayFi: "Ota housut.",
        durationMs: 2200,
        teachEn: "Find your pants and hold them by the top.",
        teachFi: "Etsi housut ja pidä niitä kiinni yläreunasta.",
        bodyCueEn: "Open the top so both leg holes can show.",
        bodyCueFi: "Avaa housujen yläosa niin että molemmat lahkeet näkyvät.",
        completionCueEn: "you can see both pant legs",
        completionCueFi: "näet molemmat lahkeet",
        whyEn: "Opening the pants first helps your legs know where to go.",
        whyFi: "Housujen avaaminen ensin auttaa jalkoja tietämään minne mennä.",
        fallbackCueEn: "you can hold the waistband with both hands first",
        fallbackCueFi: "voit pitää ensin vyötäröosasta kiinni molemmilla käsillä",
      }),
      movementStep(language, {
        id: "dress_put_on_pants",
        labelEn: "Put on pants",
        labelFi: "Laita housut jalkaan",
        objectKey: "pants",
        sayEn: "Put on your pants.",
        sayFi: "Laita housut jalkaan.",
        durationMs: 3200,
        teachEn: "Put one foot in one pant leg, then the other, then pull the pants up.",
        teachFi: "Laita ensin toinen jalka toiseen lahkeeseen, sitten toinen, ja vedä housut ylös.",
        bodyCueEn: "Keep pulling until the pants rest around your waist.",
        bodyCueFi: "Vedä kunnes housut ovat vyötäröllä.",
        completionCueEn: "both legs are in and the pants are pulled up",
        completionCueFi: "molemmat jalat ovat housuissa ja housut on vedetty ylös",
        whyEn: "Pants help cover your legs and get your body ready to move around.",
        whyFi: "Housut peittävät jalat ja auttavat kehoa valmistautumaan liikkumaan.",
        fallbackCueEn: "you can do one leg, pause, then do the other",
        fallbackCueFi: "voit tehdä yhden jalan, pysähtyä ja tehdä sitten toisen",
      }),
      movementStep(language, {
        id: "dress_pick_socks",
        labelEn: "Pick socks",
        labelFi: "Ota sukat",
        objectKey: "socks",
        sayEn: "Pick your socks.",
        sayFi: "Ota sukat.",
        durationMs: 2200,
        teachEn: "Find your socks and hold one open.",
        teachFi: "Etsi sukat ja avaa toista sukkaa käteen.",
        bodyCueEn: "Use both hands to stretch the top open.",
        bodyCueFi: "Käytä molempia käsiä sukan yläosan avaamiseen.",
        completionCueEn: "the sock opening is ready for your foot",
        completionCueFi: "sukan aukko on valmis jalalle",
        whyEn: "Opening the sock first makes it easier for your foot to go in.",
        whyFi: "Sukan avaaminen ensin helpottaa jalan menemistä sisään.",
        fallbackCueEn: "you can start with one sock only",
        fallbackCueFi: "voit aloittaa vain yhdellä sukalla",
      }),
      movementStep(language, {
        id: "dress_put_on_socks",
        labelEn: "Put on socks",
        labelFi: "Laita sukat jalkaan",
        objectKey: "socks",
        sayEn: "Put on your socks.",
        sayFi: "Laita sukat jalkaan.",
        durationMs: 2800,
        teachEn: "Push your toes into the sock first, then pull the sock over your foot.",
        teachFi: "Työnnä varpaat ensin sukkaan ja vedä sitten sukka jalan päälle.",
        bodyCueEn: "Pull until the sock covers your heel and feels straight.",
        bodyCueFi: "Vedä kunnes sukka peittää kantapään ja tuntuu suoralla.",
        completionCueEn: "the sock covers your foot and heel",
        completionCueFi: "sukka peittää jalan ja kantapään",
        whyEn: "Socks help your feet feel ready for shoes.",
        whyFi: "Sukat auttavat jalkoja valmistautumaan kenkiin.",
        fallbackCueEn: "you can do one sock all the way first",
        fallbackCueFi: "voit tehdä ensin yhden sukan valmiiksi asti",
      }),
    ];
  }

  return [
    movementStep(language, {
      id: "dress_pick_shirt",
      labelEn: "Pick shirt",
      labelFi: "Ota paita",
      objectKey: "shirt",
      sayEn: "Pick your shirt.",
      sayFi: "Ota paita.",
      durationMs: 2200,
      teachEn: "Find your shirt and hold it where you can see it.",
      teachFi: "Etsi paita ja pidä sitä niin että näet sen hyvin.",
      bodyCueEn: "Use your hands to open the shirt instead of bunching it up.",
      bodyCueFi: "Käytä käsiäsi paidan avaamiseen sen sijaan että rutistat sen kasaan.",
      completionCueEn: "the shirt is in your hands and easy to see",
      completionCueFi: "paita on käsissäsi ja näkyy helposti",
      whyEn: "Seeing the shirt clearly helps your body know what goes on first.",
      whyFi: "Paidan näkeminen selkeästi auttaa kehoa tietämään mikä tulee ensin.",
      fallbackCueEn: "you can hold just the top of the shirt first",
      fallbackCueFi: "voit pitää ensin kiinni vain paidan yläosasta",
    }),
    movementStep(language, {
      id: "dress_put_on_shirt",
      labelEn: "Put on shirt",
      labelFi: "Laita paita paalle",
      objectKey: "shirt",
      sayEn: "Put on your shirt.",
      sayFi: "Laita paita paalle.",
      durationMs: 3000,
      teachEn: "Find the neck hole, put your head through, then push both arms through.",
      teachFi: "Etsi pääaukko, vie pää siitä läpi ja työnnä sitten molemmat kädet hihoihin.",
      bodyCueEn: "Pull the shirt down until it sits on your shoulders and tummy.",
      bodyCueFi: "Vedä paitaa alas kunnes se on hartioilla ja vatsan päällä.",
      completionCueEn: "your head and both arms are in the shirt",
      completionCueFi: "pää ja molemmat kädet ovat paidassa",
      whyEn: "Putting on the shirt covers your top half and gets your body ready.",
      whyFi: "Paidan pukeminen peittää ylävartalon ja valmistaa kehoa päivään.",
      fallbackCueEn: "you can do head first, then one arm at a time",
      fallbackCueFi: "voit tehdä ensin pään ja sitten yhden käden kerrallaan",
    }),
    movementStep(language, {
      id: "dress_pick_pants",
      labelEn: "Pick pants",
      labelFi: "Ota housut",
      objectKey: "pants",
      sayEn: "Pick your pants.",
      sayFi: "Ota housut.",
      durationMs: 2200,
      teachEn: "Find your pants and hold them by the top.",
      teachFi: "Etsi housut ja pidä niitä kiinni yläreunasta.",
      bodyCueEn: "Open the top so both leg holes can show.",
      bodyCueFi: "Avaa housujen yläosa niin että molemmat lahkeet näkyvät.",
      completionCueEn: "you can see both pant legs",
      completionCueFi: "näet molemmat lahkeet",
      whyEn: "Opening the pants first helps your legs know where to go.",
      whyFi: "Housujen avaaminen ensin auttaa jalkoja tietämään minne mennä.",
      fallbackCueEn: "you can hold the waistband with both hands first",
      fallbackCueFi: "voit pitää ensin vyötäröosasta kiinni molemmilla käsillä",
    }),
    movementStep(language, {
      id: "dress_put_on_pants",
      labelEn: "Put on pants",
      labelFi: "Laita housut jalkaan",
      objectKey: "pants",
      sayEn: "Put on your pants.",
      sayFi: "Laita housut jalkaan.",
      durationMs: 3200,
      teachEn: "Put one foot in one pant leg, then the other, then pull the pants up.",
      teachFi: "Laita ensin toinen jalka toiseen lahkeeseen, sitten toinen, ja vedä housut ylös.",
      bodyCueEn: "Keep pulling until the pants rest around your waist.",
      bodyCueFi: "Vedä kunnes housut ovat vyötäröllä.",
      completionCueEn: "both legs are in and the pants are pulled up",
      completionCueFi: "molemmat jalat ovat housuissa ja housut on vedetty ylös",
      whyEn: "Pants help cover your legs and get your body ready to move around.",
      whyFi: "Housut peittävät jalat ja auttavat kehoa valmistautumaan liikkumaan.",
      fallbackCueEn: "you can do one leg, pause, then do the other",
      fallbackCueFi: "voit tehdä yhden jalan, pysähtyä ja tehdä sitten toisen",
    }),
    movementStep(language, {
      id: "dress_pick_socks",
      labelEn: "Pick socks",
      labelFi: "Ota sukat",
      objectKey: "socks",
      sayEn: "Pick your socks.",
      sayFi: "Ota sukat.",
      durationMs: 2200,
      teachEn: "Find your socks and hold one open.",
      teachFi: "Etsi sukat ja avaa toista sukkaa käteen.",
      bodyCueEn: "Use both hands to stretch the top open.",
      bodyCueFi: "Käytä molempia käsiä sukan yläosan avaamiseen.",
      completionCueEn: "the sock opening is ready for your foot",
      completionCueFi: "sukan aukko on valmis jalalle",
      whyEn: "Opening the sock first makes it easier for your foot to go in.",
      whyFi: "Sukan avaaminen ensin helpottaa jalan menemistä sisään.",
      fallbackCueEn: "you can start with one sock only",
      fallbackCueFi: "voit aloittaa vain yhdellä sukalla",
    }),
    movementStep(language, {
      id: "dress_put_on_socks",
      labelEn: "Put on socks",
      labelFi: "Laita sukat jalkaan",
      objectKey: "socks",
      sayEn: "Put on your socks.",
      sayFi: "Laita sukat jalkaan.",
      durationMs: 2800,
      teachEn: "Push your toes into the sock first, then pull the sock over your foot.",
      teachFi: "Työnnä varpaat ensin sukkaan ja vedä sitten sukka jalan päälle.",
      bodyCueEn: "Pull until the sock covers your heel and feels straight.",
      bodyCueFi: "Vedä kunnes sukka peittää kantapään ja tuntuu suoralla.",
      completionCueEn: "the sock covers your foot and heel",
      completionCueFi: "sukka peittää jalan ja kantapään",
      whyEn: "Socks help your feet feel ready for shoes.",
      whyFi: "Sukat auttavat jalkoja valmistautumaan kenkiin.",
      fallbackCueEn: "you can do one sock all the way first",
      fallbackCueFi: "voit tehdä ensin yhden sukan valmiiksi asti",
    }),
  ];
}

function buildShoesBackpackSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("ready_find_shoes", "Etsi kengat", "shoes", "Etsi kengat.", 2200),
      step("ready_put_on_shoes", "Laita kengat jalkaan", "shoes", "Laita kengat jalkaan.", 3200),
      step("ready_find_backpack", "Etsi reppu", "backpack", "Etsi reppu.", 2200),
      step("ready_pick_up_backpack", "Ota reppu", "backpack", "Ota reppu.", 2200),
    ];
  }

  return [
    step("ready_find_shoes", "Find shoes", "shoes", "Find your shoes.", 2200),
    step("ready_put_on_shoes", "Put on shoes", "shoes", "Put on your shoes.", 3200),
    step("ready_find_backpack", "Find backpack", "backpack", "Find your backpack.", 2200),
    step("ready_pick_up_backpack", "Pick up backpack", "backpack", "Pick up your backpack.", 2200),
  ];
}

function buildSnackSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("snack_get_snack", "Ota valipala", "bowl", "Ota valipala.", 2400),
      step("snack_get_water", "Ota vesi", "water_bottle", "Ota vesi.", 2200),
      step("snack_take_bite", "Ota pala", "apple", "Ota pieni pala.", 2600),
      step("snack_take_drink", "Ota juoma", "water_bottle", "Ota juoma vetta.", 2400),
    ];
  }

  return [
    step("snack_get_snack", "Get snack", "bowl", "Get your snack.", 2400),
    step("snack_get_water", "Get water", "water_bottle", "Get your water.", 2200),
    step("snack_take_bite", "Take a bite", "apple", "Take a bite.", 2600),
    step("snack_take_drink", "Take a drink", "water_bottle", "Take a drink of water.", 2400),
  ];
}

function buildCalmBreathingSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("calm_sit_down", "Istu alas", "weighted_blanket", "Istu alas rauhoittumispaikkaan.", 2600),
      step("calm_hold_bubble", "Katso hengityskuplaa", "breathing_bubble", "Katso hengityskuplaa.", 2600),
      step("calm_breathe_in", "Hengita sisaan", "breathing_bubble", "Hengita hitaasti sisaan.", 3200),
      step("calm_breathe_out", "Hengita ulos", "breathing_bubble", "Hengita hitaasti ulos.", 3200),
      step("calm_repeat", "Yksi hidas hengitys", "calm_jar", "Ota viela yksi hidas hengitys.", 3200),
    ];
  }

  return [
    step("calm_sit_down", "Sit down", "weighted_blanket", "Sit down in your calm spot.", 2600),
    step("calm_hold_bubble", "Look at breathing bubble", "breathing_bubble", "Look at the breathing bubble.", 2600),
    step("calm_breathe_in", "Breathe in", "breathing_bubble", "Breathe in slowly.", 3200),
    step("calm_breathe_out", "Breathe out", "breathing_bubble", "Breathe out slowly.", 3200),
    step("calm_repeat", "One more slow breath", "calm_jar", "Take one more slow breath.", 3200),
  ];
}

function buildWakeUpSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("wake_open_eyes", "Avaa silmat", "bed", "Avaa silmat.", 2200),
      step("wake_sit_up", "Nouse istumaan", "bed", "Nouse istumaan sangyssa.", 2600),
      step("wake_feet_down", "Laita jalat lattialle", "bed", "Laita jalat lattialle.", 2400),
      step("wake_stand_up", "Nouse seisomaan", "bed", "Nouse hitaasti seisomaan.", 2400),
    ];
  }

  return [
    step("wake_open_eyes", "Open eyes", "bed", "Open your eyes.", 2200),
    step("wake_sit_up", "Sit up", "bed", "Sit up on your bed.", 2600),
    step("wake_feet_down", "Put feet down", "bed", "Put your feet on the floor.", 2400),
    step("wake_stand_up", "Stand up", "bed", "Stand up slowly.", 2400),
  ];
}

function buildCleanupSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("cleanup_find_toy", "Etsi lelu", "toy", "Etsi ensin yksi lelu.", 2200),
      step("cleanup_pick_toy", "Nosta lelu", "toy_car", "Nosta lelu.", 2400),
      step("cleanup_pick_blocks", "Nosta palikat", "building_blocks", "Nosta palikat.", 2400),
      step("cleanup_put_away", "Laita lelut laatikkoon", "toy_box", "Laita lelut lelulaatikkoon.", 2600),
    ];
  }

  return [
    step("cleanup_find_toy", "Find a toy", "toy", "Find one toy first.", 2200),
    step("cleanup_pick_toy", "Pick up toy", "toy_car", "Pick up the toy.", 2400),
    step("cleanup_pick_blocks", "Pick up blocks", "building_blocks", "Pick up the blocks.", 2400),
    step("cleanup_put_away", "Put toys in toy box", "toy_box", "Put the toys in the toy box.", 2600),
  ];
}

function buildHomeworkSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step("homework_go_to_workspace", "Mene tyopaikalle", "school_desk", "Mene rauhalliseen tyopaikkaan.", 2600),
      step("homework_get_backpack", "Ota reppu", "backpack", "Ota reppu esiin.", 2400),
      step("homework_take_out_notebook", "Ota vihko repusta", "notebook", "Ota vihko repusta.", 2600),
      step("homework_open_notebook", "Avaa vihko", "notebook", "Avaa vihko oikealta sivulta.", 2600),
      step("homework_pick_pencil", "Ota lyijykyna", "pencil", "Ota lyijykyna kateen.", 2400),
      step("homework_find_first_problem", "Etsi ensimmainen tehtava", "notebook", "Katso ensimmaista tehtavaa tai rivia.", 2800),
      step("homework_read_question", "Lue kysymys", "notebook", "Lue ensimmainen kysymys hitaasti.", 3200),
      step("homework_think_answer", "Mieti vastausta", "notebook", "Pysahdy ja mieti vastausta.", 3400),
      step("homework_write_answer", "Kirjoita vastaus", "pencil", "Kirjoita yksi vastaus.", 3600),
      step("homework_check_answer", "Tarkista vastaus", "notebook", "Katso, etta vastaus nayttaa valmiilta.", 2800),
      step("homework_put_back", "Laita tyo takaisin reppuun", "backpack", "Laita tyo takaisin reppuun kun olet valmis.", 2600),
    ];
  }

  return [
    step("homework_go_to_workspace", "Go to homework spot", "school_desk", "Go to your homework spot.", 2600),
    step("homework_get_backpack", "Get backpack", "backpack", "Get your backpack.", 2400),
    step("homework_take_out_notebook", "Take notebook out", "notebook", "Take your notebook out of your backpack.", 2600),
    step("homework_open_notebook", "Open notebook", "notebook", "Open your notebook to the right page.", 2600),
    step("homework_pick_pencil", "Pick up pencil", "pencil", "Pick up your pencil.", 2400),
    step("homework_find_first_problem", "Find first problem", "notebook", "Look for the first problem, line, or picture.", 2800),
    step("homework_read_question", "Read the question", "notebook", "Read the first question slowly.", 3200),
    step("homework_think_answer", "Think about the answer", "notebook", "Pause and think about your answer.", 3400),
    step("homework_write_answer", "Write one answer", "pencil", "Write one answer first.", 3600),
    step("homework_check_answer", "Check your answer", "notebook", "Look back and make sure your answer looks complete.", 2800),
    step("homework_put_back", "Put homework back", "backpack", "Put your homework back in your backpack when you are done.", 2600),
  ];
}

function buildRaiseHandSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  if (isFi(language)) {
    return [
      step(
        "classroom_notice_hand",
        "Katso katesi",
        "school_desk",
        "Katso katesi ensin.",
        2200,
        {
          objectLabel: "Kasi",
          teach: "Aloita katsomalla omaa katesi, jotta kehosi tietaa mika osa liikkuu.",
          bodyCue: "Pidä hartia rauhassa ja valmista käsivartta nousemaan ylöspäin.",
          completionCue: "olet valmis kun tiedät kumpi käsi nousee",
          why: "Oman käden huomaaminen tekee ohjeesta selkeämmän ja pienemmän aloittaa.",
          fallbackCue: "voit ensin koskea kättä toisella kädelläsi",
        }
      ),
      step(
        "classroom_lift_elbow",
        "Nosta kyynarpaa",
        "school_desk",
        "Nosta kyynarpaa vahan ylospain.",
        2400,
        {
          objectLabel: "Kasi",
          teach: "Nosta käsivartta vähän kerrallaan. Aloita kyynärpäästä.",
          bodyCue: "Liikuta käsivartta ylöspäin kohti olkapäätäsi.",
          completionCue: "olet valmis kun käsi ei ole enää vieressäsi",
          why: "Kyynärpään nostaminen auttaa koko kättä seuraamaan mukana.",
          fallbackCue: "voit nostaa käden ensin puoleenväliin",
        }
      ),
      step(
        "classroom_raise_hand_up",
        "Nosta kasi ylos",
        "school_desk",
        "Nosta kasi ylospain olkapaan ylapuolelle.",
        2600,
        {
          objectLabel: "Kasi",
          teach: "Jatka nostamista kunnes käsi on ylhäällä.",
          bodyCue: "Vie käsi ylös niin, että se näkyy muille ihmisille.",
          completionCue: "olet valmis kun käsi on olkapään yläpuolella",
          why: "Ylhäällä oleva käsi auttaa opettajaa tai aikuista näkemään, että haluat vuoron.",
          fallbackCue: "voit matkia Yimmaa ja nostaa käden yhtä korkealle",
        }
      ),
      step(
        "classroom_hold_hand_still",
        "Pida kasi ylhaalla",
        "school_desk",
        "Pida kasi ylhaalla hetki paikallaan.",
        2400,
        {
          objectLabel: "Kasi",
          teach: "Pidä käsi ylhäällä hetken aikaa.",
          bodyCue: "Pidä käsi paikallaan ja odota rauhassa.",
          completionCue: "olet valmis kun käsi pysyy ylhäällä ilman heilumista",
          why: "Paikallaan pysyvä käsi auttaa muita huomaamaan, että odotat vuoroa.",
          fallbackCue: "voit pitää käden ylhäällä vain yhden rauhallisen hetken",
        }
      ),
    ];
  }

  return [
    step(
      "classroom_notice_hand",
      "Look at your hand",
      "school_desk",
      "Look at your hand first.",
      2200,
      {
        objectLabel: "Hand",
        teach: "Start by looking at your own hand so your body knows what part will move.",
        bodyCue: "Keep your shoulder calm and get your arm ready to move up.",
        completionCue: "you know which hand is going to move",
        why: "Noticing your hand first makes the instruction smaller and clearer to start.",
        fallbackCue: "you can touch your hand first",
      }
    ),
    step(
      "classroom_lift_elbow",
      "Lift your elbow",
      "school_desk",
      "Lift your elbow a little bit.",
      2400,
      {
        objectLabel: "Hand",
        teach: "Lift your arm a little at a time. Start with your elbow.",
        bodyCue: "Move your arm upward toward your shoulder level.",
        completionCue: "your hand is not resting by your side anymore",
        why: "Lifting the elbow helps the whole arm start moving.",
        fallbackCue: "you can practice lifting it halfway first",
      }
    ),
    step(
      "classroom_raise_hand_up",
      "Raise your hand",
      "school_desk",
      "Raise your hand above your shoulder.",
      2600,
      {
        objectLabel: "Hand",
        teach: "Keep lifting until your hand is up.",
        bodyCue: "Move your hand high enough for other people to see it.",
        completionCue: "your hand is above your shoulder",
        why: "A raised hand helps the teacher or adult see that you want a turn.",
        fallbackCue: "you can copy Yimma and raise your hand to the same height",
      }
    ),
    step(
      "classroom_hold_hand_still",
      "Hold it still",
      "school_desk",
      "Hold your hand still for a moment.",
      2400,
      {
        objectLabel: "Hand",
        teach: "Keep your hand up for one quiet moment.",
        bodyCue: "Hold your hand still and wait calmly.",
        completionCue: "your hand stays up without waving",
        why: "A still hand is easier for other people to notice.",
        fallbackCue: "you only need to hold it up for one calm moment",
      }
    ),
  ];
}

function buildSitDownSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "classroom_find_chair",
      labelEn: "Find your chair",
      labelFi: "Etsi tuoli",
      objectKey: "chair",
      sayEn: "Find your chair.",
      sayFi: "Etsi tuoli.",
      durationMs: 2200,
      objectLabelEn: "Chair",
      objectLabelFi: "Tuoli",
      teachEn: "Look at the chair first so your body knows where it is going.",
      teachFi: "Katso ensin tuolia, jotta kehosi tietää minne se on menossa.",
      bodyCueEn: "Turn your body so it faces the chair.",
      bodyCueFi: "Käännä keho niin että se osoittaa tuolia kohti.",
      completionCueEn: "your body is facing the chair",
      completionCueFi: "kehosi osoittaa tuolia kohti",
      whyEn: "Facing the chair makes the sitting move clearer and safer.",
      whyFi: "Tuolia kohti kääntyminen tekee istumisesta selkeämmän ja turvallisemman.",
      fallbackCueEn: "you can stop and look at the chair for one calm moment",
      fallbackCueFi: "voit pysähtyä katsomaan tuolia yhden rauhallisen hetken",
    }),
    movementStep(language, {
      id: "classroom_move_back_to_chair",
      labelEn: "Back up to the chair",
      labelFi: "Liiku tuolin eteen",
      objectKey: "chair",
      sayEn: "Move close to the chair.",
      sayFi: "Liiku tuolin eteen.",
      durationMs: 2400,
      objectLabelEn: "Chair",
      objectLabelFi: "Tuoli",
      teachEn: "Take a small step until the chair is right behind your legs.",
      teachFi: "Ota pieni askel kunnes tuoli on aivan jalkojesi takana.",
      bodyCueEn: "Keep your feet still when you feel the chair behind you.",
      bodyCueFi: "Pidä jalat paikallaan kun tunnet tuolin takanasi.",
      completionCueEn: "the chair is touching or very close behind your legs",
      completionCueFi: "tuoli on kiinni jaloissa tai aivan niiden takana",
      whyEn: "Being close to the chair helps your body know where to bend down.",
      whyFi: "Tuolin lähellä oleminen auttaa kehoa tietämään mihin laskeutua.",
      fallbackCueEn: "you can take one tiny step back at a time",
      fallbackCueFi: "voit ottaa yhden pienen askeleen taakse kerrallaan",
    }),
    movementStep(language, {
      id: "classroom_bend_knees",
      labelEn: "Bend your knees",
      labelFi: "Taivuta polvia",
      objectKey: "chair",
      sayEn: "Bend your knees slowly.",
      sayFi: "Taivuta polvia hitaasti.",
      durationMs: 2400,
      objectLabelEn: "Chair",
      objectLabelFi: "Tuoli",
      teachEn: "Bend your knees and let your body go down slowly.",
      teachFi: "Taivuta polvia ja anna kehon mennä hitaasti alas.",
      bodyCueEn: "Keep your feet on the floor while your body lowers.",
      bodyCueFi: "Pidä jalat lattiassa samalla kun keho laskeutuu.",
      completionCueEn: "your body is lowering toward the chair",
      completionCueFi: "kehosi laskeutuu kohti tuolia",
      whyEn: "Bending slowly helps sitting feel safer and calmer.",
      whyFi: "Hidas polvien taivutus tekee istumisesta turvallisemman ja rauhallisemman.",
      fallbackCueEn: "you can bend a little, pause, and bend more",
      fallbackCueFi: "voit taivuttaa vähän, pysähtyä ja taivuttaa lisää",
    }),
    movementStep(language, {
      id: "classroom_rest_on_chair",
      labelEn: "Sit and stay",
      labelFi: "Istu ja pysy",
      objectKey: "chair",
      sayEn: "Sit and let your body stay there.",
      sayFi: "Istu ja anna kehon pysya siina.",
      durationMs: 2400,
      objectLabelEn: "Chair",
      objectLabelFi: "Tuoli",
      teachEn: "Let your bottom rest on the chair and keep your body there.",
      teachFi: "Anna pepun levätä tuolilla ja pidä keho siinä.",
      bodyCueEn: "Keep your feet on the floor and your body still for one calm moment.",
      bodyCueFi: "Pidä jalat lattiassa ja keho paikallaan yhden rauhallisen hetken.",
      completionCueEn: "your body is resting on the chair",
      completionCueFi: "kehosi lepää tuolilla",
      whyEn: "A still sitting body helps you listen and get ready for the next part.",
      whyFi: "Rauhallinen istuva keho auttaa kuuntelemaan ja valmistautumaan seuraavaan osaan.",
      fallbackCueEn: "you only need one calm sitting moment first",
      fallbackCueFi: "tarvitset ensin vain yhden rauhallisen istumishetken",
    }),
  ];
}

function buildLineUpSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "classroom_notice_line_spot",
      labelEn: "Find the line spot",
      labelFi: "Etsi jonopaikka",
      objectKey: "school_desk",
      sayEn: "Find where the line is.",
      sayFi: "Etsi missa jono on.",
      durationMs: 2200,
      objectLabelEn: "Line spot",
      objectLabelFi: "Jonopaikka",
      teachEn: "Look for the place where other people are standing.",
      teachFi: "Katso paikkaa jossa muut ihmiset seisovat.",
      bodyCueEn: "Turn your eyes and body toward that spot.",
      bodyCueFi: "Käännä katse ja keho sitä paikkaa kohti.",
      completionCueEn: "you can see the place where the line is",
      completionCueFi: "näet paikan missä jono on",
      whyEn: "Finding the line spot tells your body where to go next.",
      whyFi: "Jonopaikan löytäminen kertoo keholle minne mennään seuraavaksi.",
      fallbackCueEn: "you can look for one person to stand behind",
      fallbackCueFi: "voit etsiä yhden ihmisen jonka taakse mennä",
    }),
    movementStep(language, {
      id: "classroom_walk_to_line",
      labelEn: "Walk to the line",
      labelFi: "Kavele jonoon",
      objectKey: "school_desk",
      sayEn: "Walk to the line.",
      sayFi: "Kavele jonoon.",
      durationMs: 2400,
      objectLabelEn: "Line spot",
      objectLabelFi: "Jonopaikka",
      teachEn: "Take slow steps until your body reaches the line.",
      teachFi: "Ota hitaita askelia kunnes kehosi tulee jonoon asti.",
      bodyCueEn: "Stop your feet when you reach the right spot.",
      bodyCueFi: "Pysäytä jalat kun saavut oikeaan paikkaan.",
      completionCueEn: "your body has reached the line",
      completionCueFi: "kehosi on saavuttanut jonon",
      whyEn: "Walking all the way to the line helps you join the group.",
      whyFi: "Perille jonoon käveleminen auttaa liittymään ryhmään.",
      fallbackCueEn: "you can take one step, then one more",
      fallbackCueFi: "voit ottaa yhden askeleen ja sitten vielä yhden",
    }),
    movementStep(language, {
      id: "classroom_stand_behind",
      labelEn: "Stand behind",
      labelFi: "Seiso toisen takana",
      objectKey: "backpack",
      sayEn: "Stand behind the next person.",
      sayFi: "Seiso seuraavan takana.",
      durationMs: 2400,
      objectLabelEn: "Person in line",
      objectLabelFi: "Jonossa oleva",
      teachEn: "Stop behind the next person and leave a little space.",
      teachFi: "Pysähdy seuraavan taakse ja jätä vähän tilaa.",
      bodyCueEn: "Keep your feet still and your body facing forward.",
      bodyCueFi: "Pidä jalat paikallaan ja keho eteenpäin.",
      completionCueEn: "you are standing behind the next person",
      completionCueFi: "seisot seuraavan ihmisen takana",
      whyEn: "Standing behind the next person helps the line stay organized.",
      whyFi: "Seisominen seuraavan takana auttaa pitämään jonon järjestyksessä.",
      fallbackCueEn: "you can stop with one arm of space first",
      fallbackCueFi: "voit pysähtyä ensin yhden käsivarren verran tilaa jättäen",
    }),
    movementStep(language, {
      id: "classroom_wait_in_line",
      labelEn: "Wait in line",
      labelFi: "Odota jonossa",
      objectKey: "timer",
      sayEn: "Wait in line for one calm moment.",
      sayFi: "Odota jonossa yksi rauhallinen hetki.",
      durationMs: 2400,
      objectLabelEn: "Line",
      objectLabelFi: "Jono",
      teachEn: "Keep your body in the same place and wait.",
      teachFi: "Pidä keho samassa paikassa ja odota.",
      bodyCueEn: "Face forward and let your hands stay calm.",
      bodyCueFi: "Pidä katse eteenpäin ja kädet rauhallisina.",
      completionCueEn: "your body stays in the line without leaving",
      completionCueFi: "kehosi pysyy jonossa lähtemättä pois",
      whyEn: "Waiting in line helps everyone get a turn in order.",
      whyFi: "Jonossa odottaminen auttaa kaikkia saamaan vuoron järjestyksessä.",
      fallbackCueEn: "you only need one calm waiting moment first",
      fallbackCueFi: "tarvitset ensin vain yhden rauhallisen odotushetken",
    }),
  ];
}

function buildAskForHelpSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "classroom_notice_stuck",
      labelEn: "Notice you are stuck",
      labelFi: "Huomaa etta tarvitset apua",
      objectKey: "notebook",
      sayEn: "Notice the part that feels hard.",
      sayFi: "Huomaa kohta joka tuntuu vaikealta.",
      durationMs: 2200,
      objectLabelEn: "Hard part",
      objectLabelFi: "Vaikea kohta",
      teachEn: "Stop and look at the hard part instead of rushing past it.",
      teachFi: "Pysähdy ja katso vaikeaa kohtaa sen sijaan että kiirehtisit sen ohi.",
      bodyCueEn: "Let your eyes stay on the hard part for one moment.",
      bodyCueFi: "Anna katseen pysyä vaikeassa kohdassa yhden hetken.",
      completionCueEn: "you know which part is hard",
      completionCueFi: "tiedät mikä osa on vaikea",
      whyEn: "Knowing what feels hard helps you ask for the right help.",
      whyFi: "Sen tietäminen mikä tuntuu vaikealta auttaa pyytämään oikeanlaista apua.",
      fallbackCueEn: "you can point to the hard part first",
      fallbackCueFi: "voit osoittaa vaikeaa kohtaa ensin",
    }),
    movementStep(language, {
      id: "classroom_find_helper",
      labelEn: "Look at the helper",
      labelFi: "Katso auttajaa",
      objectKey: "school_desk",
      sayEn: "Look at the teacher or helper.",
      sayFi: "Katso opettajaa tai auttajaa.",
      durationMs: 2200,
      objectLabelEn: "Helper",
      objectLabelFi: "Auttaja",
      teachEn: "Turn your eyes and body toward the person who can help.",
      teachFi: "Käännä katse ja keho sitä ihmistä kohti joka voi auttaa.",
      bodyCueEn: "Face them so they can see you need something.",
      bodyCueFi: "Käänny heitä kohti jotta he näkevät että tarvitset jotain.",
      completionCueEn: "your body is facing the helper",
      completionCueFi: "kehosi osoittaa auttajaa kohti",
      whyEn: "Looking toward the helper makes your help request easier to notice.",
      whyFi: "Auttajaan katsominen tekee avunpyynnöstä helpommin huomattavan.",
      fallbackCueEn: "you can look first even if you are not ready to talk yet",
      fallbackCueFi: "voit katsoa ensin vaikka et olisi vielä valmis puhumaan",
    }),
    movementStep(language, {
      id: "classroom_use_help_words",
      labelEn: "Use help words",
      labelFi: "Sano tarvitsevasi apua",
      objectKey: "mirror",
      sayEn: "Say, I need help.",
      sayFi: "Sano, tarvitsen apua.",
      durationMs: 2400,
      objectLabelEn: "Help words",
      objectLabelFi: "Apusanat",
      teachEn: "Use a short help sentence like, I need help, please.",
      teachFi: "Käytä lyhyttä apulausetta kuten, tarvitsen apua, kiitos.",
      bodyCueEn: "Let your mouth say the short help words or say them quietly.",
      bodyCueFi: "Anna suun sanoa lyhyet apusanat tai sano ne hiljaa.",
      completionCueEn: "the helper can hear or understand your help words",
      completionCueFi: "auttaja kuulee tai ymmärtää apusanasi",
      whyEn: "Help words tell another person what your body and brain need.",
      whyFi: "Apusanat kertovat toiselle ihmiselle mitä keho ja mieli tarvitsevat.",
      fallbackCueEn: "you can say just help or point and say this part",
      fallbackCueFi: "voit sanoa vain apua tai osoittaa ja sanoa tämä kohta",
    }),
    movementStep(language, {
      id: "classroom_show_hard_part",
      labelEn: "Show the hard part",
      labelFi: "Nayta vaikea kohta",
      objectKey: "notebook",
      sayEn: "Show the hard part.",
      sayFi: "Nayta vaikea kohta.",
      durationMs: 2400,
      objectLabelEn: "Hard part",
      objectLabelFi: "Vaikea kohta",
      teachEn: "Point to the part that feels hard so the helper can see it too.",
      teachFi: "Osoita kohtaa joka tuntuu vaikealta jotta auttaja näkee sen myös.",
      bodyCueEn: "Keep your finger or eyes on the hard part.",
      bodyCueFi: "Pidä sormi tai katse vaikeassa kohdassa.",
      completionCueEn: "the helper can see the hard part with you",
      completionCueFi: "auttaja näkee vaikean kohdan kanssasi",
      whyEn: "Showing the hard part helps the helper know what support to give.",
      whyFi: "Vaikean kohdan näyttäminen auttaa auttajaa tietämään mitä tukea antaa.",
      fallbackCueEn: "you can tap the page or hold it out",
      fallbackCueFi: "voit napauttaa sivua tai pitää sitä esillä",
    }),
  ];
}

function buildComeHereSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "movement_notice_person",
      labelEn: "Look at me",
      labelFi: "Katso minua",
      objectKey: "school_desk",
      sayEn: "Look at me first.",
      sayFi: "Katso minua ensin.",
      durationMs: 2200,
      objectLabelEn: "Person calling you",
      objectLabelFi: "Sinua kutsuva ihminen",
      teachingPatternType: "body_part_focus",
      teachEn: "Find the person who is calling you.",
      teachFi: "Etsi ihminen joka kutsuu sinua.",
      bodyCueEn: "Turn your eyes and body toward them.",
      bodyCueFi: "Käännä katse ja keho häntä kohti.",
      completionCueEn: "your body is facing the person",
      completionCueFi: "kehosi osoittaa ihmistä kohti",
      whyEn: "Looking first helps your body know where to go.",
      whyFi: "Ensin katsominen auttaa kehoa tietämään minne mennä.",
      fallbackCueEn: "you can stop and look before you move",
      fallbackCueFi: "voit pysähtyä katsomaan ennen kuin liikut",
    }),
    movementStep(language, {
      id: "movement_walk_closer",
      labelEn: "Walk closer",
      labelFi: "Kavele lahemmäs",
      objectKey: "school_desk",
      sayEn: "Walk closer.",
      sayFi: "Kavele lahemmäs.",
      durationMs: 2400,
      objectLabelEn: "Person calling you",
      objectLabelFi: "Sinua kutsuva ihminen",
      teachingPatternType: "move_to_target",
      teachEn: "Take slow steps toward the person.",
      teachFi: "Ota hitaita askelia ihmistä kohti.",
      bodyCueEn: "Move your feet until you are close enough to stop.",
      bodyCueFi: "Liikuta jalkoja kunnes olet tarpeeksi lähellä pysähtyäksesi.",
      completionCueEn: "you are near the person",
      completionCueFi: "olet ihmisen lähellä",
      whyEn: "Walking closer helps you join the next part together.",
      whyFi: "Lähemmäs käveleminen auttaa liittymään seuraavaan osaan yhdessä.",
      fallbackCueEn: "you can take one step at a time",
      fallbackCueFi: "voit ottaa yhden askeleen kerrallaan",
    }),
    movementStep(language, {
      id: "movement_stop_here",
      labelEn: "Stop here",
      labelFi: "Pysahdy tahan",
      objectKey: "school_desk",
      sayEn: "Stop your body here.",
      sayFi: "Pysayta keho tahan.",
      durationMs: 2200,
      objectLabelEn: "Safe spot",
      objectLabelFi: "Turvallinen paikka",
      teachingPatternType: "hold_position",
      teachEn: "Let your body stop in the new place.",
      teachFi: "Anna kehon pysähtyä uuteen paikkaan.",
      bodyCueEn: "Keep your feet still for one calm moment.",
      bodyCueFi: "Pidä jalat paikallaan yhden rauhallisen hetken.",
      completionCueEn: "your feet have stopped moving",
      completionCueFi: "jalkasi ovat lakanneet liikkumasta",
      whyEn: "Stopping helps your body know it reached the right place.",
      whyFi: "Pysähtyminen auttaa kehoa tietämään että oikea paikka löytyi.",
      fallbackCueEn: "you only need one calm stop first",
      fallbackCueFi: "tarvitset ensin vain yhden rauhallisen pysähdyksen",
    }),
  ];
}

function buildStandUpSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "movement_feet_ready",
      labelEn: "Put feet ready",
      labelFi: "Laita jalat valmiiksi",
      objectKey: "chair",
      sayEn: "Put your feet on the floor.",
      sayFi: "Laita jalat lattialle.",
      durationMs: 2200,
      objectLabelEn: "Feet",
      objectLabelFi: "Jalat",
      teachingPatternType: "body_part_focus",
      teachEn: "Get both feet ready on the floor first.",
      teachFi: "Laita molemmat jalat valmiiksi lattialle ensin.",
      bodyCueEn: "Press your feet down so your body can push up.",
      bodyCueFi: "Paina jalkoja alas jotta keho voi nousta ylös.",
      completionCueEn: "both feet are on the floor",
      completionCueFi: "molemmat jalat ovat lattialla",
      whyEn: "Feet on the floor help your body stand safely.",
      whyFi: "Jalat lattialla auttavat kehoa nousemaan turvallisesti.",
      fallbackCueEn: "you can place one foot and then the other",
      fallbackCueFi: "voit laittaa ensin toisen jalan ja sitten toisen",
    }),
    movementStep(language, {
      id: "movement_lean_forward",
      labelEn: "Lean forward",
      labelFi: "Nojaa eteen",
      objectKey: "chair",
      sayEn: "Lean your body forward.",
      sayFi: "Nojaa kehoa eteen.",
      durationMs: 2200,
      objectLabelEn: "Body",
      objectLabelFi: "Keho",
      teachingPatternType: "move_to_target",
      teachEn: "Bring your body a little forward before you stand.",
      teachFi: "Tuo kehoa vähän eteen ennen kuin nouset.",
      bodyCueEn: "Let your nose and shoulders move forward first.",
      bodyCueFi: "Anna nenän ja hartioiden liikkua ensin eteenpäin.",
      completionCueEn: "your body is leaning forward",
      completionCueFi: "kehosi nojaa eteenpäin",
      whyEn: "Leaning forward helps your body get ready to lift up.",
      whyFi: "Eteen nojaaminen auttaa kehoa valmistautumaan nousuun.",
      fallbackCueEn: "you can lean just a little first",
      fallbackCueFi: "voit nojata ensin vain vähän",
    }),
    movementStep(language, {
      id: "movement_push_up",
      labelEn: "Push up to stand",
      labelFi: "Ponnista seisomaan",
      objectKey: "chair",
      sayEn: "Push up to stand.",
      sayFi: "Ponnista seisomaan.",
      durationMs: 2400,
      objectLabelEn: "Body",
      objectLabelFi: "Keho",
      teachingPatternType: "move_to_target",
      teachEn: "Push through your feet until your body rises up.",
      teachFi: "Ponnista jaloista kunnes keho nousee ylös.",
      bodyCueEn: "Straighten your legs as your body lifts.",
      bodyCueFi: "Ojenna jalkoja samalla kun keho nousee.",
      completionCueEn: "your body is up off the chair",
      completionCueFi: "kehosi on ylhäällä irti tuolista",
      whyEn: "Standing up helps your body get ready to move to the next place.",
      whyFi: "Seisomaan nouseminen auttaa kehoa valmistautumaan seuraavaan paikkaan.",
      fallbackCueEn: "you can push a little, pause, and push more",
      fallbackCueFi: "voit ponnistaa vähän, pysähtyä ja ponnistaa lisää",
    }),
    movementStep(language, {
      id: "movement_stand_still",
      labelEn: "Stand still",
      labelFi: "Seiso paikallaan",
      objectKey: "chair",
      sayEn: "Stand still for a moment.",
      sayFi: "Seiso paikallaan hetki.",
      durationMs: 2200,
      objectLabelEn: "Standing body",
      objectLabelFi: "Seisova keho",
      teachingPatternType: "hold_position",
      teachEn: "Let your body stay upright for one calm moment.",
      teachFi: "Anna kehon pysyä pystyssä yhden rauhallisen hetken.",
      bodyCueEn: "Keep your feet under you and your body tall.",
      bodyCueFi: "Pidä jalat allasi ja keho pitkänä.",
      completionCueEn: "your body is standing and steady",
      completionCueFi: "kehosi seisoo ja on vakaa",
      whyEn: "A steady standing body helps you know the step is finished.",
      whyFi: "Vakaa seisova keho auttaa tietämään että vaihe on valmis.",
      fallbackCueEn: "you only need one calm standing moment",
      fallbackCueFi: "tarvitset vain yhden rauhallisen seisomishetken",
    }),
  ];
}

function buildWaitSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "movement_stop_body",
      labelEn: "Stop your body",
      labelFi: "Pysayta keho",
      objectKey: "timer",
      sayEn: "Stop your body here.",
      sayFi: "Pysayta keho tahan.",
      durationMs: 2200,
      objectLabelEn: "Waiting spot",
      objectLabelFi: "Odotuspaikka",
      teachingPatternType: "hold_position",
      teachEn: "Let your body stop in one place first.",
      teachFi: "Anna kehon pysähtyä ensin yhteen paikkaan.",
      bodyCueEn: "Keep your feet still.",
      bodyCueFi: "Pidä jalat paikallaan.",
      completionCueEn: "your feet have stopped moving",
      completionCueFi: "jalkasi ovat lakanneet liikkumasta",
      whyEn: "A stopped body makes waiting easier to feel.",
      whyFi: "Pysähtynyt keho tekee odottamisesta helpompaa tuntea.",
      fallbackCueEn: "you only need one still moment first",
      fallbackCueFi: "tarvitset ensin vain yhden paikallisen hetken",
    }),
    movementStep(language, {
      id: "movement_keep_hands_calm",
      labelEn: "Keep hands calm",
      labelFi: "Pidä kadet rauhallisina",
      objectKey: "timer",
      sayEn: "Keep your hands calm.",
      sayFi: "Pidä kadet rauhallisina.",
      durationMs: 2200,
      objectLabelEn: "Hands",
      objectLabelFi: "Kadet",
      teachingPatternType: "wait_regulation",
      teachEn: "Let your hands rest quietly while you wait.",
      teachFi: "Anna käsien levätä rauhallisesti odottamisen aikana.",
      bodyCueEn: "Hands can stay by your body or together.",
      bodyCueFi: "Kädet voivat olla kehon vieressä tai yhdessä.",
      completionCueEn: "your hands are not busy moving",
      completionCueFi: "kädet eivät liiku kiireisesti",
      whyEn: "Calm hands help the whole body wait more easily.",
      whyFi: "Rauhalliset kädet auttavat koko kehoa odottamaan helpommin.",
      fallbackCueEn: "you can hold your own hands together",
      fallbackCueFi: "voit pitää omia käsiäsi yhdessä",
    }),
    movementStep(language, {
      id: "movement_wait_one_moment",
      labelEn: "Wait one calm moment",
      labelFi: "Odota yksi rauhallinen hetki",
      objectKey: "timer",
      sayEn: "Wait for one calm moment.",
      sayFi: "Odota yksi rauhallinen hetki.",
      durationMs: 2400,
      objectLabelEn: "Waiting time",
      objectLabelFi: "Odotusaika",
      teachingPatternType: "wait_regulation",
      teachEn: "Stay there while the waiting moment happens.",
      teachFi: "Pysy siinä odotushetken ajan.",
      bodyCueEn: "Breathe and let the moment pass.",
      bodyCueFi: "Hengitä ja anna hetken mennä ohi.",
      completionCueEn: "you stayed for one calm moment",
      completionCueFi: "pysyit yhden rauhallisen hetken",
      whyEn: "Waiting helps your body get ready for the next turn.",
      whyFi: "Odottaminen auttaa kehoa valmistautumaan seuraavaan vuoroon.",
      fallbackCueEn: "you can wait for just one breath first",
      fallbackCueFi: "voit odottaa ensin vain yhden hengityksen verran",
    }),
  ];
}

function buildMyTurnSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "social_notice_turn",
      labelEn: "Notice your turn",
      labelFi: "Huomaa oma vuoro",
      objectKey: "timer",
      sayEn: "Notice that it is your turn now.",
      sayFi: "Huomaa että nyt on sinun vuorosi.",
      durationMs: 2200,
      objectLabelEn: "Turn",
      objectLabelFi: "Vuoro",
      teachingPatternType: "social_signal",
      teachEn: "Look for the moment when the other turn ends and your turn begins.",
      teachFi: "Katso hetkeä jolloin toisen vuoro loppuu ja sinun vuorosi alkaa.",
      bodyCueEn: "Keep your body ready instead of moving too fast.",
      bodyCueFi: "Pidä keho valmiina sen sijaan että liikut liian nopeasti.",
      completionCueEn: "you know it is your turn",
      completionCueFi: "tiedät että nyt on sinun vuorosi",
      whyEn: "Knowing your turn helps you join at the right time.",
      whyFi: "Oman vuoron huomaaminen auttaa liittymään oikeaan aikaan.",
      fallbackCueEn: "you can whisper my turn to yourself first",
      fallbackCueFi: "voit kuiskata ensin itsellesi minun vuoro",
    }),
    movementStep(language, {
      id: "social_move_in",
      labelEn: "Move in for your turn",
      labelFi: "Liiku omaan vuoroon",
      objectKey: "school_desk",
      sayEn: "Move in for your turn.",
      sayFi: "Liiku omaan vuoroon.",
      durationMs: 2400,
      objectLabelEn: "Turn spot",
      objectLabelFi: "Vuoropaikka",
      teachingPatternType: "move_to_target",
      teachEn: "Take one small move into the turn spot.",
      teachFi: "Tee yksi pieni liike vuoropaikkaan.",
      bodyCueEn: "Move your body in when the space is ready.",
      bodyCueFi: "Liikuta kehoa sisään kun paikka on valmis.",
      completionCueEn: "your body is in the turn spot",
      completionCueFi: "kehosi on vuoropaikassa",
      whyEn: "Moving in at the right time helps turns feel clear.",
      whyFi: "Oikeaan aikaan siirtyminen auttaa vuoroja tuntumaan selkeiltä.",
      fallbackCueEn: "you can take one small step first",
      fallbackCueFi: "voit ottaa ensin yhden pienen askeleen",
    }),
    movementStep(language, {
      id: "social_do_small_turn",
      labelEn: "Do your small turn",
      labelFi: "Tee oma pieni vuoro",
      objectKey: "school_desk",
      sayEn: "Do your part now.",
      sayFi: "Tee oma osa nyt.",
      durationMs: 2400,
      objectLabelEn: "Turn job",
      objectLabelFi: "Vuorotehtava",
      teachingPatternType: "social_signal",
      teachEn: "Do the small part that belongs to your turn.",
      teachFi: "Tee pieni osa joka kuuluu sinun vuoroosi.",
      bodyCueEn: "Stay with just your part, not the whole thing.",
      bodyCueFi: "Pysy vain omassa osassasi, et koko jutussa.",
      completionCueEn: "you finished your part of the turn",
      completionCueFi: "olet tehnyt oman osasi vuorosta",
      whyEn: "Doing your own part helps everyone share the activity.",
      whyFi: "Oman osan tekeminen auttaa kaikkia jakamaan toiminnan.",
      fallbackCueEn: "you can do just one small part of your turn",
      fallbackCueFi: "voit tehdä vain yhden pienen osan omasta vuorostasi",
    }),
  ];
}

function buildListenSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "social_stop_talking",
      labelEn: "Stop your voice",
      labelFi: "Pysayta oma aani",
      objectKey: "timer",
      sayEn: "Make your voice quiet first.",
      sayFi: "Tee oma aani ensin hiljaiseksi.",
      durationMs: 2200,
      objectLabelEn: "Quiet voice",
      objectLabelFi: "Hiljainen aani",
      teachingPatternType: "wait_regulation",
      teachEn: "Make space for listening by making your own voice quiet.",
      teachFi: "Tee tilaa kuuntelemiselle hiljentämällä oma äänesi.",
      bodyCueEn: "Let your mouth rest for a moment.",
      bodyCueFi: "Anna suun levätä hetki.",
      completionCueEn: "your own voice is quiet",
      completionCueFi: "oma äänesi on hiljaa",
      whyEn: "A quiet voice makes it easier to hear another person.",
      whyFi: "Hiljainen ääni tekee toisen ihmisen kuulemisesta helpompaa.",
      fallbackCueEn: "you can whisper to quiet and then stop",
      fallbackCueFi: "voit kuiskata hiljaiseksi ja sitten pysähtyä",
    }),
    movementStep(language, {
      id: "social_turn_ears_body",
      labelEn: "Turn to listen",
      labelFi: "Käänny kuuntelemaan",
      objectKey: "school_desk",
      sayEn: "Turn your body to listen.",
      sayFi: "Käännä keho kuuntelemaan.",
      durationMs: 2200,
      objectLabelEn: "Speaker",
      objectLabelFi: "Puhuja",
      teachingPatternType: "body_part_focus",
      teachEn: "Turn your body and ears toward the speaker.",
      teachFi: "Käännä keho ja korvat puhujaa kohti.",
      bodyCueEn: "Point your face toward the voice.",
      bodyCueFi: "Suuntaa kasvot ääntä kohti.",
      completionCueEn: "your face is turned toward the speaker",
      completionCueFi: "kasvosi ovat kääntyneet puhujaa kohti",
      whyEn: "Turning toward the speaker helps your brain catch the words.",
      whyFi: "Puhujaa kohti kääntyminen auttaa aivoja saamaan sanat kiinni.",
      fallbackCueEn: "you can turn just your face first",
      fallbackCueFi: "voit kääntää ensin vain kasvot",
    }),
    movementStep(language, {
      id: "social_hold_listening",
      labelEn: "Hold listening",
      labelFi: "Pida kuuntelu paalla",
      objectKey: "timer",
      sayEn: "Stay with listening for one moment.",
      sayFi: "Pysy kuuntelemassa yhden hetken.",
      durationMs: 2400,
      objectLabelEn: "Listening moment",
      objectLabelFi: "Kuunteluhetki",
      teachingPatternType: "hold_position",
      teachEn: "Keep your body there while the words come in.",
      teachFi: "Pidä keho siinä samalla kun sanat tulevat sisään.",
      bodyCueEn: "Stay quiet and let your brain hear.",
      bodyCueFi: "Pysy hiljaa ja anna aivojen kuulla.",
      completionCueEn: "you stayed for one listening moment",
      completionCueFi: "pysyit yhden kuunteluhetken",
      whyEn: "Listening helps you know what happens next.",
      whyFi: "Kuunteleminen auttaa tietämään mitä tapahtuu seuraavaksi.",
      fallbackCueEn: "you only need one listening moment first",
      fallbackCueFi: "tarvitset ensin vain yhden kuunteluhetken",
    }),
  ];
}

function buildLookAtTeacherSequence(language?: YimmaVoiceLanguage): MicroAction[] {
  return [
    movementStep(language, {
      id: "social_find_teacher",
      labelEn: "Find the teacher",
      labelFi: "Etsi opettaja",
      objectKey: "school_desk",
      sayEn: "Find the teacher first.",
      sayFi: "Etsi opettaja ensin.",
      durationMs: 2200,
      objectLabelEn: "Teacher",
      objectLabelFi: "Opettaja",
      teachingPatternType: "body_part_focus",
      teachEn: "Look for where the teacher is standing.",
      teachFi: "Katso missä opettaja seisoo.",
      bodyCueEn: "Move your eyes until you find the teacher.",
      bodyCueFi: "Liikuta katsetta kunnes löydät opettajan.",
      completionCueEn: "you can see the teacher",
      completionCueFi: "näet opettajan",
      whyEn: "Finding the teacher helps your attention know where to go.",
      whyFi: "Opettajan löytäminen auttaa tarkkaavuutta tietämään minne mennä.",
      fallbackCueEn: "you can start by finding the teacher's place in the room",
      fallbackCueFi: "voit aloittaa löytämällä opettajan paikan huoneessa",
    }),
    movementStep(language, {
      id: "social_eyes_on_teacher",
      labelEn: "Eyes on teacher",
      labelFi: "Silmät opettajaan",
      objectKey: "school_desk",
      sayEn: "Put your eyes on the teacher.",
      sayFi: "Laita silmat opettajaan.",
      durationMs: 2200,
      objectLabelEn: "Teacher",
      objectLabelFi: "Opettaja",
      teachingPatternType: "body_part_focus",
      teachEn: "Let your eyes stay on the teacher for one moment.",
      teachFi: "Anna silmien pysyä opettajassa yhden hetken.",
      bodyCueEn: "Keep looking there instead of around the room.",
      bodyCueFi: "Pidä katse siellä sen sijaan että katsot ympäri huonetta.",
      completionCueEn: "your eyes are staying on the teacher",
      completionCueFi: "silmäsi pysyvät opettajassa",
      whyEn: "Eyes on the teacher help your brain catch the important part.",
      whyFi: "Silmät opettajassa auttavat aivoja saamaan tärkeän osan kiinni.",
      fallbackCueEn: "you can look there for one calm second first",
      fallbackCueFi: "voit katsoa sinne ensin yhden rauhallisen sekunnin",
    }),
    movementStep(language, {
      id: "social_hold_teacher_focus",
      labelEn: "Keep looking",
      labelFi: "Pida katse",
      objectKey: "timer",
      sayEn: "Keep looking for one calm moment.",
      sayFi: "Pida katse yhden rauhallisen hetken.",
      durationMs: 2200,
      objectLabelEn: "Teacher",
      objectLabelFi: "Opettaja",
      teachingPatternType: "hold_position",
      teachEn: "Hold your looking there long enough for the message to land.",
      teachFi: "Pidä katse siinä tarpeeksi pitkään jotta viesti ehtii tulla perille.",
      bodyCueEn: "Stay with your eyes there while the teacher talks.",
      bodyCueFi: "Pidä katse siellä samalla kun opettaja puhuu.",
      completionCueEn: "you stayed looking for one calm moment",
      completionCueFi: "pysyit katsomassa yhden rauhallisen hetken",
      whyEn: "Keeping your eyes there helps you stay with the instruction.",
      whyFi: "Katseen pitäminen siellä auttaa pysymään ohjeessa mukana.",
      fallbackCueEn: "you only need one calm looking moment first",
      fallbackCueFi: "tarvitset ensin vain yhden rauhallisen katsomishetken",
    }),
  ];
}

function buildMovementTeachingSequence(args: BuildArgs): MicroAction[] {
  const kind = inferMovementTeachingKind(textOf(args));
  switch (kind) {
    case "raise_hand":
      return buildRaiseHandSequence(args.voiceLanguage);
    case "sit_down":
      return buildSitDownSequence(args.voiceLanguage);
    case "line_up":
      return buildLineUpSequence(args.voiceLanguage);
    case "ask_for_help":
      return buildAskForHelpSequence(args.voiceLanguage);
    case "come_here":
      return buildComeHereSequence(args.voiceLanguage);
    case "stand_up":
      return buildStandUpSequence(args.voiceLanguage);
    case "wait":
      return buildWaitSequence(args.voiceLanguage);
    case "my_turn":
      return buildMyTurnSequence(args.voiceLanguage);
    case "listen":
      return buildListenSequence(args.voiceLanguage);
    case "look_at_teacher":
      return buildLookAtTeacherSequence(args.voiceLanguage);
    default:
      return buildGenericSequence(args);
  }
}

function buildGenericSequence(args: BuildArgs): MicroAction[] {
  const cleanTitle = String(args.title || "Routine step").trim() || "Routine step";

  if (isFi(args.voiceLanguage)) {
    return [
      step("generic_focus", "Katso", "toy", `Katso tata vaihetta: ${cleanTitle}.`, 2400),
      step("generic_start", "Aloita vaihe", "toy", `Aloita: ${cleanTitle}.`, 2600),
      step("generic_finish", "Viimeistele vaihe", "toy", "Viimeistele vaihe kun olet valmis.", 2600),
    ];
  }

  return [
    step("generic_focus", "Focus", "toy", `Look at this step: ${cleanTitle}.`, 2400),
    step("generic_start", "Start the step", "toy", `Start: ${cleanTitle}.`, 2600),
    step("generic_finish", "Finish the step", "toy", "Finish the step when you are done.", 2600),
  ];
}

export function buildRoutineMicroActions(args: BuildArgs): MicroAction[] {
  switch (args.actionId) {
    case "bathroom_toilet":
      return buildBathroomToiletSequence(args.voiceLanguage);
    case "wash_hands":
      return buildWashHandsSequence(args.voiceLanguage);
    case "brush_teeth":
      return buildBrushTeethSequence(args.voiceLanguage);
    case "get_dressed":
      return buildDressSequence(args.voiceLanguage);
    case "shoes_backpack":
      return buildShoesBackpackSequence(args.voiceLanguage);
    case "snack_drink":
      return buildSnackSequence(args.voiceLanguage);
    case "calm_breathing":
      return buildCalmBreathingSequence(args.voiceLanguage);
    case "wake_up":
      return buildWakeUpSequence(args.voiceLanguage);
    case "cleanup_toys":
      return buildCleanupSequence(args.voiceLanguage);
    case "homework_focus":
      return buildHomeworkSequence(args.voiceLanguage);
    case "classroom_action":
      return buildMovementTeachingSequence(args);
    case "generic":
      return buildGenericSequence(args);
  }

  const text = textOf(args);

  if (includesAny(text, ["go to toilet", "use toilet", "bathroom", "toilet paper", "flush"])) {
    return buildBathroomToiletSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["wash hands", "wash your hands", "soap", "dry hands", "rinse hands"])) {
    return buildWashHandsSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["brush teeth", "brush your teeth", "toothbrush", "toothpaste", "rinse mouth", "spit"])) {
    return buildBrushTeethSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["get dressed", "dress", "shirt", "pants", "socks", "clothes", "pajamas"])) {
    return buildDressSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["shoes", "backpack", "get ready", "ready for school"])) {
    return buildShoesBackpackSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["snack", "drink water", "take a drink", "eat", "breakfast", "lunch"])) {
    return buildSnackSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["breathe", "calm", "quiet time", "calm body", "slow breath"])) {
    return buildCalmBreathingSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["wake up", "sit up", "get out of bed"])) {
    return buildWakeUpSequence(args.voiceLanguage);
  }

  if (includesAny(text, ["homework", "school", "notebook", "pencil", "worksheet", "desk"])) {
    return buildHomeworkSequence(args.voiceLanguage);
  }

  if (inferMovementTeachingKind(text)) {
    return buildMovementTeachingSequence(args);
  }

  if (includesAny(text, ["put toys away", "clean up toys", "clean up", "put away", "toy"])) {
    return buildCleanupSequence(args.voiceLanguage);
  }

  return buildGenericSequence(args);
}
