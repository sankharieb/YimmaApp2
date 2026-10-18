import type {
  MissionCategoryId,
  MissionStepType,
  MissionTemplate,
  MissionTemplateRegistryEntry,
} from "../types/mission-brain";
import { getMissionRegulationStrategy } from "./missionRegulationStrategies";

function step(
  instruction: string,
  mascotAction: string,
  childAction: string,
  visualCue: string,
  encouragement: string,
  completionCheck: string,
  repeatCount: number,
  extras?: {
    stepType?: MissionStepType;
    bodyCue?: string;
    caregiverPrompt?: string;
    strategyUsed?: string;
    successMarker?: string;
  }
) {
  return {
    instruction,
    mascotAction,
    childAction,
    visualCue,
    encouragement,
    completionCheck,
    repeatCount,
    stepType: extras?.stepType,
    bodyCue: extras?.bodyCue,
    caregiverPrompt: extras?.caregiverPrompt,
    strategyUsed: extras?.strategyUsed,
    successMarker: extras?.successMarker,
  };
}

function createTemplate(template: MissionTemplate): MissionTemplate {
  return template;
}

function createEntry(args: {
  category: MissionCategoryId;
  skill: MissionTemplateRegistryEntry["skill"];
  label: string;
  keywords: string[];
  template: MissionTemplate;
}): MissionTemplateRegistryEntry {
  return args;
}

const brushHairTemplate = createTemplate({
  skill: "brush_hair",
  title: "Brush Hair Mission",
  objective: "Practice brushing hair in a calm, predictable order.",
  environment: "Bathroom or bedroom with a mirror",
  requiredItems: ["Hairbrush", "Mirror"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat each step 2 times if needed. Keep the same order each session.",
  sensoryNotes: [
    "Use slow brushing words and a calm voice.",
    "Pause if scalp sensitivity appears.",
    "Let the child hold the brush before brushing starts.",
  ],
  caregiverNote:
    "Model one small step at a time. Keep language short, praise calm effort, and use the same sequence daily.",
  steps: [
    step("Go to the bathroom or mirror.", "Yimma walks to the mirror and points to it.", "Walk to the mirror area.", "Mirror picture or bathroom picture.", "Nice walking. Your body is ready.", "Child is standing by the mirror.", 1),
    step("Find the hairbrush.", "Yimma looks left and right, then points to the brush.", "Look for the hairbrush.", "Show the brush or point to its place.", "You found the right tool.", "Child sees or points to the brush.", 1),
    step("Pick up the brush.", "Yimma gently lifts the brush with two hands.", "Pick up the hairbrush.", "Adult points to the handle.", "Good holding. Slow hands are strong hands.", "Brush is in the child's hand.", 2),
    step("Put the brush on your hair.", "Yimma places the brush softly on top of the head.", "Place the brush on the hair.", "Tap the top of the head or show the starting spot.", "That is the right place to start.", "Brush touches the hair.", 2),
    step("Brush down slowly.", "Yimma moves the brush down in one calm stroke.", "Brush down slowly one time.", "Adult traces a downward path in the air.", "Slow and gentle works well.", "Child makes one downward stroke.", 2),
    step("Brush one side.", "Yimma brushes one side of the hair calmly.", "Brush one side of the hair.", "Point to one side of the head.", "One side is done. Nice work.", "One side has been brushed.", 2),
    step("Brush the other side.", "Yimma brushes the other side in the same way.", "Brush the other side of the hair.", "Point to the other side of the head.", "You are keeping the same calm pattern.", "Both sides have been brushed.", 2),
    step("Check the mirror.", "Yimma looks in the mirror and smiles softly.", "Look in the mirror.", "Point to the mirror.", "You checked your work carefully.", "Child looks at the mirror.", 1),
    step("Celebrate calmly.", "Yimma gives a thumbs-up and a calm cheer.", "Take a calm breath, smile, or high five.", "Thumbs-up or calm celebration card.", "Mission complete. You brushed your hair.", "Child finishes with a calm celebration.", 1),
  ],
});

const brushTeethTemplate = createTemplate({
  skill: "brush_teeth",
  title: "Brush Teeth Mission",
  objective: "Practice brushing teeth in a calm, clear order.",
  environment: "Bathroom sink with a mirror",
  requiredItems: ["Toothbrush", "Toothpaste", "Sink", "Cup"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat each brushing stroke pattern 2 times if needed. Use the same words each day.",
  sensoryNotes: [
    "Use a calm voice and slow pace.",
    "Offer a short pause if toothpaste taste feels strong.",
    "Model the mouth movement before asking the child to copy it.",
  ],
  caregiverNote:
    "Show one mouth area at a time. Keep language concrete, praise calm trying, and help the child finish in the same order each session.",
  steps: [
    step("Go to the sink.", "Yimma walks to the sink and points to the toothbrush spot.", "Walk to the sink area.", "Bathroom picture or sink picture.", "Nice walking. You are ready to start.", "Child is standing by the sink.", 1),
    step("Pick up the toothbrush.", "Yimma gently picks up the toothbrush by the handle.", "Pick up the toothbrush.", "Point to the toothbrush handle.", "Good holding. Your hands are ready.", "Toothbrush is in the child's hand.", 2),
    step("Put toothpaste on the brush.", "Yimma puts a small dot of toothpaste on the brush.", "Add a small dot of toothpaste.", "Show a small dot with your finger.", "That is enough toothpaste.", "A small amount of toothpaste is on the brush.", 1),
    step("Put the brush in your mouth.", "Yimma places the brush on the front teeth softly.", "Place the toothbrush in the mouth.", "Point to the front teeth area.", "Nice start. Slow is okay.", "Brush touches the teeth.", 2),
    step("Brush the front teeth.", "Yimma makes short gentle brushing strokes on the front teeth.", "Brush the front teeth slowly.", "Show short brushing motions with your hand.", "You are brushing carefully.", "Child brushes the front teeth.", 2),
    step("Brush the top teeth.", "Yimma brushes the top teeth in a calm pattern.", "Brush the top teeth slowly.", "Point to the top teeth area.", "Top teeth are getting clean.", "Child brushes the top teeth.", 2),
    step("Brush the bottom teeth.", "Yimma brushes the bottom teeth the same way.", "Brush the bottom teeth slowly.", "Point to the bottom teeth area.", "You kept the same calm pattern.", "Child brushes the bottom teeth.", 2),
    step("Spit into the sink.", "Yimma leans toward the sink and spits gently.", "Spit the toothpaste into the sink.", "Point to the sink.", "Good job finishing the brushing part.", "Toothpaste is spit into the sink.", 1),
    step("Rinse your mouth.", "Yimma takes a little water and rinses the mouth.", "Rinse the mouth with water.", "Show the cup or point to the water.", "Your mouth is getting clean.", "Child rinses the mouth.", 1),
    step("Put the toothbrush back.", "Yimma puts the toothbrush back in its place and gives a calm thumbs-up.", "Place the toothbrush back where it belongs.", "Point to the toothbrush holder.", "Mission complete. You brushed your teeth.", "Toothbrush is back in its place.", 1),
  ],
});

const washHandsTemplate = createTemplate({
  skill: "wash_hands",
  title: "Wash Hands Mission",
  objective: "Practice washing hands in a simple, calm sequence.",
  environment: "Bathroom or kitchen sink",
  requiredItems: ["Sink", "Soap", "Water", "Towel"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the scrub pattern 2 times if needed. Use the same handwashing order each time.",
  sensoryNotes: [
    "Use gentle water flow if sound or feeling is strong.",
    "Keep soap amount small to reduce overload.",
    "Model each hand motion before asking the child to do it.",
  ],
  caregiverNote:
    "Keep the sequence steady: water, soap, scrub, rinse, dry. Praise calm effort and model the hand motion if the child pauses.",
  steps: [
    step("Go to the sink.", "Yimma walks to the sink and points to the faucet.", "Walk to the sink area.", "Sink picture or point to the sink.", "Nice walking. Hands are ready.", "Child is standing by the sink.", 1),
    step("Turn on the water.", "Yimma turns the faucet on slowly.", "Turn the water on.", "Point to the faucet handle.", "Good starting. Keep it gentle.", "Water is running.", 1),
    step("Wet your hands.", "Yimma puts both hands under the water.", "Put both hands under the water.", "Show both hands under the stream.", "Both hands are getting wet.", "Both hands are wet.", 2),
    step("Get some soap.", "Yimma presses the soap once and looks at the hands.", "Put a small amount of soap on the hands.", "Point to the soap pump.", "That is enough soap.", "Soap is on the hands.", 1),
    step("Rub your hands.", "Yimma rubs hands together slowly.", "Rub both hands together.", "Show palm-to-palm rubbing.", "Nice rubbing. Slow hands work well.", "Child rubs both hands together.", 2),
    step("Rub the fronts and backs.", "Yimma rubs one hand over the front and back of the other hand.", "Rub the fronts and backs of both hands.", "Show front and back hand motion.", "You are cleaning both sides.", "Fronts and backs of hands are rubbed.", 2),
    step("Rub between the fingers.", "Yimma spreads fingers and rubs between them.", "Rub between the fingers.", "Spread fingers to model the motion.", "Nice careful cleaning.", "Child rubs between the fingers.", 2),
    step("Rinse your hands.", "Yimma puts both hands back under the water until the soap is gone.", "Rinse both hands under the water.", "Point to the water stream.", "The soap is washing away.", "Soap is rinsed off the hands.", 1),
    step("Turn off the water.", "Yimma turns the faucet off slowly.", "Turn the water off.", "Point to the faucet handle.", "Good finishing step.", "Water is off.", 1),
    step("Dry your hands.", "Yimma dries both hands with a towel and gives a calm thumbs-up.", "Dry both hands with a towel.", "Hand the child the towel or point to it.", "Mission complete. Your hands are clean.", "Both hands are dry.", 1),
  ],
});

const deepBreathStrategy = getMissionRegulationStrategy("deep_breath");
const breakRequestStrategy = getMissionRegulationStrategy("break_request");
const helpRequestStrategy = getMissionRegulationStrategy("help_request");

const takingDeepBreathsTemplate = createTemplate({
  skill: "taking_deep_breaths",
  title: "Taking Deep Breaths Mission",
  objective: "Practice slowing the body with calm deep breaths.",
  environment: "Calm corner, bedroom, classroom quiet spot, or beside a caregiver",
  requiredItems: ["Calm body spot"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the breathing pattern 2 to 3 times with the same calm script.",
  sensoryNotes: [
    "Use a quiet voice and slow pace.",
    "Model the breath with your own body.",
    "Reduce extra talking while the child is calming.",
  ],
  caregiverNote:
    "Stay close and co-regulate first. Use one short breath script, model the inhale and exhale, and praise even small calming attempts.",
  category: "emotion_regulation",
  patternType: "emotion_regulation",
  emotionalGoal: "Slow the body and breathing when feelings get big.",
  triggerExamples: ["Body feels tight", "Voice gets loud", "Child looks upset or overwhelmed"],
  coreStrategies: ["deep_breath"],
  successSignals: ["Breathing slows", "Shoulders soften", "Body becomes more still"],
  generalizationNote: "Practice during calm times first, then use the same breathing routine during harder moments.",
  steps: [
    step("Notice your body.", "Yimma pauses and puts a hand on the chest.", "Stop and notice your body.", deepBreathStrategy?.visualCue || "Hands on tummy visual.", "Your body is telling you something.", "Child pauses and notices the body.", 1, {
      stepType: "notice",
      bodyCue: "Body feels tight, fast, or upset.",
      caregiverPrompt: "Say: Your body feels big. Let us notice it.",
      successMarker: "Child stops long enough to notice the body.",
    }),
    step("Make your body still.", "Yimma puts feet still and lowers the shoulders.", "Make your body still.", deepBreathStrategy?.visualCue || "Still body visual.", "Still body helps breathing start.", "Child makes the body a little still.", 1, {
      stepType: "regulate",
      bodyCue: "Feet want to move fast.",
      caregiverPrompt: "Say: Still feet. Calm body.",
      successMarker: "Body movement slows a little.",
    }),
    step("Put hands on your tummy.", "Yimma places both hands on the tummy.", "Put hands on your tummy.", deepBreathStrategy?.visualCue || "Hands on tummy visual.", "Hands help you feel the breath.", "Hands are on the tummy.", 1, {
      stepType: "practice",
      caregiverPrompt: deepBreathStrategy?.caregiverPrompt,
      strategyUsed: "deep_breath",
      successMarker: "Child places hands on the tummy or chest.",
    }),
    step("Breathe in slowly.", deepBreathStrategy?.mascotBehavior || "Yimma takes a slow breath in.", "Take one slow breath in.", deepBreathStrategy?.visualCue || "Flower visual.", "Slow in-breath.", "Child takes a slow breath in.", 2, {
      stepType: "regulate",
      bodyCue: "Air goes in slowly.",
      caregiverPrompt: "Say: Smell the flower.",
      strategyUsed: "deep_breath",
      successMarker: "Inhale is slower than before.",
    }),
    step("Breathe out slowly.", deepBreathStrategy?.mascotBehavior || "Yimma blows air out slowly.", "Blow the air out slowly.", deepBreathStrategy?.visualCue || "Candle visual.", "Slow out-breath.", "Child blows the air out slowly.", 2, {
      stepType: "regulate",
      bodyCue: "Air goes out slowly.",
      caregiverPrompt: deepBreathStrategy?.shortScript,
      strategyUsed: "deep_breath",
      successMarker: deepBreathStrategy?.successMarker,
    }),
    step("Take one more calm breath.", "Yimma repeats the slow breath with a soft face.", "Take one more calm breath.", deepBreathStrategy?.visualCue || "Breathing visual.", "You are doing calm breathing.", "Child completes another calm breath.", 2, {
      stepType: "practice",
      caregiverPrompt: "Say the same breath script again.",
      strategyUsed: "deep_breath",
      successMarker: "Second breath looks calmer.",
    }),
    step("Check your body.", "Yimma looks down and notices the body again.", "Check how your body feels now.", "Calm body visual.", "Your body can feel safer now.", "Child checks the body again.", 1, {
      stepType: "recover",
      bodyCue: "Body feels softer, slower, or quieter.",
      caregiverPrompt: "Ask: Does your body feel more calm?",
      successMarker: "Child notices a calmer body signal.",
    }),
    step("Celebrate calm breathing.", "Yimma gives a soft thumbs-up.", "Take a calm breath and finish.", "Thumbs-up visual.", "Mission complete. You used calm breaths.", "Child finishes with a calmer body.", 1, {
      stepType: "practice",
      caregiverPrompt: "Praise the calm trying, not just perfect breathing.",
      successMarker: "Child completes the routine safely.",
    }),
  ],
});

const needABreakTemplate = createTemplate({
  skill: "need_a_break",
  title: "I Need a Break Mission",
  objective: "Practice asking for a break before the body gets too overwhelmed.",
  environment: "Home, classroom, therapy room, or any calm break area",
  requiredItems: ["Break card or break spot"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the break request and calm-body sequence the same way each time.",
  sensoryNotes: [
    "Keep the break space quiet and predictable.",
    "Use the same break words or card each time.",
    "Lower language load when the child is escalating.",
  ],
  caregiverNote:
    "Prompt the break request early. Use fewer words, guide the child to the break spot, and praise safe asking instead of waiting for full escalation.",
  category: "emotion_regulation",
  patternType: "emotion_regulation",
  emotionalGoal: "Ask for space before becoming too overwhelmed.",
  triggerExamples: ["Too much noise", "Task feels too hard", "Body wants to leave or yell"],
  coreStrategies: ["break_request", "deep_breath"],
  successSignals: ["Child requests break safely", "Body moves to break spot", "Child returns calmer"],
  generalizationNote: "Use the same break routine across home, school, and therapy so the request stays consistent.",
  steps: [
    step("Notice too much feeling.", "Yimma pauses and touches the chest.", "Notice when it feels too big.", breakRequestStrategy?.visualCue || "Break card visual.", "Your body is telling you it needs help.", "Child notices the big feeling.", 1, {
      stepType: "notice",
      bodyCue: "Body feels too loud, too tight, or too busy.",
      caregiverPrompt: "Say: Your body says too much.",
      successMarker: "Child pauses before escalating more.",
    }),
    step("Stop your body.", "Yimma makes the body still and looks at the break card.", "Stop your body.", "Still body visual.", "Stopping helps the next safe step.", "Child slows the body a little.", 1, {
      stepType: "regulate",
      caregiverPrompt: "Say: Stop body. Break words next.",
      successMarker: "Body pauses briefly.",
    }),
    step("Say or show break.", breakRequestStrategy?.mascotBehavior || "Yimma points to the break card.", "Say or show: I need a break.", breakRequestStrategy?.visualCue || "Break card visual.", "You used safe break words.", "Child says, signs, or shows break.", 2, {
      stepType: "communicate",
      caregiverPrompt: breakRequestStrategy?.caregiverPrompt,
      strategyUsed: "break_request",
      successMarker: breakRequestStrategy?.successMarker,
    }),
    step("Walk to the break spot.", "Yimma walks slowly to the calm break spot.", "Walk to the break spot.", "Picture of the break spot.", "Good safe moving.", "Child moves to the break spot.", 1, {
      stepType: "regulate",
      caregiverPrompt: "Point to the break spot and walk with the child if needed.",
      strategyUsed: "break_request",
      successMarker: "Child reaches the break spot safely.",
    }),
    step("Sit or stand calmly.", "Yimma stays in the break spot with a soft body.", "Sit or stand calmly in the break spot.", "Calm corner visual.", "Your body is getting safer.", "Child stays in the break spot.", 1, {
      stepType: "regulate",
      caregiverPrompt: "Use very few words here.",
      successMarker: "Child remains in the break space.",
    }),
    step("Take a slow breath.", deepBreathStrategy?.mascotBehavior || "Yimma takes a slow breath.", "Take one slow breath.", deepBreathStrategy?.visualCue || "Breathing visual.", "One calm breath helps.", "Child takes one slow breath.", 2, {
      stepType: "regulate",
      caregiverPrompt: deepBreathStrategy?.shortScript,
      strategyUsed: "deep_breath",
      successMarker: "Breathing slows slightly.",
    }),
    step("Check your body.", "Yimma notices the body again and nods softly.", "Check if your body feels more calm.", "Calm body visual.", "You are checking your body well.", "Child checks the body again.", 1, {
      stepType: "recover",
      bodyCue: "Body feels softer, slower, or quieter.",
      caregiverPrompt: "Ask: More calm or need more break?",
      successMarker: "Child notices a calmer state or safely asks for more time.",
    }),
    step("Go back when ready.", "Yimma walks back slowly when the body is ready.", "Go back when your body is ready.", "Return visual.", "Mission complete. You asked for a break safely.", "Child returns or finishes the break safely.", 1, {
      stepType: "recover",
      caregiverPrompt: "Only return after the body is calmer.",
      successMarker: "Child re-enters the activity more calmly.",
    }),
  ],
});

const askForHelpTemplate = createTemplate({
  skill: "ask_for_help",
  title: "Ask for Help Mission",
  objective: "Practice asking for help with safe words when something feels hard or confusing.",
  environment: "Home, classroom, therapy room, or activity area",
  requiredItems: ["Help card or helper nearby"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same help words and waiting routine each time the child is stuck.",
  sensoryNotes: [
    "Keep helper language short and calm.",
    "Use the same help card or gesture each time.",
    "Reduce pressure while the child is waiting for support.",
  ],
  caregiverNote:
    "Prompt help early when the child looks stuck. Model the words once, pause for the child to try, and reinforce asking before frustration grows.",
  category: "social_skills",
  patternType: "social_response",
  emotionalGoal: "Replace stuck or upset reactions with safe help-seeking.",
  triggerExamples: ["Task feels too hard", "Child does not know what to do", "Body looks frustrated or frozen"],
  coreStrategies: ["help_request"],
  successSignals: ["Child uses help words or help card", "Child waits for support", "Child tries again with help"],
  generalizationNote: "Practice asking for help across play, schoolwork, dressing, and transitions so the script becomes familiar.",
  steps: [
    step("Notice stuck feeling.", "Yimma pauses and looks at the task with a thoughtful face.", "Notice when you feel stuck.", helpRequestStrategy?.visualCue || "Help card visual.", "It is okay to notice stuck.", "Child notices the stuck moment.", 1, {
      stepType: "notice",
      bodyCue: "Body feels confused, frustrated, or frozen.",
      caregiverPrompt: "Say: You look stuck.",
      successMarker: "Child pauses instead of pushing harder.",
    }),
    step("Stop and look.", "Yimma makes the body still and looks toward a helper.", "Stop your body and look.", "Look at helper visual.", "Stopping helps you ask safely.", "Child stops and looks.", 1, {
      stepType: "regulate",
      caregiverPrompt: "Say: Stop body. Look.",
      successMarker: "Child orients toward the helper.",
    }),
    step("Say or show help.", helpRequestStrategy?.mascotBehavior || "Yimma raises a hand and asks for help.", "Say or show: Help me, please.", helpRequestStrategy?.visualCue || "Help card visual.", "You used safe help words.", "Child says, signs, or shows help.", 2, {
      stepType: "communicate",
      caregiverPrompt: helpRequestStrategy?.caregiverPrompt,
      strategyUsed: "help_request",
      successMarker: helpRequestStrategy?.successMarker,
    }),
    step("Wait with calm body.", "Yimma keeps hands calm and waits for the helper.", "Wait for the helper with a calm body.", "Waiting visual.", "Waiting is part of asking.", "Child waits briefly for help.", 1, {
      stepType: "practice",
      caregiverPrompt: "Say: Help is coming. Calm body.",
      successMarker: "Child waits without escalating.",
    }),
    step("Listen to the help.", "Yimma looks at the helper and listens.", "Listen to the help.", "Look and listen visual.", "You are ready to learn.", "Child attends to the helper.", 1, {
      stepType: "practice",
      caregiverPrompt: "Use one short help sentence.",
      successMarker: "Child attends to the prompt.",
    }),
    step("Try again with help.", "Yimma tries the task again with the helper nearby.", "Try again with help.", "Point to the task and helper.", "Good trying with support.", "Child attempts the task again.", 2, {
      stepType: "practice",
      caregiverPrompt: "Say: Try again. I am here.",
      strategyUsed: "help_request",
      successMarker: "Child re-engages with the task.",
    }),
    step("Finish with calm words.", "Yimma smiles softly and says thank you.", "Say thank you or show calm finish.", "Thank you visual or thumbs-up visual.", "Mission complete. You asked for help safely.", "Child finishes the help routine safely.", 1, {
      stepType: "recover",
      caregiverPrompt: "Praise the safe asking more than the task result.",
      successMarker: "Child completes the interaction with calm communication.",
    }),
  ],
});

const washFaceTemplate = createTemplate({
  skill: "wash_face",
  title: "Wash Face Mission",
  objective: "Practice washing the face in a calm, gentle order.",
  environment: "Bathroom sink with a mirror",
  requiredItems: ["Sink", "Water", "Washcloth", "Towel"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat each wiping motion 2 times if needed. Keep the same order each time.",
  sensoryNotes: [
    "Use warm, gentle water if possible.",
    "Warn before water touches the face.",
    "Pause if the child needs a short break from face touch.",
  ],
  caregiverNote:
    "Model the face area first and keep touch gentle. Use short words, slow pacing, and praise calm trying.",
  steps: [
    step("Go to the sink.", "Yimma walks to the sink and points to the washcloth.", "Walk to the sink area.", "Sink picture or point to the sink.", "Nice walking. You are ready.", "Child is standing by the sink.", 1),
    step("Pick up the washcloth.", "Yimma picks up the washcloth with calm hands.", "Pick up the washcloth.", "Point to the washcloth.", "Good holding.", "Washcloth is in the child's hand.", 1),
    step("Turn on the water.", "Yimma turns the faucet on slowly.", "Turn the water on.", "Point to the faucet handle.", "Good starting.", "Water is running.", 1),
    step("Wet the washcloth.", "Yimma puts the cloth under the water.", "Wet the washcloth.", "Show the cloth under the water.", "The cloth is getting ready.", "Washcloth is wet.", 1),
    step("Turn off the water.", "Yimma turns the faucet off slowly.", "Turn the water off.", "Point to the faucet handle.", "Nice careful hands.", "Water is off.", 1),
    step("Wipe one cheek.", "Yimma wipes one cheek softly.", "Wipe one cheek.", "Point to one cheek.", "That was gentle.", "One cheek is wiped.", 2),
    step("Wipe the other cheek.", "Yimma wipes the other cheek the same way.", "Wipe the other cheek.", "Point to the other cheek.", "Nice calm pattern.", "Other cheek is wiped.", 2),
    step("Wipe the forehead.", "Yimma wipes the forehead slowly.", "Wipe the forehead.", "Point to the forehead.", "Good trying.", "Forehead is wiped.", 2),
    step("Wipe the chin.", "Yimma wipes the chin softly.", "Wipe the chin.", "Point to the chin.", "You are almost done.", "Chin is wiped.", 2),
    step("Dry your face.", "Yimma pats the face dry with a towel and smiles softly.", "Pat the face dry with a towel.", "Hand the towel to the child.", "Mission complete. Your face is clean.", "Face is dry.", 1),
  ],
});

const useToiletTemplate = createTemplate({
  skill: "use_toilet",
  title: "Use Toilet Mission",
  objective: "Practice using the toilet in a calm, predictable order.",
  environment: "Bathroom with toilet and sink",
  requiredItems: ["Toilet", "Toilet paper", "Sink", "Soap", "Towel"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same bathroom sequence each time. Pause after each step if the child needs extra processing time.",
  sensoryNotes: [
    "Keep the bathroom quiet and calm.",
    "Give warning before flushing if sound is strong.",
    "Use the same visual supports each bathroom visit.",
  ],
  caregiverNote:
    "Guide one bathroom step at a time and keep the same routine. Use calm praise and offer support before transitions like flushing or washing hands.",
  steps: [
    step("Go to the toilet.", "Yimma walks to the toilet and points to it.", "Walk to the toilet.", "Bathroom picture or point to the toilet.", "Nice walking. Bathroom time is ready.", "Child is by the toilet.", 1),
    step("Pull clothes down.", "Yimma lowers clothes slowly.", "Pull pants or shorts down.", "Point to the waistband.", "Good careful hands.", "Clothes are down enough to sit.", 1),
    step("Turn and sit.", "Yimma turns and sits on the toilet calmly.", "Turn and sit on the toilet.", "Tap the toilet seat or point to it.", "Nice sitting.", "Child is sitting on the toilet.", 1),
    step("Use the toilet.", "Yimma sits calmly and waits.", "Sit and use the toilet.", "Use a wait card or calm timer.", "Take your time. Calm body.", "Child has finished using the toilet.", 1),
    step("Take toilet paper.", "Yimma pulls a small amount of paper.", "Take some toilet paper.", "Point to the toilet paper roll.", "Good getting ready.", "Toilet paper is in the child's hand.", 1),
    step("Wipe gently.", "Yimma wipes gently and calmly.", "Wipe gently.", "Model the wipe direction with your hand.", "Nice trying.", "Child completes the wipe step.", 2),
    step("Stand up and pull clothes up.", "Yimma stands and pulls clothes back up.", "Stand up and pull clothes up.", "Point to the waistband.", "Good finishing.", "Clothes are back up.", 1),
    step("Flush the toilet.", "Yimma presses the handle and steps back calmly.", "Flush the toilet.", "Point to the flush handle.", "The toilet is all done.", "Toilet is flushed.", 1),
    step("Go to the sink.", "Yimma walks to the sink and points to the soap.", "Walk to the sink.", "Point to the sink.", "Now hands get clean.", "Child is at the sink.", 1),
    step("Wash and dry hands.", "Yimma washes hands, rinses, then dries with a towel.", "Wash and dry both hands.", "Point to soap, water, then towel.", "Mission complete. Bathroom routine is done.", "Hands are clean and dry.", 1),
  ],
});

const takeShowerTemplate = createTemplate({
  skill: "take_shower",
  title: "Take Shower Mission",
  objective: "Practice shower steps in a calm, simple order.",
  environment: "Bathroom shower or tub area",
  requiredItems: ["Towel", "Soap", "Shampoo", "Clean clothes"],
  ageRange: "4-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same shower order each time. Use one body area at a time.",
  sensoryNotes: [
    "Keep water temperature comfortable and predictable.",
    "Warn before water touches the head.",
    "Use gentle scents and low noise when possible.",
  ],
  caregiverNote:
    "Set up all items first. Keep instructions short, warn before water on the head, and help the child move through the same body order each shower.",
  steps: [
    step("Bring the towel and clothes.", "Yimma carries the towel and clean clothes to the bathroom.", "Bring the towel and clean clothes.", "Point to the towel and clothes.", "Good getting ready.", "Towel and clothes are in the bathroom.", 1),
    step("Take off clothes.", "Yimma takes off clothes calmly.", "Take off clothes.", "Point to shirt, pants, and socks in order.", "Nice calm body.", "Child is ready for the shower.", 1),
    step("Step into the shower.", "Yimma steps into the shower slowly.", "Step into the shower or tub area.", "Point to where feet go.", "Safe steps. Nice job.", "Child is in the shower area.", 1),
    step("Turn on the water.", "Yimma turns the water on slowly.", "Turn the water on.", "Point to the shower handle.", "Good starting.", "Water is running.", 1),
    step("Wet the body.", "Yimma lets the water wet arms, body, and legs.", "Let the water wet the body.", "Model hand motion from shoulders to legs.", "The body is getting ready.", "Body is wet.", 1),
    step("Put soap on the body.", "Yimma puts soap on the hands or washcloth.", "Put soap on hands or washcloth.", "Point to the soap bottle.", "That is enough soap.", "Soap is ready to use.", 1),
    step("Wash the body.", "Yimma washes arms, tummy, and legs in order.", "Wash the body in order.", "Show the order with pointing: arms, tummy, legs.", "Nice washing.", "Body areas are washed.", 2),
    step("Wash the hair.", "Yimma puts shampoo on the hair and rubs gently.", "Put shampoo on the hair and rub gently.", "Point to the shampoo and the top of the head.", "Slow hands work well.", "Hair has been washed.", 1),
    step("Rinse the body and hair.", "Yimma rinses away the soap and shampoo.", "Rinse the soap and shampoo away.", "Point to the water coming down.", "You are almost done.", "Soap and shampoo are rinsed off.", 1),
    step("Turn off the water.", "Yimma turns the water off slowly.", "Turn the water off.", "Point to the handle.", "Good finishing.", "Water is off.", 1),
    step("Dry off with a towel.", "Yimma dries the body with a towel.", "Dry the body with a towel.", "Hand the towel to the child.", "Mission complete. Your body is clean.", "Body is dry.", 1),
    step("Put on clean clothes.", "Yimma puts on clean clothes and smiles softly.", "Put on clean clothes.", "Point to the clean clothes.", "All done. Nice work.", "Child is dressed in clean clothes.", 1),
  ],
});

const putOnShoesTemplate = createTemplate({
  skill: "put_on_shoes",
  title: "Put On Shoes Mission",
  objective: "Practice putting on shoes in a calm order.",
  environment: "Entry area or bedroom",
  requiredItems: ["Shoes", "Socks"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same left-right order each time. Pause before fastening if needed.",
  sensoryNotes: [
    "Let the child sit in a steady chair or on the floor.",
    "Keep the shoe area clear and calm.",
    "Use slow hand-over-hand support only if needed.",
  ],
  caregiverNote:
    "Set the shoes in a clear left-right order. Use concrete words, model the foot motion, and praise each small success.",
  steps: [
    step("Sit down.", "Yimma sits in the shoe spot and looks at the shoes.", "Sit in the shoe spot.", "Point to the chair or floor spot.", "Nice sitting. Body is ready.", "Child is seated.", 1),
    step("Find your socks.", "Yimma points to the socks and picks one up.", "Find the socks.", "Point to the socks.", "You found them.", "Socks are in the child's hand.", 1),
    step("Put on one sock.", "Yimma opens one sock and slides it onto one foot.", "Put on one sock.", "Show the sock opening.", "Good trying.", "One sock is on.", 2),
    step("Put on the other sock.", "Yimma puts the second sock on the other foot.", "Put on the other sock.", "Point to the other foot.", "Both feet are getting ready.", "Both socks are on.", 2),
    step("Pick up one shoe.", "Yimma picks up one shoe and opens it wide.", "Pick up one shoe.", "Point to the open shoe.", "Nice holding.", "One shoe is in the child's hand.", 1),
    step("Put one foot in.", "Yimma slides one foot into the shoe slowly.", "Put one foot into the shoe.", "Point to the shoe opening.", "Good foot work.", "One foot is in the shoe.", 2),
    step("Fasten the shoe.", "Yimma presses the strap or closes the shoe.", "Fasten the shoe.", "Point to the strap or closure.", "That shoe is ready.", "First shoe is fastened.", 1),
    step("Put on the other shoe.", "Yimma repeats the same steps with the other shoe.", "Put on the other shoe.", "Point to the second shoe.", "You know this pattern.", "Second foot is in the shoe.", 2),
    step("Fasten the other shoe.", "Yimma closes the second shoe and gives a calm thumbs-up.", "Fasten the other shoe.", "Point to the strap or closure.", "Mission complete. Shoes are on.", "Both shoes are fastened.", 1),
  ],
});

const putOnShirtTemplate = createTemplate({
  skill: "put_on_shirt",
  title: "Put On Shirt Mission",
  objective: "Practice putting on a shirt in a calm, clear order.",
  environment: "Bedroom or dressing area",
  requiredItems: ["Shirt"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same neck-arm-arm-down pattern each time.",
  sensoryNotes: [
    "Use a soft shirt when possible.",
    "Give extra time for arm planning.",
    "Lay the shirt flat so the child can see the openings clearly.",
  ],
  caregiverNote:
    "Show the neck hole and sleeves first. Keep your words short and model one arm at a time.",
  steps: [
    step("Pick up the shirt.", "Yimma picks up the shirt and holds it wide.", "Pick up the shirt.", "Point to the shirt.", "Nice holding.", "Shirt is in the child's hands.", 1),
    step("Find the neck hole.", "Yimma points to the neck hole.", "Find the neck hole.", "Circle the neck hole with your finger.", "You found the top.", "Child sees the neck hole.", 1),
    step("Lift the shirt up.", "Yimma lifts the shirt above the head calmly.", "Lift the shirt up.", "Model lifting motion.", "Good lifting.", "Shirt is above the head.", 1),
    step("Put your head through.", "Yimma puts the head through the neck hole slowly.", "Put the head through the neck hole.", "Point to the neck hole.", "Nice pushing through.", "Head is through the shirt.", 2),
    step("Find one sleeve.", "Yimma points to one sleeve opening.", "Find one sleeve.", "Point to one sleeve.", "One arm is next.", "Child sees one sleeve.", 1),
    step("Put one arm in.", "Yimma pushes one arm through the sleeve.", "Put one arm in the sleeve.", "Tap the sleeve opening.", "Good arm work.", "One arm is through the sleeve.", 2),
    step("Find the other sleeve.", "Yimma points to the other sleeve.", "Find the other sleeve.", "Point to the other sleeve.", "Same step again.", "Child sees the other sleeve.", 1),
    step("Put the other arm in.", "Yimma pushes the other arm through the sleeve.", "Put the other arm in the sleeve.", "Tap the sleeve opening.", "Both arms are in.", "Other arm is through the sleeve.", 2),
    step("Pull the shirt down.", "Yimma pulls the shirt down over the tummy.", "Pull the shirt down.", "Point down toward the tummy.", "Mission complete. Shirt is on.", "Shirt is down and on correctly.", 1),
  ],
});

const putOnJacketTemplate = createTemplate({
  skill: "put_on_jacket",
  title: "Put On Jacket Mission",
  objective: "Practice putting on a jacket in a calm, simple order.",
  environment: "Entry area or bedroom",
  requiredItems: ["Jacket"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same open-arm-arm-zip pattern each time.",
  sensoryNotes: [
    "Use a jacket that opens easily.",
    "Give extra time for sleeve planning.",
    "Keep the jacket open and facing the child.",
  ],
  caregiverNote:
    "Hold the jacket open and point to one sleeve at a time. Support the zipper only if needed after the arms are in.",
  steps: [
    step("Pick up the jacket.", "Yimma picks up the jacket and opens it.", "Pick up the jacket.", "Point to the jacket.", "Nice holding.", "Jacket is in the child's hands.", 1),
    step("Open the jacket.", "Yimma pulls the jacket sides apart.", "Open the jacket.", "Point to both sides.", "Good opening.", "Jacket is open.", 1),
    step("Find one sleeve.", "Yimma points to one sleeve.", "Find one sleeve.", "Tap the sleeve opening.", "One arm is next.", "Child sees one sleeve.", 1),
    step("Put one arm in.", "Yimma slides one arm into the sleeve.", "Put one arm in the sleeve.", "Point to the sleeve opening.", "Nice arm work.", "One arm is in the jacket.", 2),
    step("Find the other sleeve.", "Yimma points to the other sleeve.", "Find the other sleeve.", "Tap the other sleeve.", "Same step again.", "Child sees the other sleeve.", 1),
    step("Put the other arm in.", "Yimma slides the other arm into the sleeve.", "Put the other arm in the sleeve.", "Point to the sleeve opening.", "Both arms are in.", "Other arm is in the jacket.", 2),
    step("Pull the jacket up.", "Yimma pulls the jacket onto the shoulders.", "Pull the jacket up onto the shoulders.", "Point up toward the shoulders.", "Good adjusting.", "Jacket is on the shoulders.", 1),
    step("Bring the sides together.", "Yimma brings both front sides together calmly.", "Bring the jacket sides together.", "Point to both front sides.", "You are almost done.", "Jacket fronts are together.", 1),
    step("Zip or close the jacket.", "Yimma zips or closes the jacket and smiles softly.", "Zip or close the jacket.", "Point to the zipper or closure.", "Mission complete. Jacket is on.", "Jacket is closed and on.", 1),
  ],
});

const packBackpackTemplate = createTemplate({
  skill: "pack_backpack",
  title: "Pack Backpack Mission",
  objective: "Practice packing a backpack in a clear, calm order.",
  environment: "Bedroom, table, or entry area",
  requiredItems: ["Backpack", "Folder", "Notebook", "Lunch", "Water bottle"],
  ageRange: "4-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same item order each day so the child can learn the pattern.",
  sensoryNotes: [
    "Use a clear packing spot with low clutter.",
    "Lay out items before starting.",
    "Keep the same item order every morning.",
  ],
  caregiverNote:
    "Use the same packing checklist daily. Point to one item at a time and praise each item placed in the backpack.",
  steps: [
    step("Put the backpack on the table.", "Yimma puts the backpack in the packing spot.", "Place the backpack in the packing spot.", "Point to the table or packing area.", "Nice setup.", "Backpack is in the packing spot.", 1),
    step("Open the backpack.", "Yimma opens the backpack wide.", "Open the backpack.", "Point to the zipper.", "Good opening.", "Backpack is open.", 1),
    step("Find the folder.", "Yimma points to the folder.", "Find the folder.", "Point to the folder.", "You found the folder.", "Folder is in the child's hand.", 1),
    step("Put the folder in.", "Yimma puts the folder into the backpack.", "Put the folder in the backpack.", "Point to the backpack opening.", "Good packing.", "Folder is inside.", 1),
    step("Find the notebook.", "Yimma points to the notebook.", "Find the notebook.", "Point to the notebook.", "Nice finding.", "Notebook is in the child's hand.", 1),
    step("Put the notebook in.", "Yimma puts the notebook into the backpack.", "Put the notebook in the backpack.", "Point to the backpack opening.", "Nice work.", "Notebook is inside.", 1),
    step("Find the lunch.", "Yimma points to the lunch box.", "Find the lunch.", "Point to the lunch box.", "Good getting ready.", "Lunch is in the child's hand.", 1),
    step("Put the lunch in.", "Yimma places the lunch into the backpack carefully.", "Put the lunch in the backpack.", "Point to the backpack opening.", "Good careful packing.", "Lunch is inside.", 1),
    step("Add the water bottle.", "Yimma places the water bottle in its spot.", "Put the water bottle in the backpack.", "Point to the side pocket or inside pocket.", "That helps you stay ready.", "Water bottle is packed.", 1),
    step("Close the backpack.", "Yimma closes the backpack and gives a calm thumbs-up.", "Close the backpack.", "Point to the zipper.", "Mission complete. Backpack is packed.", "Backpack is closed.", 1),
  ],
});

const makeBedTemplate = createTemplate({
  skill: "make_bed",
  title: "Make Bed Mission",
  objective: "Practice making the bed in a simple, calm order.",
  environment: "Bedroom",
  requiredItems: ["Bed", "Blanket", "Pillow"],
  ageRange: "4-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same blanket and pillow order each day.",
  sensoryNotes: [
    "Keep the bedroom floor clear.",
    "Use slow pulling motions.",
    "Show one side of the blanket at a time if needed.",
  ],
  caregiverNote:
    "Model the blanket direction and keep the sequence short: pull, smooth, pillow. Praise effort more than perfection.",
  steps: [
    step("Stand by the bed.", "Yimma stands by the bed and looks at the blanket.", "Stand by the bed.", "Point to the side of the bed.", "Nice ready body.", "Child is by the bed.", 1),
    step("Pick up the blanket.", "Yimma picks up one side of the blanket.", "Pick up the blanket.", "Point to the blanket edge.", "Good holding.", "Blanket edge is in the child's hands.", 1),
    step("Pull the blanket up.", "Yimma pulls the blanket up toward the top of the bed.", "Pull the blanket up.", "Point toward the pillow end.", "Nice pulling.", "Blanket is near the top of the bed.", 2),
    step("Spread one side.", "Yimma spreads one side of the blanket flat.", "Spread one side of the blanket.", "Point to one side of the bed.", "That side looks smooth.", "One side is spread.", 2),
    step("Spread the other side.", "Yimma spreads the other side of the blanket.", "Spread the other side of the blanket.", "Point to the other side of the bed.", "Nice even blanket.", "Other side is spread.", 2),
    step("Smooth the blanket.", "Yimma smooths the blanket with both hands.", "Smooth the blanket.", "Show flat hands moving across the blanket.", "Good calm hands.", "Blanket looks flat.", 2),
    step("Pick up the pillow.", "Yimma lifts the pillow carefully.", "Pick up the pillow.", "Point to the pillow.", "Nice lifting.", "Pillow is in the child's hands.", 1),
    step("Put the pillow at the top.", "Yimma places the pillow at the top of the bed.", "Put the pillow at the top of the bed.", "Point to the top of the bed.", "Mission complete. The bed is ready.", "Pillow is at the top and bed looks made.", 1),
  ],
});

const cleanRoomTemplate = createTemplate({
  skill: "clean_room",
  title: "Clean Room Mission",
  objective: "Practice cleaning the room in a calm, clear order.",
  environment: "Bedroom or playroom",
  requiredItems: ["Toy bin", "Laundry basket", "Trash bag"],
  ageRange: "4-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same room categories each time: toys, clothes, trash, check.",
  sensoryNotes: [
    "Clean one category at a time.",
    "Keep the room calm with low noise.",
    "Use a clear finish point so the child knows when the task is done.",
  ],
  caregiverNote:
    "Break the room into small categories. Point to one target area at a time and celebrate each category finished.",
  steps: [
    step("Stand in the room.", "Yimma stands in the room and looks around slowly.", "Stand in the room.", "Point to the center of the room.", "Ready to clean one thing at a time.", "Child is in the cleaning spot.", 1),
    step("Find toys on the floor.", "Yimma points to toys on the floor.", "Find toys on the floor.", "Point to the floor area.", "You found the first job.", "Child sees the toys on the floor.", 1),
    step("Put toys in the bin.", "Yimma puts toys into the bin calmly.", "Put toys in the bin.", "Point to the toy bin.", "Nice picking up.", "Toys are in the bin.", 2),
    step("Find clothes on the floor.", "Yimma points to clothes on the floor.", "Find clothes on the floor.", "Point to the clothes.", "Now clothes are next.", "Child sees the clothes on the floor.", 1),
    step("Put clothes in the basket.", "Yimma carries clothes to the laundry basket.", "Put clothes in the basket.", "Point to the basket.", "Good sorting.", "Clothes are in the basket.", 2),
    step("Find trash.", "Yimma points to paper or trash in the room.", "Find trash.", "Point to the trash item.", "You found another job.", "Child sees the trash item.", 1),
    step("Put trash in the bag.", "Yimma puts the trash into the trash bag.", "Put trash in the bag.", "Point to the trash bag.", "Nice cleaning.", "Trash is in the bag.", 1),
    step("Straighten one area.", "Yimma straightens one shelf or one corner.", "Straighten one area.", "Point to one shelf or one corner.", "That area looks better.", "One area looks neat.", 1),
    step("Check the room.", "Yimma looks around the room and smiles softly.", "Look around the room.", "Sweep your hand across the room.", "Mission complete. The room is cleaner.", "Child checks the room and the main areas are cleaner.", 1),
  ],
});

const putToysAwayTemplate = createTemplate({
  skill: "put_toys_away",
  title: "Put Toys Away Mission",
  objective: "Practice putting toys away in a simple, calm order.",
  environment: "Bedroom or playroom",
  requiredItems: ["Toy bin", "Shelf"],
  ageRange: "3-10",
  sensoryLevel: "Low sensory",
  communicationLevel: "Short phrases with visual support",
  repetitionGuidance: "Repeat the same toy-to-bin pattern until the floor is clear.",
  sensoryNotes: [
    "Use a small number goal if the floor feels busy.",
    "Keep the toy bin close.",
    "Use calm praise after each small group of toys.",
  ],
  caregiverNote:
    "Use one toy group at a time. Point, pick up, put in, then repeat. Keep the language steady and short.",
  steps: [
    step("Find the toy bin.", "Yimma points to the toy bin.", "Find the toy bin.", "Point to the toy bin.", "You found where toys go.", "Child sees the toy bin.", 1),
    step("Pick up one toy.", "Yimma picks up one toy calmly.", "Pick up one toy.", "Point to one toy.", "Nice picking up.", "One toy is in the child's hand.", 1),
    step("Put the toy in the bin.", "Yimma puts the toy into the bin.", "Put the toy in the bin.", "Point to the bin opening.", "Good putting away.", "Toy is in the bin.", 1),
    step("Pick up another toy.", "Yimma picks up another toy.", "Pick up another toy.", "Point to another toy.", "Same step again.", "Another toy is in the child's hand.", 1),
    step("Put it in the bin.", "Yimma puts the toy in the bin again.", "Put it in the bin.", "Point to the bin opening.", "Nice calm pattern.", "Second toy is in the bin.", 1),
    step("Pick up toys from one spot.", "Yimma points to one spot on the floor and gathers toys.", "Pick up toys from one spot.", "Circle one floor spot with your hand.", "You are cleaning one spot well.", "One floor spot has fewer toys.", 2),
    step("Put those toys away.", "Yimma puts the toy group into the bin.", "Put those toys in the bin.", "Point to the bin.", "Good work staying with it.", "Toy group is in the bin.", 2),
    step("Check the floor.", "Yimma looks at the floor and points to any toys left.", "Look for toys left on the floor.", "Sweep your hand across the floor area.", "Almost done.", "Child checks for toys left.", 1),
    step("Put the last toys away.", "Yimma puts the last toys away and smiles softly.", "Put the last toys away.", "Point to the last toys.", "Mission complete. Toys are put away.", "Main toys are off the floor.", 1),
  ],
});

export const missionTemplateRegistry: MissionTemplateRegistryEntry[] = [
  createEntry({
    category: "self_care",
    skill: "brush_hair",
    label: "Brush Hair",
    keywords: ["brush hair", "hair brush", "hairbrush", "comb hair", "brush my hair", "brush his hair", "brush her hair", "do hair", "hair routine"],
    template: brushHairTemplate,
  }),
  createEntry({
    category: "self_care",
    skill: "brush_teeth",
    label: "Brush Teeth",
    keywords: ["brush teeth", "brush my teeth", "brush his teeth", "brush her teeth", "tooth brushing", "toothbrush", "brush tooth", "clean teeth", "teeth routine"],
    template: brushTeethTemplate,
  }),
  createEntry({
    category: "self_care",
    skill: "wash_hands",
    label: "Wash Hands",
    keywords: ["wash hands", "wash my hands", "wash his hands", "wash her hands", "hand washing", "clean hands", "soap and water", "wash your hands", "hand routine"],
    template: washHandsTemplate,
  }),
  createEntry({
    category: "emotion_regulation",
    skill: "taking_deep_breaths",
    label: "Taking Deep Breaths",
    keywords: ["take deep breaths", "taking deep breaths", "deep breaths", "deep breathing", "calm breaths", "breathe slowly", "take a breath"],
    template: takingDeepBreathsTemplate,
  }),
  createEntry({
    category: "emotion_regulation",
    skill: "need_a_break",
    label: "I Need a Break",
    keywords: ["need a break", "i need a break", "ask for a break", "take a break", "break please", "break routine", "go to break"],
    template: needABreakTemplate,
  }),
  createEntry({
    category: "social_skills",
    skill: "ask_for_help",
    label: "Ask for Help",
    keywords: ["ask for help", "help me", "need help", "how to ask for help", "request help", "help please", "get help"],
    template: askForHelpTemplate,
  }),
  createEntry({
    category: "self_care",
    skill: "wash_face",
    label: "Wash Face",
    keywords: ["wash face", "wash my face", "wash his face", "wash her face", "clean face", "face washing", "wipe face", "morning face"],
    template: washFaceTemplate,
  }),
  createEntry({
    category: "self_care",
    skill: "use_toilet",
    label: "Use Toilet",
    keywords: ["use toilet", "use the toilet", "go potty", "go to the bathroom", "toilet routine", "potty routine", "use bathroom", "toileting"],
    template: useToiletTemplate,
  }),
  createEntry({
    category: "self_care",
    skill: "take_shower",
    label: "Take Shower",
    keywords: ["take shower", "take a shower", "shower routine", "wash body", "wash hair in shower", "get in shower", "bath shower"],
    template: takeShowerTemplate,
  }),
  createEntry({
    category: "getting_ready",
    skill: "put_on_shoes",
    label: "Put On Shoes",
    keywords: ["put on shoes", "wear shoes", "shoes on", "put shoes on", "get shoes on", "shoe routine"],
    template: putOnShoesTemplate,
  }),
  createEntry({
    category: "getting_ready",
    skill: "put_on_shirt",
    label: "Put On Shirt",
    keywords: ["put on shirt", "wear shirt", "shirt on", "put shirt on", "get dressed shirt", "dress shirt"],
    template: putOnShirtTemplate,
  }),
  createEntry({
    category: "getting_ready",
    skill: "put_on_jacket",
    label: "Put On Jacket",
    keywords: ["put on jacket", "wear jacket", "jacket on", "put jacket on", "coat on", "wear coat"],
    template: putOnJacketTemplate,
  }),
  createEntry({
    category: "getting_ready",
    skill: "pack_backpack",
    label: "Pack Backpack",
    keywords: ["pack backpack", "pack my backpack", "pack his backpack", "pack her backpack", "school backpack", "get backpack ready", "backpack routine"],
    template: packBackpackTemplate,
  }),
  createEntry({
    category: "home_skills",
    skill: "make_bed",
    label: "Make Bed",
    keywords: ["make bed", "make my bed", "make his bed", "make her bed", "bed routine", "fix bed", "straighten bed"],
    template: makeBedTemplate,
  }),
  createEntry({
    category: "home_skills",
    skill: "clean_room",
    label: "Clean Room",
    keywords: ["clean room", "clean my room", "clean his room", "clean her room", "tidy room", "room cleanup", "pick up room"],
    template: cleanRoomTemplate,
  }),
  createEntry({
    category: "home_skills",
    skill: "put_toys_away",
    label: "Put Toys Away",
    keywords: ["put toys away", "clean up toys", "pick up toys", "toy cleanup", "toys away", "put away toys"],
    template: putToysAwayTemplate,
  }),
];

export function getSupportedMissionSkills() {
  return missionTemplateRegistry.map((entry) => entry.skill);
}
