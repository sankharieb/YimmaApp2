"use strict";

const assert = require("assert");
const fs = require("fs");
const Module = require("module");
const path = require("path");
const ts = require("typescript");
const { createProductionLesson } = require("../../lib/yimma-os/createLessonFlow");

const projectRoot = path.resolve(__dirname, "../..");
const storage = new Map();
const asyncStorage = {
  async getItem(key) { return storage.has(key) ? storage.get(key) : null; },
  async setItem(key, value) { storage.set(key, value); },
  async removeItem(key) { storage.delete(key); },
  async clear() { storage.clear(); },
  async multiGet(keys) { return Promise.all(keys.map(async (key) => [key, await this.getItem(key)])); },
  async multiSet(entries) { for (const [key, value] of entries) await this.setItem(key, value); },
};

const originalTsLoader = require.extensions[".ts"];
const originalModuleLoad = Module._load;

function installTypeScriptTestLoader() {
  require.extensions[".ts"] = (module, filename) => {
    const source = fs.readFileSync(filename, "utf8");
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };
  Module._load = function loadWithAsyncStorageMock(request, parent, isMain) {
    if (request === "@react-native-async-storage/async-storage") return asyncStorage;
    return originalModuleLoad.call(this, request, parent, isMain);
  };
}

function restoreLoaders() {
  if (originalTsLoader) require.extensions[".ts"] = originalTsLoader;
  else delete require.extensions[".ts"];
  Module._load = originalModuleLoad;
}

function createProfile(id, displayName) {
  return {
    id,
    displayName,
    communicationPreferences: {
      primaryModes: ["drawing"],
      usesVisualSupports: false,
      usesSpeechSupport: false,
      voiceLanguage: "en-US",
      routinePace: "steady",
      instructionStyle: "balanced",
    },
    regulationProfile: {
      sensoryTriggers: [],
      calmingSupports: [],
      preferredTransitions: [],
      sensoryMode: "balanced",
    },
    motivationProfile: { favoriteTopics: [], favoriteCharacters: [], motivators: [] },
    learningProfile: {
      focusAreas: [],
      strengths: [],
      promptDefaultsByDomain: {},
      supportFadingEnabled: true,
      fadeAfterIndependentSteps: 3,
      restoreSupportAfterStruggles: 2,
    },
    caregiverNotes: "",
    updatedAt: 1,
  };
}

async function runChildProfileConsolidationTests() {
  installTypeScriptTestLoader();
  try {
    const spine = require("../../domain/childProfileSpine.ts");
    storage.clear();

    assert.strictEqual(await spine.loadPersistedSharedChildProfile(), null);
    assert.strictEqual(await spine.loadSelectedSharedChildProfile(), null);

    const profileSource = fs.readFileSync(path.join(projectRoot, "app/(tabs)/profile.tsx"), "utf8");
    assert(profileSource.includes("loadPersistedSharedChildProfile()"));
    assert(profileSource.includes("if (!displayName)"));
    assert(profileSource.includes("createSharedChildId()"));
    assert.strictEqual(profileSource.includes('displayName: "Michel"'), false);
    assert.strictEqual(profileSource.includes('id: "default-child"'), false);

    const firstId = spine.createSharedChildId(1700000000000, 0.123456789);
    assert(firstId.startsWith("child_"));
    assert.notStrictEqual(firstId, "default-child");
    assert.strictEqual(firstId, spine.createSharedChildId(1700000000000, 0.123456789));

    await assert.rejects(
      () => spine.saveSharedChildProfile(createProfile(firstId, "   ")),
      /Enter the child's name/
    );
    assert.strictEqual(storage.size, 0, "blank child name must not write either profile store");

    const saved = await spine.saveSharedChildProfile(createProfile(firstId, "Avery"));
    assert.strictEqual(saved.id, firstId);
    assert.notStrictEqual(saved.id, "default-child");
    const sharedStored = JSON.parse(storage.get("yimma.childProfile.v1"));
    const legacyStored = JSON.parse(storage.get("yimma.profile.v1"));
    assert.strictEqual(sharedStored.id, firstId);
    assert.strictEqual(sharedStored.displayName, "Avery");
    assert.strictEqual(legacyStored.name, "Avery");

    const selected = await spine.loadSelectedSharedChildProfile();
    assert.strictEqual(selected.id, firstId);
    assert.strictEqual(selected.displayName, "Avery");

    const edited = await spine.saveSharedChildProfile({ ...selected, displayName: "Avery R." });
    assert.strictEqual(edited.id, firstId, "editing must preserve the existing child ID");
    assert.strictEqual((await spine.loadPersistedSharedChildProfile()).id, firstId);

    let missionInput = null;
    await createProductionLesson(
      { childId: selected.id, requestText: "Teach my child how to brush hair." },
      {
        async createMission(input) { missionInput = input; return { missionId: "mission_profile_test" }; },
        async runMission() { return { status: "COMPLETED" }; },
        async inspectMission() {
          return { sceneOutputs: [{ sceneId: "scene_1", sceneOrder: 1, data: "c2NlbmU=" }] };
        },
      }
    );
    assert.strictEqual(missionInput.childId, firstId, "Create Lesson must receive the saved child ID");

    storage.clear();
    await assert.rejects(
      () => createProductionLesson({ childId: "", requestText: "brush hair" }, {}),
      /Select or create a child profile/
    );
  } finally {
    restoreLoaders();
  }
}

module.exports = { runChildProfileConsolidationTests };

if (require.main === module) {
  runChildProfileConsolidationTests()
    .then(() => console.log("Child profile consolidation tests PASS"))
    .catch((error) => {
      console.error("Child profile consolidation tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
