import type { YimmaChildProfile, YimmaSensoryMode, YimmaVoiceLanguage } from "../domain/coreSpine";
import type { CompanionMemorySnapshot } from "../domain/companionSpine";

type CompanionTone = "steady" | "gentle" | "support";

export type CompanionSupportPlan = {
  mode:
    | "standard"
    | "change_of_plan"
    | "overwhelm"
    | "no"
    | "waiting"
    | "school_confusion";
  title: string;
  body: string;
  translationLine: string;
  reassuranceLine: string;
  selfAdvocacyLine: string;
  recoveryLine: string;
  memoryLine: string;
  tone: CompanionTone;
  contextTag:
    | "transition"
    | "body"
    | "social"
    | "school"
    | "help"
    | "change"
    | "waiting"
    | "everyday";
};

type BuildArgs = {
  stepTitle?: string;
  stepTip?: string;
  actionId?: string;
  microLabel?: string;
  microTeach?: string;
  microWhy?: string;
  sensoryMode?: YimmaSensoryMode;
  voiceLanguage?: YimmaVoiceLanguage;
  profile?: YimmaChildProfile | null;
  memory?: CompanionMemorySnapshot | null;
  supportTags?: string[];
  difficulty?: string;
};

function norm(value?: string) {
  return String(value || "").trim().toLowerCase();
}

function includesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function firstListValue(values: string[] | undefined) {
  return Array.isArray(values) ? String(values[0] || "").trim() : "";
}

export function buildCompanionSupportPlan(args: BuildArgs): CompanionSupportPlan {
  const voiceLanguage = args.voiceLanguage === "fi-FI" ? "fi-FI" : "en-US";
  const sensoryMode = args.sensoryMode || "balanced";
  const stepText = [args.stepTitle, args.stepTip, args.actionId, args.microLabel, args.microTeach]
    .map((part) => norm(part))
    .filter(Boolean)
    .join(" ");
  const hard = args.difficulty === "too_hard" || (args.supportTags || []).includes("calming_helped");
  const calmingSupport = firstListValue(args.profile?.regulationProfile?.calmingSupports);
  const preferredTransition = firstListValue(args.profile?.regulationProfile?.preferredTransitions);

  let contextTag: CompanionSupportPlan["contextTag"] = "everyday";
  let title = voiceLanguage === "fi-FI" ? "Yimma on kanssasi" : "Yimma is with you";
  let mode: CompanionSupportPlan["mode"] = "standard";
  let body =
    voiceLanguage === "fi-FI"
      ? "Teemme taman yhdessa yksi pieni osa kerrallaan."
      : "We can do this together one small part at a time.";
  let translationLine =
    voiceLanguage === "fi-FI"
      ? "Tassa tapahtuu nyt yksi pieni arkiosa."
      : "This is one small real-world part right now.";
  let reassuranceLine =
    voiceLanguage === "fi-FI"
      ? "Sinun ei tarvitse kiirehtia."
      : "You do not need to rush.";
  let selfAdvocacyLine =
    voiceLanguage === "fi-FI"
      ? "Voit nayttaa tai sanoa, jos tarvitset apua."
      : "You can show or say if you need help.";
  let recoveryLine =
    voiceLanguage === "fi-FI"
      ? "Jos tama tuntuu isolta, pysahdymme ja pienennamme sita."
      : "If this feels big, we can stop and make it smaller.";
  let memoryLine = "";
  let tone: CompanionTone = hard || sensoryMode === "low_stimulation" ? "gentle" : "steady";

  if (includesAny(stepText, ["raise your hand", "my turn", "line up", "look at teacher", "listen"])) {
    mode = hard ? "school_confusion" : "standard";
    contextTag = "school";
    title = voiceLanguage === "fi-FI" ? "Yimma selittaa koulun" : "Yimma explains school";
    body =
      voiceLanguage === "fi-FI"
        ? "Kouluhetket voivat tuntua nopeilta. Yimma auttaa nayttamaan mita tama tilanne tarkoittaa."
        : "School moments can feel fast. Yimma can help show what this moment means.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Tama on koulutilanne. Joku odottaa pienta selkeaa tekoa juuri nyt."
        : "This is a school moment. Someone is waiting for one small clear action right now.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Voit tehda vain taman yhden koulun osan."
        : "You only need to do this one school part.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Jos et ole varma, voit kysya tai nayttaa vaikean kohdan."
        : "If you are not sure, you can ask or show the hard part.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos koulutilanne tuntuu sekavalta, Yimma voi pilkkoa sen pienemmaksi."
        : "If the school moment feels confusing, Yimma can break it into smaller parts.";
  } else if (includesAny(stepText, ["ask for help", "help", "need help"])) {
    mode = "school_confusion";
    contextTag = "help";
    title = voiceLanguage === "fi-FI" ? "Apua saa pyytää" : "It is okay to ask for help";
    body =
      voiceLanguage === "fi-FI"
        ? "Avun pyytaminen ei tarkoita epaonnistumista. Se on taito."
        : "Asking for help does not mean failing. It is a skill.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Tama on hetki jolloin toinen ihminen voi auttaa sinua eteenpain."
        : "This is a moment when another person can help you move forward.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Vaikea kohta on sallittu. Et ole pulmassa yksin."
        : "A hard part is allowed. You are not in it alone.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Voit sanoa: tarvitsen apua, tai osoittaa kohtaa."
        : "You can say: I need help, or point to the part.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos sanat ovat vaikeita, nayttaminenkin riittaa."
        : "If words feel hard, showing is enough too.";
    tone = "support";
  } else if (includesAny(stepText, ["wait", "line", "pause", "stop"])) {
    mode = "waiting";
    contextTag = "waiting";
    title = voiceLanguage === "fi-FI" ? "Odotus on oikea tehtava" : "Waiting is a real task";
    body =
      voiceLanguage === "fi-FI"
        ? "Odotus ei ole tyhjaa aikaa. Se on taito jota voidaan harjoitella turvallisesti."
        : "Waiting is not empty time. It is a skill that can be practiced safely.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Juuri nyt maailman tehtava on pysya tassa hetken."
        : "Right now the world's job is to stay here for a moment.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Sinun tarvitsee odottaa vain yksi rauhallinen hetki."
        : "You only need one calm waiting moment.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Voit nayttaa jos tarvitset viela aikaa."
        : "You can show if you need more time.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos odottaminen tuntuu suurelta, teemme odotuksesta pienemman."
        : "If waiting feels big, we can make the waiting smaller.";
    tone = "gentle";
  } else if (includesAny(stepText, ["wash", "bathroom", "brush", "dress", "shirt", "pants", "sock"])) {
    mode = hard ? "overwhelm" : "standard";
    contextTag = "body";
    title = voiceLanguage === "fi-FI" ? "Keho oppii" : "Your body is learning";
    body =
      voiceLanguage === "fi-FI"
        ? "Kehohoidon vaiheet voivat tuntua moniosaisilta. Yimma auttaa tekemaan niista selkeita."
        : "Body-care steps can feel like many parts. Yimma helps make them clearer.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Tama auttaa kehoa pysymaan puhtaana, mukavana ja valmiina paivaan."
        : "This helps your body stay clean, comfortable, and ready for the day.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Voit tehda vain yhden kehon osan kerrallaan."
        : "You can do just one body part at a time.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Voit nayttaa jos tarvitset mallin tai hitaamman alun."
        : "You can show if you need a model or a slower start.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos keho jumittaa, pysahdymme ja aloitamme viela pienemmasta."
        : "If your body gets stuck, we can stop and begin with an even smaller part.";
  } else if (includesAny(stepText, ["homework", "school", "read", "write", "question"])) {
    mode = hard ? "school_confusion" : "standard";
    contextTag = "school";
    title = voiceLanguage === "fi-FI" ? "Yimma selittaa koulutehtavaa" : "Yimma explains the school job";
    body =
      voiceLanguage === "fi-FI"
        ? "Koulutehtavat voivat tuntua isoilta. Yimma auttaa loytamaan yhden selkean alun."
        : "Schoolwork can feel big. Yimma helps find one clear starting point.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Kysymys ei pyydä koko sivua kerralla. Se pyytää yhtä pientä vastausta ensin."
        : "The question is not asking for the whole page at once. It is asking for one small answer first.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Sinun ei tarvitse tehda kaikkea nyt."
        : "You do not need to do all of it now.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Voit sanoa jos tarvitset apua alkuun tai kysymyksen ymmärtämiseen."
        : "You can say if you need help starting or understanding the question.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos tehtava tuntuu liian suurelta, palaamme ensimmäiseen pieneen osaan."
        : "If the work feels too big, we can come back to the first small part.";
  } else if (includesAny(stepText, ["change", "different", "new plan", "transition", "come here"])) {
    mode = "change_of_plan";
    contextTag = "transition";
    title = voiceLanguage === "fi-FI" ? "Uusi hetki" : "A new moment";
    body =
      voiceLanguage === "fi-FI"
        ? "Siirtymät voivat tuntua suurilta. Yimma auttaa kehoa vaihtamaan paikkaa turvallisesti."
        : "Transitions can feel big. Yimma helps your body change places safely.";
    translationLine =
      voiceLanguage === "fi-FI"
        ? "Juuri nyt jokin vaihtuu. Sinun tarvitsee vain siirtyä seuraavaan pieneen paikkaan."
        : "Right now something is changing. You only need to move to the next small place.";
    reassuranceLine =
      voiceLanguage === "fi-FI"
        ? "Erilainen hetki saa tuntua vaikealta."
        : "A different moment is allowed to feel hard.";
    selfAdvocacyLine =
      voiceLanguage === "fi-FI"
        ? "Voit näyttää jos tarvitset vielä hetken ennen siirtymää."
        : "You can show if you need one more moment before the change.";
    recoveryLine =
      voiceLanguage === "fi-FI"
        ? "Jos muutos tuntuu liian suurelta, siirrymme yksi pieni askel kerrallaan."
        : "If the change feels too big, we can move one small step at a time.";
  }

  if (calmingSupport && tone === "gentle") {
    body = `${body} ${
      voiceLanguage === "fi-FI"
        ? `Voimme muistaa myos tuen: ${calmingSupport}.`
        : `We can remember a calming support too: ${calmingSupport}.`
    }`;
  }

  if (preferredTransition && contextTag === "transition") {
    recoveryLine = `${recoveryLine} ${
      voiceLanguage === "fi-FI"
        ? `Sinulle sopiva siirtymätuki on ${preferredTransition}.`
        : `A transition support that helps you is ${preferredTransition}.`
    }`;
  }

  if (includesAny(stepText, ["no ", "don't", "do not", "cant", "can't"])) {
    mode = "no";
  }

  const topSituation = args.memory?.confusingSituations?.[0];
  const topSupport = args.memory?.helpfulSupports?.[0];
  const topAdvocacy = args.memory?.selfAdvocacyMethods?.[0];
  if (topSituation || topSupport || topAdvocacy) {
    memoryLine =
      voiceLanguage === "fi-FI"
        ? [
            topSituation ? `Yimma muistaa etta ${topSituation.tag} on joskus vaikea.` : "",
            topSupport ? `Tuki ${topSupport.tag} on auttanut ennenkin.` : "",
            topAdvocacy ? `Tapa ${topAdvocacy.tag} on toiminut sinulle.` : "",
          ]
            .filter(Boolean)
            .join(" ")
        : [
            topSituation ? `Yimma remembers that ${topSituation.tag} can feel hard sometimes.` : "",
            topSupport ? `${topSupport.tag} has helped before.` : "",
            topAdvocacy ? `${topAdvocacy.tag} has worked as a help way for you.` : "",
          ]
            .filter(Boolean)
            .join(" ");
  }

  return {
    mode,
    title,
    body,
    translationLine,
    reassuranceLine,
    selfAdvocacyLine,
    recoveryLine,
    memoryLine,
    tone,
    contextTag,
  };
}
