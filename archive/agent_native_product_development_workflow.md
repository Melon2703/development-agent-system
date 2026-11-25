# Agent-Native Product Development Workflow

> **Status:** Operating workflow for a solo product builder using ChatGPT, Codex, Figma, Figma MCP, Figma Agent, and Code Connect.
>
> **Primary optimization target:** maximize product quality, learning speed, and execution reliability while minimizing repeated reasoning, token usage, AI-credit usage, design/code drift, and avoidable rework.
>
> **Important:** This document defines a sequence of actions and routing rules. It intentionally does not contain process diagrams.

---

## 0. How to Use This Workflow

This workflow is designed for two modes:

1. **New-product mode** — use Stages 1–21 in order, skipping only stages explicitly marked conditional.
2. **Ongoing-feature mode** — start at Stage 22 and route into the earlier execution stages only when the feature actually needs them.

For a new product, all primary ChatGPT reasoning is completed **before the first Figma construction stage**:

- Stage 1 — Product Problem and Evidence
- Stage 2 — UX Architecture and Product Behavior
- Stage 3 — Visual Direction
- Stage 4 — Golden Slice Definition and Execution Route

After Stage 4, work moves into Figma and/or runtime execution.

ChatGPT may re-enter later **only as a feedback loop** when validation, runtime behavior, or real user evidence invalidates an earlier product or UX decision. In that case, the process explicitly routes back to Stage 1, 2, or 3.

### Global operating rules

- Do not ask multiple agents to rediscover the same decision.
- Record important decisions in canonical project artifacts, not only in chat history.
- Load context progressively.
- Search before creating reusable abstractions.
- Treat early design-system decisions as provisional.
- Use Figma Agent only when open-ended visual exploration adds value.
- Use Codex for deterministic/system-aware Figma construction and implementation.
- Treat verification as part of implementation, not a later cleanup step.
- Treat Figma and production code as a continuous round trip after the first implementation exists.


### Agent consumption rule

This file is a **master workflow reference**. It should not be loaded in full for every task.

When an agent needs to use it:

1. Determine the current stage number from the task or the previous stage's routing table.
2. Locate the stage with a heading search such as `^# Stage 12 —`.
3. Read that stage only.
4. Follow its `Next step by outcome` table.
5. Load another stage only after the current outcome routes there.
6. Load a `Reference` section only when the current task requires that policy.

For a new product, start at Stage 1.

For normal post-launch feature work, start at Stage 22.

For maintenance/evidence work, start at Stage 23.

Do not preload all 23 stages into an execution agent's context.

### Execution stage index

| Stage | Primary owner | Purpose |
|---|---|---|
| 1 | Human + ChatGPT | Define product problem and evidence |
| 2 | Human + ChatGPT | Define UX architecture and behavior |
| 3 | Human + ChatGPT | Define visual direction |
| 4 | Human + ChatGPT | Define golden slice and evaluation route |
| 5 | Codex | Materialize unresolved UX hypotheses when needed |
| 6 | Human | Select UX hypothesis |
| 7 | Codex → Figma MCP | Create provisional foundations |
| 8 | Human | Review provisional foundations |
| 9 | Figma Agent + Human | Open visual calibration when needed |
| 10 | Codex → Figma MCP | Create provisional core components |
| 11 | Human | Review provisional components |
| 12 | Codex | Construct the golden slice |
| 13 | Human | Review the golden slice |
| 14 | Figma Agent + Human | Open visual exploration of approved UX |
| 15 | Codex → Figma MCP | Productionize selected design |
| 16 | Human + users/evidence | Validate the golden slice |
| 17 | Codex + Human | Stabilize Design System v1 |
| 18 | Codex | Implement production slice |
| 19 | Codex | Verify runtime behavior and visual fidelity |
| 20 | Codex + Code Connect | Map stable Figma and code components |
| 21 | Codex + Human + Figma MCP | Establish permanent design ↔ code round trip |
| 22 | Human + routed agents | Route ongoing feature work |
| 23 | Human + routed agents | Maintain system and feed evidence back |

### Sources of truth

| Knowledge | Canonical source |
|---|---|
| Product behavior and UX decisions | Repository product documentation |
| Engineering architecture and business logic | Repository engineering documentation + production code |
| Stable visual system | Published Figma variables, components, and patterns |
| Production UI behavior | Production code |
| Figma component ↔ code component identity | Code Connect |
| Temporary explorations | Non-canonical until selected and productionized |
| Chat conversations | Never canonical |

---

# Stage 1 — Product Problem and Evidence

## Owner

**Human + ChatGPT**

## Purpose

Define the actual product problem before designing a solution.

The goal is not to produce UI ideas. The goal is to establish what is known, what is assumed, and what outcome matters.

## Context to load

Load only evidence relevant to the problem being defined:

- product concept;
- target user information;
- known customer evidence;
- business constraints;
- market constraints;
- existing-product evidence if applicable;
- technical constraints only when they materially limit the problem space.

Do not load Figma files, design-system details, or implementation code unless they are necessary to understand an existing product constraint.

## Actions

With ChatGPT:

1. Define the target user or user segment.
2. Define the user problem.
3. Define the desired user outcome.
4. Define the business outcome.
5. Identify constraints.
6. Separate evidence from assumptions.
7. Identify the highest-risk assumptions.
8. Define what success would mean.
9. Identify what is still unknown.

For a new product, create or update the relevant product documents.

Recommended outputs may include:

- `docs/product/vision.md`
- `docs/product/users.md`
- a problem-specific document when needed.

Do not create a large document merely to feel complete.

## Required output

A compact product problem definition containing:

- user;
- problem;
- desired outcome;
- business objective;
- constraints;
- known evidence;
- assumptions;
- unresolved risks.

## Human review gate

The human must confirm that the problem is worth solving and that the stated problem is not merely a proposed solution disguised as a requirement.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Product problem is clear enough to design behavior | **Stage 2 — UX Architecture and Product Behavior** |
| Critical user/business evidence is missing and the uncertainty cannot be responsibly reasoned through | Collect evidence, then return to **Stage 1** |
| The idea turns out to solve the wrong or low-value problem | Stop or redefine the problem in **Stage 1** |
| The product already exists and the task is a well-defined incremental feature | Skip the new-product sequence and enter **Stage 22 — Ongoing Feature Routing** |

---

# Stage 2 — UX Architecture and Product Behavior

## Owner

**Human + ChatGPT**

## Purpose

Define how the product should behave before deciding how it should look.

This stage should resolve as much UX uncertainty as possible in text because reasoning is cheaper than visual exploration.

## Context to load

Load:

- relevant product problem;
- relevant user evidence;
- business rules;
- only the technical constraints that materially affect UX;
- existing UX behavior if modifying an existing product.

Do not load full technical documentation by default.

Do not start by loading Figma.

## Actions

Define:

1. Entry points.
2. Primary user path.
3. Alternate paths.
4. Required information at each step.
5. Primary and secondary actions.
6. Navigation behavior.
7. State transitions.
8. Validation rules.
9. Loading states.
10. Empty states.
11. Error states.
12. Recovery and cancellation behavior.
13. Permissions/authentication implications when relevant.
14. Responsive interaction requirements.
15. Accessibility implications that materially affect interaction.
16. Open UX decisions.

When multiple UX models are plausible, ChatGPT should define explicit hypotheses.

For every serious hypothesis, describe:

- what user behavior it optimizes for;
- why it may work;
- what it sacrifices;
- assumptions behind it;
- risks;
- what would help choose between alternatives.

Do not generate alternatives merely to create variety.

## Decision gate: can reasoning choose a winner?

After discussing the alternatives, decide whether one option is clearly preferable **without visual or runtime comparison**.

If yes, choose it and record the decision.

If no, preserve only the strongest unresolved hypotheses for later materialization. Do not materialize obviously inferior options.

## Required output

Update the relevant product-flow documents, for example:

- `docs/product/flows/discovery.md`
- `docs/product/flows/tour-detail.md`
- `docs/product/flows/booking.md`

Each flow should state:

- user goal;
- entry conditions;
- sequence;
- important rules;
- required states;
- edge cases;
- unresolved hypotheses, if any.

## Human review gate

The human confirms that the UX specification represents the intended product behavior.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Product behavior is sufficiently defined; no unresolved visual/runtime UX hypothesis remains | **Stage 3 — Visual Direction** |
| Product behavior is defined, but 2–3 plausible UX hypotheses still require visual or runtime comparison | Record those hypotheses and continue to **Stage 3**; they will be materialized later in **Stage 5** |
| A product assumption became unclear while working on UX | Return to **Stage 1** |
| A technical limitation materially invalidates the intended UX | Clarify the limitation, update the UX in **Stage 2**, then continue |

---

# Stage 3 — Visual Direction

## Owner

**Human + ChatGPT**

## Purpose

Define the visual contract before building Figma foundations.

The output should guide visual decisions without pretending that the final design system is already known.

## Context to load

Load:

- product positioning;
- target users;
- approved UX architecture;
- brand constraints;
- selected visual references when useful.

Do not load the entire future implementation codebase.

## Actions

Define:

1. Product personality.
2. Visual hierarchy principles.
3. Typography direction.
4. Color roles and contrast principles.
5. Density.
6. Spacing philosophy.
7. Radius philosophy.
8. Elevation usage.
9. Photography or illustration principles.
10. Iconography principles.
11. Motion principles.
12. Responsive visual principles.
13. Accessibility-related visual constraints.
14. Explicit visual anti-patterns.

Prefer semantic guidance.

Good guidance:

> Photography is the primary emotional element. UI chrome should remain restrained. Primary actions must remain obvious on image-heavy surfaces.

Weak guidance:

> The product should feel beautiful, premium, modern, inspiring, and elegant.

Avoid specifying dozens of final tokens before the first real screen proves they are useful.

## Required output

Recommended files:

- `docs/design/principles.md`
- optionally `docs/design/foundations.md` for provisional semantic intentions.

These documents describe principles, not a duplicate of every future Figma variable.

## Human review gate

The human confirms that the visual direction is distinctive enough to guide work and constrained enough to avoid arbitrary styling.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Visual direction is sufficiently clear | **Stage 4 — Golden Slice Definition and Execution Route** |
| Visual direction is too vague or generic | Continue working in **Stage 3** |
| Product positioning changed while defining visual direction | Return to **Stage 1** or **Stage 2**, depending on what changed |
| A visual decision depends on seeing alternatives rather than reasoning alone | Record that open question and continue; UX alternatives are materialized in **Stage 5**, while open-ended visual exploration happens later through **Stage 9** or **Stage 14** |

---

# Stage 4 — Golden Slice Definition and Execution Route

## Owner

**Human + ChatGPT**

## Purpose

Define the smallest complete user journey that is substantial enough to test the product, UX, visual system, and implementation architecture together.

This is the final primary ChatGPT stage before construction begins.

## Context to load

Load:

- approved product problem;
- approved UX flows;
- visual direction;
- highest-risk assumptions;
- known technical constraints.

## Actions

### 1. Select the golden slice

Choose a journey that includes, where relevant:

- meaningful entry/discovery;
- primary product content;
- the core action;
- relevant business logic;
- success state;
- important failure or empty states;
- responsive implications.

Avoid selecting:

- only a marketing landing page;
- a trivial happy-path mockup;
- the whole product.

### 2. Define scope boundaries

Explicitly list:

- screens/states inside the slice;
- screens/states outside the slice;
- backend/business behavior required;
- temporary simplifications allowed.

### 3. Define acceptance criteria

State what must be true for the slice to be considered useful.

### 4. Choose the evaluation route

Decide whether the slice is primarily:

#### Figma-first

Use when the key uncertainty is:

- information hierarchy;
- content structure;
- visual composition;
- conventional forms/navigation;
- relatively static interaction.

#### Runtime-first

Use when the key experience depends on:

- map behavior;
- drag interactions;
- gestures;
- scrolling dynamics;
- animation;
- real-time data;
- complex filtering;
- keyboard-heavy interaction;
- other behavior that cannot be judged well from static frames.

### 5. Preserve unresolved hypotheses

If Stage 2 left 2–3 serious UX hypotheses unresolved, record:

- what differs between them;
- what must stay identical for fair comparison;
- whether they should be compared in Figma or as functional prototypes.

## Required output

A golden-slice specification containing:

- user goal;
- scope;
- required states;
- acceptance criteria;
- Figma-first or runtime-first route;
- unresolved hypotheses to compare later;
- explicit out-of-scope items.

## Human review gate

The human confirms that the slice is:

- small enough to finish quickly;
- large enough to expose real product/system problems.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Golden slice is defined and unresolved UX hypotheses remain | **Stage 5 — Materialize Remaining UX Alternatives** |
| Golden slice is defined and no unresolved UX hypotheses remain | **Stage 7 — Provisional Figma Foundations** |
| Slice is too large | Reduce scope in **Stage 4** |
| Slice is too trivial to expose meaningful system/UX risk | Expand or replace it in **Stage 4** |
| UX architecture is still too unresolved to define a slice | Return to **Stage 2** |
| Product purpose itself became unclear | Return to **Stage 1** |

---

# Stage 5 — Materialize Remaining UX Alternatives (Conditional)

## Owner

**Codex**

## Trigger

Use this stage only when Stage 2 deliberately preserved a small set of serious UX hypotheses that could not be selected confidently through reasoning alone.

If no such hypotheses remain, skip this stage and go directly to **Stage 7 — Provisional Figma Foundations**.

## Purpose

Produce comparable evidence for an unresolved UX decision **before** building the provisional design system around one hypothesis.

Codex is not being asked to invent arbitrary alternatives. It is materializing hypotheses already defined in Stage 2.

## Context to load

Load only:

- the recorded UX hypotheses;
- comparison criteria;
- the golden-slice scope from Stage 4;
- visual principles only to the degree needed to avoid misleading comparisons.

Do not load a full design system because it does not exist yet.

Do not polish the alternatives beyond what is necessary to judge the UX difference.

## Choose the comparison medium

### Static/Figma comparison

Use Codex → Figma MCP when the unresolved decision mainly concerns:

- information hierarchy;
- layout structure;
- content density;
- list vs. grid;
- search placement;
- conventional navigation;
- map/list composition that can be judged statically.

Keep constant where possible:

- content;
- rough visual language;
- viewport;
- information density;
- labels.

Change only the variable under evaluation.

### Runtime comparison

Use Codex to build small functional prototypes when the unresolved decision depends on:

- gestures;
- dragging;
- animation;
- scrolling;
- dynamic map behavior;
- real-time feedback;
- keyboard interaction;
- complex filters;
- other interaction that static frames cannot prove.

The prototype may be deliberately rough. It is evidence, not production code.

## Required output

A small set of directly comparable alternatives, each tied to a hypothesis from Stage 2.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Comparable alternatives are ready | **Stage 6 — Human UX Selection** |
| Hypotheses are too vague to materialize fairly | Return to **Stage 2** |
| All alternatives expose the same deeper product problem | Return to **Stage 1** or **Stage 2** |
| The remaining difference is primarily visual style, not UX behavior | Do not keep expanding this comparison; proceed to **Stage 6** to choose the UX structure, then handle visual exploration later in **Stage 9** or **Stage 14** |
| No visual/runtime comparison was actually necessary | Record the decision and proceed to **Stage 7** |

---

# Stage 6 — Human UX Selection

## Owner

**Human**

## Purpose

Choose between the UX alternatives created in Stage 5 before provisional foundations and components begin constraining the design.

## Review criteria

Evaluate the uncertainty that justified the comparison.

Relevant criteria may include:

- user comprehension;
- task efficiency;
- discoverability;
- information hierarchy;
- cognitive load;
- product fit;
- responsive implications;
- behavioral clarity;
- implementation risk only when it materially affects the experience.

Do not choose based on visual polish when the experiment is about interaction structure.

## Actions

1. Select one hypothesis when there is a clear winner.
2. Record the decision and why it won.
3. Mark rejected alternatives as non-canonical.
4. Update the relevant UX-flow document if the selected behavior differs from the earlier written hypothesis.

## Next step by outcome

| Outcome | Next step |
|---|---|
| One UX hypothesis is selected and existing visual principles still fit | **Stage 7 — Provisional Figma Foundations** |
| Selected UX materially changes the visual assumptions defined in Stage 3 | Return to **Stage 3**, update the visual direction, then continue through **Stage 4** |
| None is satisfactory because the UX model is wrong | Return to **Stage 2** |
| More behavioral evidence is needed | Return to **Stage 5** and use a better runtime comparison |
| Comparison reveals the product problem was framed incorrectly | Return to **Stage 1** |
| UX is selected but visual treatment is still uncertain | Proceed to **Stage 7**; visual uncertainty will be reviewed explicitly in **Stage 8** and can route to **Stage 9** |

---

# Stage 7 — Provisional Figma Foundations

## Owner

**Codex → Figma MCP**

## Purpose

Create only the visual primitives required to construct and evaluate the selected golden slice.

These foundations are provisional. They are not yet Design System v1.

## Context to load

Codex should load only:

- `docs/design/principles.md`;
- the selected UX direction;
- golden-slice specification;
- the relevant Figma file;
- any existing library that must be reused.

Do not load the entire PRD.

## Actions

Create only foundations that the golden slice actually needs, such as:

- semantic color variables;
- essential typography styles;
- spacing scale;
- radius scale;
- basic layout/grid rules;
- required responsive modes.

Use semantic naming.

Prefer a small set with obvious intent.

Avoid:

- speculative token families;
- complete dark mode without a requirement;
- dozens of unused shades;
- future-facing tokens with no current consumer;
- arbitrary one-off values when a semantic token is appropriate.

Make the Figma changes in a bounded operation.

After creating foundations, stop.

Do not automatically continue into components.

## Required output

A minimal set of working Figma foundations sufficient to begin building the golden slice.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Foundations were created successfully | **Stage 8 — Human Review of Foundations** |
| Existing library already covers the required foundations | Do not duplicate it; proceed to **Stage 8** |
| A required foundation conflicts with an existing canonical library | Stop construction and resolve the conflict in **Stage 8** |
| Codex discovers that the visual principles are too ambiguous to produce coherent foundations | Return to **Stage 3** |

---

# Stage 8 — Human Review of Foundations

## Owner

**Human**

## Purpose

Inspect the first system-level visual artifact before additional work compounds mistakes.

This review is mandatory.

## Review criteria

Evaluate:

- visual direction;
- semantic naming;
- typography hierarchy;
- color roles;
- contrast;
- spacing density;
- radius/elevation consistency;
- simplicity;
- obvious unnecessary complexity;
- obvious missing primitives.

The goal is not to perfect the system.

The goal is to determine whether the foundations are a good working basis for the golden slice.

## Classify issues

### A. Mechanical/systemic issue

Examples:

- wrong variable names;
- too many token levels;
- inconsistent token usage;
- incorrect semantic mapping;
- unnecessary primitives.

These should be corrected by Codex.

### B. Open visual-direction issue

Examples:

- the system feels generic;
- hierarchy has no clear character;
- typography direction is weak;
- image/UI balance is unresolved;
- tokens alone are insufficient to judge the intended visual character.

These may justify Figma Agent exploration.

### C. Fundamental product/brand mismatch

The foundations reveal that the earlier visual direction is wrong.

This is not a token-tuning problem.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Foundations are good enough for provisional component work | **Stage 10 — Provisional Core Components** |
| Mechanical/systemic corrections are needed | Return to **Stage 7** with precise corrections |
| Open-ended visual exploration is genuinely needed | **Stage 9 — Figma Agent Visual Calibration** |
| The underlying visual direction is wrong | Return to **Stage 3** |
| The visual issue exposes a UX/product problem | Return to **Stage 2** or **Stage 1**, depending on the issue |

---

# Stage 9 — Figma Agent Visual Calibration (Conditional)

## Owner

**Figma Agent + Human**

## Trigger

Enter this stage only from a human review when the remaining problem is genuinely visual and open-ended.

Do not enter merely because tokens or component structure need deterministic correction.

## Purpose

Explore a small visual question before the provisional system becomes more expensive to change.

This stage may be used for:

- typography calibration;
- photography/UI relationship;
- visual hierarchy;
- density;
- small style-calibration surfaces;
- component styling direction when the component behavior is already understood.

It should not be used to rewrite product behavior.

## Context to provide

Provide only:

- the exact relevant Figma frame, calibration surface, or small selection;
- connected library context if available;
- a short visual brief;
- what must remain unchanged;
- what may be explored.

Do not attach the full PRD.

Do not ask the Agent to invent product features.

## Actions

Ask for a small number of meaningfully different visual directions.

The human selects a direction.

The selected output remains exploratory until Codex normalizes it into the provisional system.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Exploration identifies a better foundation-level direction | Return to **Stage 7** so Codex can normalize it into variables/styles |
| Exploration identifies a component-level treatment while foundations remain valid | Proceed to **Stage 10 — Provisional Core Components** carrying the selected treatment as guidance |
| Exploration shows the original foundations were already adequate | Proceed to **Stage 10** |
| None of the explorations are satisfactory because the visual brief is wrong | Return to **Stage 3** |
| Exploration reveals a product/UX issue rather than a visual issue | Return to **Stage 2** |

---

# Stage 10 — Provisional Core Components

## Owner

**Codex → Figma MCP**

## Purpose

Create the minimum reusable components needed to build the golden slice.

Do not build a complete theoretical design system.

## Context to load

Load:

- approved provisional foundations;
- selected UX direction;
- golden-slice specification;
- relevant existing Figma library.

## Search-before-create rule

For every required component:

1. Search the existing Figma library.
2. Reuse a suitable component if one exists.
3. Extend an existing component when the requirement represents a legitimate variant.
4. Create a new component only when the current system cannot represent the need cleanly.

## Actions

For each new or extended component:

- use semantic variables;
- use Auto Layout;
- use meaningful layer names;
- define only required variants;
- include required interactive states;
- define responsive behavior when the golden slice requires it;
- avoid speculative size/variant matrices.

After creating the provisional component set, stop.

## Required output

A small component set sufficient to assemble the golden slice.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Required provisional components are available | **Stage 11 — Human Review of Components** |
| Existing library already contains suitable components | Reuse them and proceed to **Stage 11** |
| A component requirement exposes a missing UX decision | Return to **Stage 2** |
| A component cannot be expressed cleanly because foundations are wrong | Return to **Stage 7** |
| Component work reveals that visual treatment is still genuinely open | Proceed to **Stage 11** first; the human decides whether to route to **Stage 9** |

---

# Stage 11 — Human Review of Components

## Owner

**Human**

## Purpose

Prevent provisional components from becoming accidental permanent architecture.

## Review criteria

Check:

- whether components are truly reusable;
- whether variants correspond to real product needs;
- whether states are complete enough for the slice;
- whether component boundaries make sense;
- whether visual hierarchy matches the intended product;
- whether the component set is too broad;
- whether any components duplicate existing patterns.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Components are sufficient and coherent | **Stage 12 — Golden Slice Construction** |
| Mechanical/systemic component fixes are needed | Return to **Stage 10** |
| Component styling needs open-ended visual exploration | Go to **Stage 9**; after selection, return to **Stage 10** for normalization |
| A component requirement exposes a UX/product problem | Return to **Stage 2** or **Stage 1** |
| The component set has become unnecessarily broad | Return to **Stage 10** and remove speculative abstractions |

---

# Stage 12 — Golden Slice Construction

## Owner

**Codex**

## Purpose

Construct one coherent end-to-end golden slice using the approved UX direction and provisional system.

## Context to load

Load only:

- golden-slice specification;
- selected UX direction;
- relevant design principles;
- current Figma foundations/components;
- relevant implementation constraints.

## Route A — Figma-first golden slice

Use when Stage 4 selected Figma-first.

Codex should:

1. Inspect the current Figma structure.
2. Reuse existing components.
3. Search before creating new components.
4. Build the required screens/states.
5. Use Auto Layout.
6. Use semantic variables.
7. Preserve approved UX behavior.
8. Record system gaps discovered while constructing the slice.

Do not silently change product behavior.

## Route B — Runtime-first golden slice

Use when Stage 4 selected runtime-first.

Codex should:

1. Build the smallest functional prototype that expresses the approved interaction.
2. Verify the core behavior in the browser.
3. Avoid unnecessary production architecture if the prototype is exploratory.
4. Once the behavior is credible, capture/import the relevant runtime UI into Figma when useful.
5. Normalize the captured design enough that it can be reviewed as a coherent visual artifact.
6. Preserve the distinction between captured exploratory layers and stable design-system components.

Runtime-first does not mean “skip design.” It means interaction evidence comes before visual finalization.

## Required output

A reviewable end-to-end golden slice in the appropriate medium, with a Figma representation available before final design stabilization.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Golden slice is coherent and reviewable | **Stage 13 — Human Review of the Golden Slice** |
| Construction reveals a missing UX decision | Return to **Stage 2** |
| Construction reveals foundation problems | Return to **Stage 7** |
| Construction reveals component-system problems | Return to **Stage 10** |
| Runtime-first construction reveals the interaction model itself is wrong | Return to **Stage 2** |
| Codex can build the slice but visual direction is clearly underdefined | Proceed to **Stage 13**; the human decides whether open exploration is needed |

---

# Stage 13 — Human Review of the Golden Slice

## Owner

**Human**

## Purpose

Evaluate the first complete product/design artifact before committing to system stabilization or production implementation.

This is a mandatory review gate.

## Review dimensions

### Product

- Does the journey solve the intended user problem?
- Is anything important missing?
- Is anything unnecessary?

### UX

- Is the sequence understandable?
- Are primary actions obvious?
- Are states/recovery paths coherent?
- Are responsive implications credible?

### Visual

- Is hierarchy strong?
- Is the product distinctive enough?
- Does the visual language support the product positioning?
- Does it feel generic or overly derivative?
- Are density and content rhythm appropriate?

### System

- Are components being reused correctly?
- Are foundations holding up?
- Are new patterns emerging that deserve system treatment later?

## Issue classification

Classify every important issue as one of:

1. product problem;
2. UX problem;
3. visual open question;
4. mechanical/system problem;
5. no blocking issue.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Slice is product/UX-correct and visually strong enough | **Stage 15 — Productionize the Selected Design** |
| Product problem found | Return to **Stage 1** |
| UX problem found | Return to **Stage 2** |
| Visual direction itself is wrong | Return to **Stage 3** |
| Visual solution is correct in principle but open-ended exploration could materially improve it | **Stage 14 — Figma Agent Golden-Slice Exploration** |
| Mechanical Figma/system issues only | Return to **Stage 7** or **Stage 10**, depending on scope, then rebuild affected parts of **Stage 12** |

---

# Stage 14 — Figma Agent Golden-Slice Exploration (Conditional)

## Owner

**Figma Agent + Human**

## Trigger

Enter only when Stage 13 confirms that:

- product behavior is correct;
- UX structure is correct;
- the remaining uncertainty is genuinely visual and open-ended.

## Purpose

Explore stronger visual expressions without reopening solved product decisions.

## Context to provide

Provide only:

- exact relevant frame(s);
- connected design library;
- short brief;
- elements that must remain unchanged;
- visual dimension that may change.

Example constraints:

- preserve information architecture;
- preserve booking sequence;
- preserve component semantics;
- do not add product features;
- explore photography/content composition and visual hierarchy.

Use a fresh Figma Agent conversation for a materially new exploration task.

## Actions

Generate a small number of meaningfully different directions.

The human selects one.

Do not treat the raw Agent output as production-ready system design.

## Next step by outcome

| Outcome | Next step |
|---|---|
| A stronger visual direction is selected | **Stage 15 — Productionize the Selected Design** |
| Exploration confirms the current design is already preferable | **Stage 15** |
| Exploration reveals that the underlying visual principles are wrong | Return to **Stage 3** |
| Exploration reveals a UX issue | Return to **Stage 2** |
| None of the directions are useful and there is no clear next hypothesis | Return to **Stage 13** and reconsider whether further exploration is worth the cost |

---

# Stage 15 — Productionize the Selected Design

## Owner

**Codex → Figma MCP**

## Purpose

Convert the approved golden slice into clean, systematic Figma structure before validation and design-system stabilization.

## Actions

Codex should:

- replace exploratory one-offs with existing components where appropriate;
- normalize variable usage;
- use Auto Layout consistently;
- fix semantic naming;
- remove accidental duplication;
- create justified reusable components only after search-before-create;
- ensure required states exist;
- make responsive behavior explicit;
- add concise annotations only when behavior cannot be inferred;
- preserve intentional visual decisions from the selected exploration.

Do not “clean up” the design by erasing intentional differentiation.

## Required output

A production-quality golden-slice design that is both visually approved and structurally useful for implementation.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Design is clean, systematic, and review-ready | **Stage 16 — Golden Slice Validation** |
| Cleanup reveals that a selected visual treatment cannot be represented cleanly by the current foundations | Return to **Stage 7** |
| Cleanup reveals that a reusable component model is wrong | Return to **Stage 10** |
| Productionization accidentally changes product/UX behavior | Restore the approved behavior or return to **Stage 2** if a new decision is required |

---

# Stage 16 — Golden Slice Validation

## Owner

**Human + real users when feasible**

**ChatGPT may synthesize evidence but does not substitute for user evidence.**

## Purpose

Validate the most important assumptions before the provisional design system becomes stable and before large-scale implementation expands.

## Validation methods

Use the cheapest method that produces credible evidence:

- clickable Figma prototype;
- functional runtime prototype;
- usability sessions;
- customer conversations;
- internal dogfooding;
- existing analytics;
- session recordings;
- observed task failures.

AI critique may help identify blind spots.

AI critique is not equivalent to user validation.

## Actions

Record:

- validated assumptions;
- invalidated assumptions;
- unresolved risks;
- observed confusion;
- behavior requiring change.

Update canonical product/UX documentation when a decision changes.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Core assumptions are sufficiently validated; only minor polish remains | **Stage 17 — Stabilize the Design System** |
| Product problem or value assumption is invalidated | Return to **Stage 1** |
| Interaction/UX assumption is invalidated | Return to **Stage 2** |
| Visual expression is the main problem while UX remains valid | Return to **Stage 13**, which may route to **Stage 14** |
| More validation is required but no redesign is justified yet | Continue **Stage 16** with better evidence |
| Runtime prototype exposes a technical constraint that changes UX | Return to **Stage 2** with the constraint made explicit |

---

# Stage 17 — Stabilize the Design System

## Owner

**Codex + Human review in Figma**

## Purpose

Promote successful provisional patterns into Design System v1.

The system should now reflect real product usage rather than theoretical completeness.

## Actions

Review every provisional foundation/component introduced so far.

For each item, decide:

- keep;
- simplify;
- merge;
- rename;
- generalize;
- delete.

Stabilize only recurring or durable patterns.

Typical areas:

- semantic color variables;
- typography;
- spacing;
- radii;
- core components;
- required variants;
- responsive rules;
- recurring interaction patterns.

Do not generalize one-off compositions unless reuse is genuinely expected.

## Required output

A stable Design System v1 sufficient for production implementation and subsequent feature development.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Design System v1 is coherent and supports the approved slice | **Stage 18 — Production Implementation** |
| Foundation-level problems remain | Return to **Stage 7**, then re-review in **Stage 8** |
| Component architecture remains wrong | Return to **Stage 10**, then re-review in **Stage 11** |
| Stabilization exposes a product/UX issue rather than a system issue | Return to **Stage 2** |

---

# Stage 18 — Production Implementation

## Owner

**Codex**

## Purpose

Implement the approved golden slice in the real production architecture.

## Context to load

Codex should load:

- relevant product flow;
- exact approved Figma nodes;
- relevant code area;
- architecture constraints that affect the work;
- existing component library.

Do not automatically reload all product/design documents if the task can be solved with smaller context.

## Search-before-create rule

Before creating a reusable code abstraction:

1. Search the codebase.
2. Inspect existing UI primitives.
3. Inspect analogous patterns.
4. Reuse or extend where appropriate.
5. Create only when necessary.

Prefer a little local duplication over a premature wrong abstraction.

## Actions

Implement incrementally.

Do not implement unrelated screens simply because they exist in Figma.

Preserve the approved states and behavior.

## Required output

Running production implementation of the golden slice.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Implementation is complete enough to verify | **Stage 19 — Runtime Verification** |
| A technical constraint makes the approved UX infeasible or materially worse | Return to **Stage 2** with the constraint |
| A missing reusable Figma/system component is discovered | Return to **Stage 10** or **Stage 17**, depending on whether the system is still provisional or already stabilized |
| The problem is purely local implementation work | Resolve it within **Stage 18** rather than reopening product/design stages |

---

# Stage 19 — Runtime Verification

## Owner

**Codex**

## Purpose

Require the implementation agent to verify its own work before declaring completion.

Writing code is not completion.

## Verification checklist

Where applicable:

1. Run relevant automated tests.
2. Run the application.
3. Exercise the primary user path.
4. Verify desktop rendering.
5. Verify mobile rendering.
6. Verify responsive transitions.
7. Compare runtime output against approved Figma.
8. Verify loading states.
9. Verify empty states.
10. Verify error states.
11. Verify disabled states.
12. Check interaction behavior.
13. Perform basic keyboard/accessibility checks.
14. Inspect console/runtime errors.
15. Fix discovered defects.
16. Re-run the affected checks.

## Distinguish defect types

A failed check can reveal:

- implementation defect;
- design defect;
- UX defect;
- product defect;
- system drift.

Do not classify everything as a coding bug.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Functional and visual acceptance criteria pass | **Stage 20 — Code Connect** |
| Implementation defect | Return to **Stage 18**, fix, then repeat **Stage 19** |
| Runtime exposes a UX problem | Return to **Stage 2** |
| Runtime exposes a visual/layout problem without changing UX | Return to **Stage 13** or **Stage 15**, depending on whether exploration is needed |
| Runtime exposes a design-system problem | Return to **Stage 17** |
| The approved static design cannot represent the true interaction well | Use the runtime result as evidence, update the design through **Stage 13–15**, then re-implement/verify |

---

# Stage 20 — Code Connect

## Owner

**Codex + Figma Code Connect**

## Purpose

Create the semantic bridge between stable Figma components and real production components.

Code Connect is not automatic two-way synchronization.

It tells agents and developers which Figma component corresponds to which production implementation and how properties map to props.

## Timing

For a greenfield product, establish mappings after the first real production components exist.

For an existing codebase, connect important components before substantial new feature work when possible.

## Preconditions

A mapping should have:

- a published Figma component;
- a real production code component;
- a stable enough component contract;
- understood Figma property ↔ code prop correspondence.

## Actions

Start with high-value recurring components.

Map:

- Figma component;
- code component;
- imports;
- properties/props;
- meaningful variants;
- usage examples;
- component-specific implementation guidance when useful.

Do not connect every component merely for completeness.

## Required output

Code Connect mappings for the core production component set.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Core mappings are correct and published | **Stage 21 — Establish the Design ↔ Code Round Trip** |
| Figma component and code component represent materially different abstractions | Return to **Stage 17** or **Stage 18** and reconcile before mapping |
| Component is still too unstable to connect | Defer that mapping; connect the stable core set and proceed to **Stage 21** |
| Mapping reveals duplicate or conflicting production components | Resolve the code abstraction in **Stage 18**, then return to **Stage 20** |

---

# Stage 21 — Establish the Design ↔ Code Round Trip

## Owner

**Codex + Human + Figma MCP**

## Purpose

End the idea of a one-way design handoff.

From this stage onward, Figma and runtime implementation continuously inform each other.

## Figma → code

Use when:

- implementing a new approved screen;
- applying approved visual changes;
- adding states;
- modifying a flow;
- reusing connected components.

Prefer exact Figma node links over whole pages.

## Code → Figma

Use when:

- runtime implementation evolved beyond the static design;
- the interaction was easier to build than describe;
- a state emerged during implementation;
- comparing real working variants;
- reviewing actual browser output in the design environment.

When runtime UI is captured into Figma:

- treat captured layers as editable evidence;
- do not assume they automatically belong to the design system;
- normalize durable results using existing components and variables.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Initial product slice is shipped and the round trip works | **Stage 22 — Ongoing Feature Routing** |
| Design/code mismatch is discovered | Route to **Stage 17**, **Stage 18**, or **Stage 20** depending on whether the problem is design-system structure, code implementation, or component mapping |
| Product/UX behavior changed during implementation | Return to **Stage 2** before treating the change as canonical |
| New real-user evidence appears | Record it and route through **Stage 23 — Maintenance and Evidence Loop** |

---

# Stage 22 — Ongoing Feature Routing

## Owner

**Human, with ChatGPT/Codex/Figma Agent selected by the decision below**

## Purpose

Use the smallest necessary loop for each subsequent feature.

Do not automatically repeat the full new-product process.

## Step 1 — Check product ambiguity

Ask:

**Is the user problem and desired outcome for this feature clear?**

If no, return to **Stage 1**.

If yes, continue.

## Step 2 — Check UX ambiguity

Ask:

**Is the required product behavior and interaction model clear?**

If no, return to **Stage 2**.

If yes, continue.

## Step 3 — Check whether visual comparison is required for UX

Ask:

**Can the remaining UX decision be made confidently without seeing or running alternatives?**

If no:

- define a small set of hypotheses;
- use **Stage 5** to materialize them;
- use **Stage 6** to select one.

If yes, continue.

## Step 4 — Check interaction medium

Ask:

**Does the feature depend heavily on runtime behavior that static Figma cannot evaluate well?**

If yes:

- use the runtime branch in **Stage 5** for unresolved alternatives, or the runtime-first route in **Stage 12** for the selected design.

If no, use Figma-first work.

## Step 5 — Build the selected design

Use **Stage 12** to construct the feature using the stable design system.

For a normal post-golden-slice feature, this is usually much smaller than the original golden slice.

## Step 6 — Human review

Use **Stage 13**.

If the design is system-correct but visually open-ended, route to **Stage 14**.

## Step 7 — Productionize

Use **Stage 15**.

For mature stable patterns, this stage may be a very small cleanup pass.

## Step 8 — Implement

Use **Stage 18**.

## Step 9 — Verify

Use **Stage 19**.

## Step 10 — Maintain component mapping

If new stable reusable components were added, update **Stage 20** mappings.

## Step 11 — Continue the round trip

Return to **Stage 21**.

## Next step by outcome

| Outcome | Next step |
|---|---|
| Feature ships successfully | **Stage 23 — Maintenance and Evidence Loop**, then return here for the next feature |
| Product problem is unclear | **Stage 1** |
| UX behavior is unclear | **Stage 2** |
| Visual identity itself needs to change across the product | **Stage 3** |
| Known UX alternatives require evidence | **Stage 5** |
| UX is clear and design can be constructed directly | **Stage 12** |
| Open visual exploration is needed after review | **Stage 14** |
| Implementation/runtime reveals a deeper issue | Route according to **Stage 19** |

---

# Stage 23 — Maintenance and Evidence Loop

## Owner

**Human + Codex + ChatGPT when product reasoning is required**

## Purpose

Prevent entropy and feed real-world learning back into the product.

AI should be used not only to generate new work, but also to maintain system coherence.

## Evidence loop

Collect meaningful evidence such as:

- product analytics;
- conversion behavior;
- session recordings;
- usability sessions;
- interviews;
- support requests;
- repeated failed tasks;
- qualitative feedback.

Distinguish:

- implementation defects;
- usability issues;
- product assumptions;
- visual issues;
- business-rule issues.

When evidence changes a decision, update the canonical document.

## Maintenance loop

Periodically inspect:

### Figma

- unused variables;
- arbitrary overrides;
- deprecated components;
- detached instances;
- duplicate components;
- inconsistent naming.

### Code

- duplicate primitives;
- arbitrary token values;
- obsolete components;
- unused abstractions;
- drift from stable design tokens;
- repeated work that now deserves abstraction.

### Design ↔ code

- stale Code Connect mappings;
- Figma variables vs. code token drift;
- component API drift;
- missing states on one side;
- runtime changes not represented in Figma.

### Documentation

- stale product decisions;
- duplicated knowledge;
- docs that no longer reflect reality;
- unnecessary documentation that can be removed.

## Automation policy

Prefer deterministic skills, scripts, or low-cost automation for recurring maintenance tasks.

Do not repeatedly spend open-ended Figma Agent credits on a task that can be made deterministic.

## Next step by outcome

| Outcome | Next step |
|---|---|
| No meaningful product change; maintenance is clean | Return to **Stage 22** for the next feature |
| New evidence changes the product problem/value proposition | **Stage 1** |
| New evidence changes product behavior/UX | **Stage 2** |
| New evidence changes product-wide visual direction | **Stage 3** |
| Design-system drift is found | **Stage 17** |
| Code implementation drift/technical debt blocks product work | **Stage 18** and **Stage 19** |
| Code Connect mappings are stale | **Stage 20** |
| Design and code disagree but neither side is obviously canonical | Use **Stage 21** to reconcile deliberately rather than silently overwriting one side |

---

# Reference A — Agent Roles

## ChatGPT

Use primarily for:

- product problem framing;
- UX reasoning;
- trade-off analysis;
- hypothesis generation;
- requirement clarification;
- edge-case discovery;
- synthesis of user evidence;
- revising product decisions when evidence changes.

ChatGPT should generally finish its initial new-product work by Stage 4.

After that it re-enters only when a loop explicitly returns to Stage 1, 2, or 3.

## Codex

Use primarily for:

- repository-aware execution;
- progressive context discovery;
- Figma construction through MCP;
- rendering already-defined UX alternatives;
- functional prototypes;
- design-system normalization;
- implementation;
- search-before-create;
- test execution;
- runtime verification;
- Code Connect;
- design ↔ code synchronization;
- deterministic maintenance.

## Figma Agent

Use primarily for:

- genuinely open-ended visual exploration;
- visual composition;
- visual differentiation;
- hierarchy refinement;
- remixing an approved UX;
- design critique where the desired solution is not already specified.

Do not use it by default for:

- creating tokens;
- mechanical variable work;
- known UX alternatives;
- repetitive component construction;
- deterministic cleanup;
- tasks Codex can perform from explicit requirements.

## Human

The human owns:

- product judgment;
- product taste;
- design taste;
- selection between materially different directions;
- acceptance of evidence;
- deciding when an abstraction deserves to become part of the system;
- deciding when further exploration is worth its cost.

---

# Reference B — Context Loading Policy

## Root `AGENTS.md`

Use `AGENTS.md` as a routing layer, not a knowledge dump.

Example responsibilities:

```text
Product:
→ docs/product/README.md

Engineering:
→ docs/engineering/README.md

Design:
→ docs/design/README.md

Context rule:
Read the relevant domain index first.
Follow only links required by the current task.
Do not load unrelated flows or documents.
```

## Recommended repository structure

```text
docs/
  product/
    README.md
    vision.md
    users.md
    flows/
      discovery.md
      tour-detail.md
      booking.md

  engineering/
    README.md
    architecture.md
    data-model.md
    api.md

  design/
    README.md
    principles.md
    foundations.md
    patterns/
      discovery.md
      forms.md
      booking.md
```

## Context loading sequence

Before executing a task:

1. Classify the task.
2. Read the relevant domain index.
3. Identify the minimum relevant documents.
4. Search inside large files before broad reads.
5. Load exact Figma nodes rather than full pages when possible.
6. Search relevant code areas before creating abstractions.
7. Expand context only when a discovered dependency requires it.

If a section of a large Markdown file is referenced, locate it first and read only the relevant range plus necessary adjacent context.

---

# Reference C — Search-Before-Create Policy

Before introducing a reusable abstraction:

1. Search the codebase.
2. Search the connected Figma library when relevant.
3. Inspect analogous patterns.
4. Reuse a suitable abstraction.
5. Extend an existing abstraction when the new requirement is a legitimate variant.
6. Create a new abstraction only when the existing system cannot represent the requirement cleanly.

This applies to:

- UI components;
- tokens;
- variables;
- backend services;
- utilities;
- design patterns;
- documentation;
- agent skills.

The default is not “create.”

The default is “find out whether the concept already exists.”

---

# Reference D — Task Prompt Contract

A production agent task should normally include five blocks.

## 1. Goal

State the required outcome.

## 2. Context

Reference only the exact files, Figma nodes, or code areas that matter.

## 3. Constraints

State:

- what must remain unchanged;
- what must be reused;
- architecture/design constraints;
- product behavior that is already decided.

## 4. Scope

State what is in scope and explicitly out of scope.

## 5. Done when

Define objective completion conditions.

Example:

```text
Goal:
Implement the Tour Detail screen.

Product:
docs/product/flows/tour-detail.md

Design:
<exact Figma node URL>

Reuse:
existing UI primitives
Code Connect mappings
existing design tokens

Constraints:
do not introduce a new design-system primitive if an existing one can represent the design
do not redesign the booking flow
preserve loading, unavailable, and error states

Scope:
Tour Detail only
do not implement checkout

Done when:
the screen matches the approved design
desktop and mobile are verified
required states work
affected tests pass
no obvious runtime/console errors remain
```

---

# Reference E — Agent Stop Rules

Agents should stop and surface a decision when:

- a missing product decision materially changes the solution;
- two options have different product implications;
- a new reusable abstraction would materially change system architecture;
- a technical constraint invalidates approved UX;
- verification exposes a product assumption rather than a local implementation defect;
- destructive migration becomes necessary;
- the requested design cannot be represented without changing the stable design system.

Agents should not stop merely because:

- an existing pattern needs to be searched for;
- local implementation details require reasoning;
- tests need fixing;
- visual differences can be corrected within approved design;
- minor refactoring is required to complete the task.

---

# Reference F — Design-System Expansion Rule

Create a new stable design-system component only when at least one of the following is true:

- the pattern already repeats;
- strong evidence indicates it will repeat;
- consistency is important enough to justify abstraction;
- the pattern carries substantial behavior;
- it maps cleanly to a reusable production component.

Do not create a design-system component simply because an element can technically be made into one.

The same principle applies to code abstractions.

Prefer a small amount of temporary duplication over a premature wrong abstraction.

---

# Final Operating Principle

At every point, choose the cheapest medium that can produce credible evidence.

Use reasoning before visualization.

Use visualization before production implementation when the question is visual.

Use runtime prototypes before static design when the question is fundamentally interactive.

Use Figma Agent only when the uncertainty is genuinely open-ended and visual.

Use Codex to turn selected decisions into systematic design and production behavior.

Use real product evidence to challenge earlier assumptions.

Do not optimize for maximum agent activity.

Optimize for:

**product quality × learning speed × execution reliability**

while minimizing:

**repeated context + token usage + AI-credit usage + system drift + unnecessary rework**.
