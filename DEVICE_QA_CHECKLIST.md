# Yimma Real-Device QA Checklist

Date: 2026-05-20

## Before Testing

Run regression before touching the phone flow:

- `npm run regression:drawing-families`

Start the main server:

```powershell
cd C:\dev\yimmaapp2-yms87a1fxzrcwyeckuo
node server/index.js
```

Start Expo:

```powershell
cd C:\dev\yimmaapp2-yms87a1fxzrcwyeckuo
npm run start
```

If stale media appears:

- restart the app on the phone
- restart Expo/Metro
- if needed, use:

```powershell
npx expo start --clear
```

## Device Rules

- If phone output is blank, stop and do not add features.
- If any mismatch appears, document the family and take a screenshot before changing code.
- Run `npm run regression:drawing-families` again after the phone test pass.

## Family Checks

### 1. Flower

- What to draw: a simple flower with a stem and bloom
- Expected child-facing label: `Flower`
- Expected world: `garden_world` / `flower`
- Expected caregiver/debug metadata:
  - `family=flower`
  - `renderFamily=flower`
  - `worldFamily=garden_world`
  - `worldVariant=flower`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - child flower stays recognizable
  - grounded in a garden scene
  - gentle sway / bloom feeling
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

### 2. Car

- What to draw: a simple car with body and wheels
- Expected child-facing label: `Car`
- Expected world: `transport_world` / `car`
- Expected caregiver/debug metadata:
  - `family=car`
  - `renderFamily=car`
  - `worldFamily=transport_world`
  - `worldVariant=car`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - child car stays recognizable
  - sits in the road lane
  - gentle forward-travel feel
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

### 3. Tree

- What to draw: a tall tree with trunk and canopy
- Expected child-facing label: `Tree`
- Expected world: `nature_world` / `tree`
- Expected caregiver/debug metadata:
  - `family=tree`
  - `renderFamily=tree`
  - `worldFamily=nature_world`
  - `worldVariant=tree`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - child tree stays recognizable
  - grounded in a calm nature scene
  - gentle steady motion, not floating like sky families
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

### 4. House

- What to draw: a simple house with roof and walls
- Expected child-facing label: `House`
- Expected world: `cozy_world` / `house`
- Expected caregiver/debug metadata:
  - `family=house`
  - `renderFamily=house`
  - `worldFamily=cozy_world`
  - `worldVariant=house`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - child house stays recognizable
  - safe/cozy home scene
  - path/yard feeling without replacing the child lines
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

### 5. Person

- What to draw: a simple person figure with head/body/legs
- Expected child-facing label: `Person`
- Expected world: `playground_world` / `person`
- Expected caregiver/debug metadata:
  - `family=person`
  - `renderFamily=person`
  - `worldFamily=playground_world`
  - `worldVariant=person`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - child person stays recognizable
  - social/playground scene
  - friendly motion and companion/support feel
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

### 6. Magic Shapes

- What to draw: a messy abstract shape drawing with loops/lines/colors
- Expected child-facing label: `Magic Shapes`
- Expected world: `magic_world` / `abstract_magic`
- Expected caregiver/debug metadata:
  - `family=abstract_magic`
  - `renderFamily=abstract_magic`
  - `worldFamily=magic_world`
  - `worldVariant=abstract_magic`
  - `subjectConfidence` should be present
  - `subjectLocked` should be visible if confirmed/cached
- Expected visible animation behavior:
  - original abstract strokes remain central and recognizable
  - soft magical atmosphere
  - gentle float/sparkle motion
- Pass/Fail: [ ] Pass  [ ] Fail
- Notes:

## After Testing

Run regression again:

- `npm run regression:drawing-families`

Only after:

- all needed screenshots are captured
- any blank output or mismatch is documented by family
- no code changes are made unless a specific phone-path bug is confirmed
