# YIMMA Studio Architecture

## Purpose

YIMMA Studio is the semantic production layer that turns a teaching intent into a structured, render-ready lesson package without hardcoding asset filenames inside lesson logic.

## Architecture

Flow:

1. Teaching intent
2. Lesson Composer
3. Semantic scene asset requests
4. Asset Registry resolution
5. Animation mapping
6. Narration and caption planning
7. Render manifest generation
8. Production validation
9. Renderer dry run

## Asset Folder vs Asset Registry

- Asset folder: raw repository files under `assets/`
- Asset Registry: approved semantic index at `assets/yimma-studio/asset-registry.json`

The registry preserves:

- semantic identity
- visual version
- approval state
- production readiness
- preferred version

## Semantic Asset Requests

Lesson logic requests assets semantically, for example:

```json
{
  "category": "pose",
  "semanticName": "brush_hair",
  "characterId": "yimma"
}
```

## Lesson Composition

The current pilot lesson is `brush_hair_basic` with ten calm educational scenes covering:

- introduction
- mirror preparation
- finding the brush
- picking up the brush
- placing it on hair
- brushing down slowly
- one side
- the other side
- mirror check
- celebration

## Asset Resolution

`lib/yimma-studio/asset-query.js` resolves semantic requests using:

1. exact semantic match
2. category
3. character or companion
4. approval
5. production readiness
6. preferred version
7. tags
8. aliases
9. highest version

## Animation Mapping

Current production foundation maps scenes to:

- `static_still`

This is explicit and does not pretend still PNG assets are full animations.

## Narration Planning

Each scene receives:

- narration text
- caption text
- voice tone
- speech rate
- pauses
- emphasis
- accessibility notes

## Render Manifest

The render manifest is the final deterministic production package before a real renderer:

- canvas settings
- scene timeline
- semantic layers
- animation plan
- narration plan
- caption plan
- transitions

## Renderer Boundary

Current renderer behavior is a dry run only.

Outputs:

- render manifest
- timeline
- dry-run report

It does not claim MP4 rendering is complete.

## Approval Workflow

The Asset Registry tracks:

- approved
- productionReady
- preferred

Studio validation blocks lessons when required assets are unresolved, unapproved, missing, or not production-ready.

## Adding New Assets

1. Add file under an existing supported asset root.
2. Run `npm run build:yimma-assets`.
3. Review:
   - `assets/yimma-studio/asset-registry.json`
   - `assets/yimma-studio/unresolved-assets.json`
   - `assets/yimma-studio/asset-audit-report.json`
4. Curate approval and preferred metadata.

## Adding New Lessons

Add new semantic scene plans in `lib/yimma-studio/lesson-composer.js` or split by lesson domain as Studio expands.

## Handling Multiple Visual Versions

Visually distinct files are preserved as separate versions. Studio never merges them automatically.

## Production Readiness Rules

Lessons are:

- `ready` when required assets resolve and pass validation
- `warning` when optional issues exist
- `blocked` when required assets are unresolved, unapproved, missing, or not production-ready
