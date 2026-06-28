# Yimma Architecture v1.0

## Phase 2.5: Knowledge Graph Foundation

## Status
Architecture only. No production code, app behavior, caregiver flow, lesson-player behavior, proxy behavior, rendering behavior, or existing brain specifications are modified in this phase.

## 1. Mission
The Yimma Knowledge Graph is the canonical shared language of Yimma.

It answers one question:

> What exists in Yimma's world, how is it related, and how should each brain understand it?

The Knowledge Graph exists so every brain uses the same stable concepts, identifiers, relationships, and definitions instead of inventing local terminology.

## 2. Vision
The Knowledge Graph connects:

- Development Brain
- Growth Brain
- Lesson Brain
- Character Brain
- Render Brain
- Experience Brain

Every brain should reference the same canonical definitions for:

- skills
- developmental domains
- prerequisites
- teaching strategies
- lesson templates
- assessments
- reinforcement concepts
- scene templates
- character actions
- render constraints
- safety constraints

Without the Knowledge Graph, the system fragments into incompatible labels and meanings.

With the Knowledge Graph, one canonical concept can power every system.

Example:

```yaml
skill:
  id: brush_hair
  displayName: Brush hair
  category: personal_care
  developmentalDomain: daily_living
  prerequisites:
    - recognize_hairbrush
    - pick_up_object
    - tolerate_hair_touch
    - follow_one_step_instruction
  lessonTemplates:
    - brush_hair_visual_modeling
  sceneTemplates:
    - bathroom_mirror_counter
  characterActions:
    - point_to_object
    - demonstrate_motion
    - celebrate_success
  assessments:
    - independent
    - prompted
    - partial
    - refused
```

## 3. Non-Goals
The Knowledge Graph does not:

- store child-specific data
- decide what a child should learn next
- generate lessons
- render media
- select AI providers
- store session history
- infer mastery
- replace any brain's reasoning logic

The Knowledge Graph defines the world.

The brains reason over it.

## 4. Core Responsibilities

### 4.1 Development Concepts
Own canonical definitions for:

- developmental domains
- skill categories
- skills
- subskills
- prerequisites
- dependencies
- mastery criteria
- regression indicators
- generalization contexts

### 4.2 Instructional Concepts
Own canonical definitions for:

- teaching strategies
- prompt types
- reinforcement types
- lesson templates
- practice modes
- assessment methods
- review types

### 4.3 Scene Concepts
Own canonical definitions for:

- scene templates
- environment types
- object types
- prop requirements
- caregiver safety notes
- sensory considerations
- animation affordances

### 4.4 Character Concepts
Own canonical definitions for:

- Yimma actions
- Yimma emotions
- Yimma expressions
- Yimma reinforcement behaviors
- communication modes

### 4.5 Render Concepts
Own canonical definitions for:

- media types
- provider capabilities
- visual styles
- scene constraints
- animation constraints

## 5. Architectural Boundaries

### 5.1 Upstream Ownership
The Knowledge Graph is authored and versioned as canonical reference data. It is not derived from child history.

### 5.2 Downstream Consumers
The Knowledge Graph is consumed by:

- Development Brain
- Growth Brain
- Lesson Brain
- Character Brain
- Render Brain
- Experience Brain

### 5.3 Boundary Rule
Brains may reference graph concepts, but they must not silently redefine them.

If a brain needs a new canonical concept, that concept must be added through graph versioning rather than invented ad hoc in local logic.

## 6. Relationship Model
The Knowledge Graph must model relationships, not flat lists.

### 6.1 Required Relationship Types

- `requires`
- `supports`
- `breaks_down_into`
- `generalizes_to`
- `assessed_by`
- `taught_by`
- `rendered_with`
- `performed_by_yimma_as`
- `reinforced_by`
- `contraindicated_by`
- `adapted_for`

### 6.2 Relationship Meaning

- `requires`: a prerequisite dependency
- `supports`: helpful but not strictly blocking relationship
- `breaks_down_into`: parent concept decomposes into subskills or steps
- `generalizes_to`: same or related skill in a new context
- `assessed_by`: concept is measured through a given assessment method
- `taught_by`: concept is instructed using a named strategy
- `rendered_with`: concept commonly uses a scene template or render affordance
- `performed_by_yimma_as`: Yimma expresses the concept through a named action or behavior
- `reinforced_by`: concept may be reinforced through a named reinforcement approach
- `contraindicated_by`: relationship identifies caution or mismatch
- `adapted_for`: concept has adaptation mappings for profile or support needs

### 6.3 Example

```yaml
brush_hair:
  requires:
    - recognize_hairbrush
    - tolerate_hair_touch
  breaks_down_into:
    - find_hairbrush
    - pick_up_hairbrush
    - brush_front
    - brush_left_side
    - brush_right_side
  taught_by:
    - visual_modeling
    - step_by_step_guidance
  rendered_with:
    - bathroom_mirror_counter
  performed_by_yimma_as:
    - point_to_hairbrush
    - demonstrate_brushing_motion
```

### 6.4 Relationship Rules

- relationships must be typed, not implicit
- relationship direction must be explicit
- relationship metadata may include rationale, strength, or notes
- downstream systems should not infer unnamed relationship types

## 7. Canonical ID Rules
Every graph node must have a stable canonical ID.

### 7.1 Required Rules

- lowercase
- snake_case
- no spaces
- no provider-specific names
- no UI-copy names as IDs
- no transient scene numbering as IDs
- never rename IDs after production use
- deprecate instead of deleting

### 7.2 Good Examples

```yaml
brush_hair
recognize_hairbrush
tolerate_hair_touch
bathroom_mirror_counter
visual_modeling
point_to_object
```

### 7.3 Bad Examples

```yaml
Brush Hair
hair care lesson
Scene 2 Bathroom
LeonardoPromptHairbrush
```

### 7.4 Alias Resolution
The graph should support aliases for migration or lookup convenience, but aliases must resolve to one stable canonical ID.

## 8. Versioning Rules
The Knowledge Graph must be versioned and auditable.

### 8.1 Required Version Fields

```yaml
graphVersion: string
releasedAt: string
status: draft | active | deprecated | archived
deprecatedNodes: string[]
migrationNotes: string[]
```

### 8.2 Versioning Requirements
The architecture must support:

- adding new nodes
- deprecating nodes without breaking history
- tracking relationship changes across versions
- recording migration guidance
- allowing brain outputs to reference the graph version they used

### 8.3 Stability Rule
Longitudinal child data should reference canonical IDs that remain stable across graph versions. Versioning must preserve interpretability of historic learner records.

## 9. Information Flow

```mermaid
flowchart LR
  KG["Knowledge Graph"] --> DB["Development Brain"]
  KG --> GB["Growth Brain"]
  KG --> LB["Lesson Brain"]
  KG --> CB["Character Brain"]
  KG --> RB["Render Brain"]
  KG --> EB["Experience Brain"]
```

The graph is read by the brains. It does not orchestrate them.

## 10. Brain-By-Brain Information Flow

### 10.1 Development Brain
Uses canonical graph IDs when storing skill progress and evidence.

Example:

```yaml
skillId: brush_hair
mastery: 0.62
confidence: 0.81
```

The Development Brain should not invent alternate skill names for canonical concepts already defined in the graph.

### 10.2 Growth Brain
Uses graph relationships to reason about:

- prerequisites
- next skills
- review scheduling
- dependency chains
- regression risk propagation

### 10.3 Lesson Brain
Uses graph definitions for:

- teaching strategies
- subskills
- lesson templates
- assessment methods
- reinforcement options

### 10.4 Character Brain
Uses graph definitions for:

- character actions
- expressions
- reinforcement behaviors
- communication modes

### 10.5 Render Brain
Uses graph definitions for:

- scene templates
- object requirements
- media types
- render constraints
- animation constraints

### 10.6 Experience Brain
Uses graph definitions for:

- practice modes
- review types
- pacing hooks
- transition constraints
- reinforcement options

## 11. Core Data Model
This phase defines structure and contracts only. No runtime implementation is defined here.

### 11.1 KnowledgeGraph
Root container for one published graph version.

```yaml
KnowledgeGraph:
  graphVersion: string
  releasedAt: string
  status: draft | active | deprecated | archived
  deprecatedNodes: string[]
  migrationNotes: string[]
  nodes: GraphNode[]
  edges: GraphEdge[]
```

### 11.2 GraphNode
Base canonical node contract.

```yaml
GraphNode:
  id: string
  nodeType: domain | skill | strategy | scene_template | character_action | assessment | reinforcement | render_constraint | safety_constraint | object | environment | media_type
  displayName: string
  description: string
  status: active | deprecated | draft
  aliases: string[]
  tags: string[]
  metadata: object
```

### 11.3 GraphEdge
Base canonical relationship contract.

```yaml
GraphEdge:
  id: string
  fromNodeId: string
  toNodeId: string
  relationshipType: requires | supports | breaks_down_into | generalizes_to | assessed_by | taught_by | rendered_with | performed_by_yimma_as | reinforced_by | contraindicated_by | adapted_for
  strength: low | medium | high | unknown
  rationale: string
  status: active | deprecated | draft
  metadata: object
```

### 11.4 DomainNode

```yaml
DomainNode:
  id: string
  nodeType: domain
  displayName: string
  categoryPath: string[]
  description: string
```

### 11.5 SkillNode

```yaml
SkillNode:
  id: string
  nodeType: skill
  displayName: string
  category: string
  developmentalDomain: string
  description: string
  masteryCriteria: string[]
  regressionIndicators: string[]
  generalizationContexts: string[]
```

### 11.6 StrategyNode

```yaml
StrategyNode:
  id: string
  nodeType: strategy
  displayName: string
  strategyType: teaching | prompting | review | assessment_support
  description: string
  suitableFor: string[]
  cautions: string[]
```

### 11.7 SceneTemplateNode

```yaml
SceneTemplateNode:
  id: string
  nodeType: scene_template
  displayName: string
  environmentType: string
  requiredObjects: string[]
  sensoryConsiderations: string[]
  caregiverSafetyNotes: string[]
  animationAffordances: string[]
```

### 11.8 CharacterActionNode

```yaml
CharacterActionNode:
  id: string
  nodeType: character_action
  displayName: string
  actionCategory: modeling | pointing | encouraging | celebrating | regulating | communicating
  description: string
  expressionOptions: string[]
```

### 11.9 AssessmentNode

```yaml
AssessmentNode:
  id: string
  nodeType: assessment
  displayName: string
  assessmentType: independence | prompted | partial | refusal | generalization | maintenance
  description: string
  scoringHints: string[]
```

### 11.10 ReinforcementNode

```yaml
ReinforcementNode:
  id: string
  nodeType: reinforcement
  displayName: string
  reinforcementType: social | visual | token | sensory | activity | praise
  description: string
  cautions: string[]
```

### 11.11 RenderConstraintNode

```yaml
RenderConstraintNode:
  id: string
  nodeType: render_constraint
  displayName: string
  mediaTypes: string[]
  visualConstraints: string[]
  animationConstraints: string[]
  providerNotes: string[]
```

### 11.12 SafetyConstraintNode

```yaml
SafetyConstraintNode:
  id: string
  nodeType: safety_constraint
  displayName: string
  appliesTo: string[]
  safetyNotes: string[]
  contraindications: string[]
```

## 12. Entity Relationships

```mermaid
classDiagram
  KnowledgeGraph "1" --> "many" GraphNode
  KnowledgeGraph "1" --> "many" GraphEdge
  GraphNode <|-- SkillNode
  GraphNode <|-- DomainNode
  GraphNode <|-- StrategyNode
  GraphNode <|-- SceneTemplateNode
  GraphNode <|-- CharacterActionNode
  GraphNode <|-- AssessmentNode
  GraphNode <|-- ReinforcementNode
  GraphNode <|-- RenderConstraintNode
  GraphNode <|-- SafetyConstraintNode
  GraphEdge --> GraphNode
```

Relationship rules:

- all specialized nodes inherit base node expectations
- edges connect canonical IDs only
- downstream systems should not depend on file names or UI labels as identity

## 13. Public Interfaces
Interfaces only. No implementation is defined in this phase.

### 13.1 `getNode(nodeId)`
Purpose:
Return one canonical graph node by stable ID.

Input:

```yaml
nodeId: string
```

Output:

```yaml
GraphNode | null
```

Contract:

- resolves canonical IDs only
- does not mutate the graph

### 13.2 `getSkill(skillId)`
Purpose:
Return one canonical skill node and its direct metadata.

### 13.3 `getPrerequisites(skillId)`
Purpose:
Return skills connected through `requires`.

Output:

```yaml
SkillNode[]
```

### 13.4 `getSubskills(skillId)`
Purpose:
Return nodes connected through `breaks_down_into`.

### 13.5 `getTeachingStrategies(skillId)`
Purpose:
Return strategy nodes connected through `taught_by`.

### 13.6 `getSceneTemplates(skillId)`
Purpose:
Return scene-template nodes connected through `rendered_with`.

### 13.7 `getCharacterActions(skillId)`
Purpose:
Return character-action nodes connected through `performed_by_yimma_as`.

### 13.8 `getAssessmentMethods(skillId)`
Purpose:
Return assessment nodes connected through `assessed_by`.

### 13.9 `resolveCanonicalId(alias)`
Purpose:
Resolve an alias or legacy label to one canonical ID.

Output:

```yaml
canonicalId: string | null
resolutionReason: exact_id | alias_match | deprecated_alias | not_found
```

### 13.10 `validateGraph()`
Purpose:
Validate graph structural integrity.

Expected checks include:

- duplicate IDs
- invalid node types
- invalid relationship types
- dangling edges
- deprecated-node misuse
- cyclic relationships where prohibited

### 13.11 `getGraphVersion()`
Purpose:
Return current graph version metadata.

### 13.12 `listSkillsByDomain(domainId)`
Purpose:
Return skill nodes mapped to one developmental domain.

### 13.13 `findRelatedConcepts(nodeId)`
Purpose:
Return nearby graph concepts across typed relationships.

Output:

```yaml
related:
  - nodeId: string
    relationshipType: string
    direction: outgoing | incoming
```

## 14. Initial Seed Domain
The first graph scope is architectural validation only.

Seed domain:

```yaml
daily_living.personal_care.brush_hair
```

### 14.1 Seed Concepts
The seed architecture should support canonical nodes for:

- `brush_hair`
- `recognize_hairbrush`
- `pick_up_hairbrush`
- `tolerate_hair_touch`
- `find_hairbrush`
- `brush_front`
- `brush_left_side`
- `brush_right_side`
- `check_mirror`
- `celebrate_completion`
- `bathroom_mirror_counter`
- `hairbrush_object`
- `visual_modeling`
- `step_by_step_guidance`
- `prompt_fading`
- `celebration_reinforcement`
- `independent_assessment`
- `prompted_assessment`
- `partial_assessment`

### 14.2 Seed Relationship Examples

```yaml
brush_hair:
  requires:
    - recognize_hairbrush
    - pick_up_hairbrush
    - tolerate_hair_touch
  breaks_down_into:
    - find_hairbrush
    - brush_front
    - brush_left_side
    - brush_right_side
    - check_mirror
    - celebrate_completion
  taught_by:
    - visual_modeling
    - step_by_step_guidance
    - prompt_fading
  assessed_by:
    - independent_assessment
    - prompted_assessment
    - partial_assessment
  reinforced_by:
    - celebration_reinforcement
  rendered_with:
    - bathroom_mirror_counter
  performed_by_yimma_as:
    - point_to_object
    - demonstrate_motion
    - celebrate_success
```

This seed domain is for architecture validation only. It is not a full curriculum.

## 15. Design Principles
The Knowledge Graph must be:

- provider-independent
- diagnosis-agnostic
- curriculum-extensible
- versioned
- auditable
- human-reviewable
- machine-readable
- stable enough for longitudinal child data

## 16. Extension Strategy
The graph must support future growth across:

- autism
- ADHD
- Down syndrome
- speech delay
- intellectual disability
- neurotypical learners
- future educational domains

without redesigning the root graph contracts.

Extension rules:

- add nodes instead of overloading old meanings
- deprecate instead of deleting production-used concepts
- use typed relationships instead of hidden conventions
- keep canonical IDs stable
- allow multiple brains to consume the same node differently without changing the node identity

## 17. Implementation Guardrails
Future implementation must preserve these rules:

- no brain may silently invent canonical concepts already owned by the graph
- canonical IDs must remain stable after production use
- graph validation must exist before publication of a new graph version
- deprecated nodes must remain resolvable for historic data interpretation
- graph outputs must reference the graph version used
- graph design must remain readable by both engineers and domain experts

## 18. Future Extension Points

### 18.1 Curriculum Expansion
Future versions may add domains such as:

- communication
- regulation
- social interaction
- academics
- life skills

### 18.2 Character And Render Expansion
Future versions may add:

- richer Yimma action vocabularies
- scene taxonomies
- media capability mappings
- provider capability abstractions

### 18.3 Assessment Expansion
Future versions may include:

- maintenance assessments
- generalization assessments
- context-specific assessments

### 18.4 Safety Expansion
Future versions may include:

- sensory contraindications
- task-specific caregiver cautions
- adaptation mappings by support need

## 19. Open Architectural Decisions Deferred To Implementation
These decisions are intentionally deferred:

- exact graph storage engine
- authoring workflow
- publishing workflow
- graph validation runtime location
- sync and caching strategy
- alias conflict resolution heuristics

These are implementation choices, not architectural omissions.

## 20. Definition Of Done For This Phase
This phase is complete when an engineer can implement the Knowledge Graph from this document without needing to infer:

- what the graph owns
- what it does not own
- how canonical IDs behave
- how relationships are modeled
- how versioning works
- what the initial seed domain looks like
- how each brain should consume graph concepts
- what structural contracts the runtime implementation must preserve
