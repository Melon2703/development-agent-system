# Project Handoff — Agent-Native Product Development System

## 1. Background

I am a former software developer and product manager building my own products as a solo builder.

My primary tools are:

- ChatGPT for product strategy, product requirements, UX reasoning, technical specification, and visual direction.
- Codex for business logic, repository-aware execution, Figma construction through MCP, frontend implementation, and runtime verification.
- Figma for visual design, design systems, components, and exploration.
- Figma Agent for selective, open-ended visual exploration and refinement.
- Figma MCP for structured design-to-agent and agent-to-design interaction.
- Code Connect for mapping Figma components to their production code implementations.

I want to establish a reusable, agent-native product development system that can be applied across multiple independent product projects.

This system is not specific to any particular product or technology stack.

## 2. Primary objective

Design and implement a modular, agent-operable product development workflow optimized for:

- Product and design quality.
- Token and AI-credit efficiency.
- Minimal repeated context processing.
- Progressive disclosure of knowledge.
- Explicit human decision gates.
- Safe parallel execution.
- Minimal unnecessary rework.
- Minimal design/code drift.
- Reliable verification.
- Low operational overhead for a solo builder.

The workflow must be practical for agents to execute, rather than merely being a conceptual description of product development.

## 3. Current state

A detailed workflow has already been developed through extensive product, design, and engineering discussions, supported by research into practices from OpenAI, Figma, Anthropic, Linear, and Vercel.

The current baseline is:

`agent_native_product_development_workflow.md`

Locate this file in the project folder and inspect it before making changes.

It contains the previously established workflow stages, their responsibilities, actions, review gates, and routing conditions.

However, it is currently structured as one large master document.

The next task is to transform this monolithic workflow into a modular, dependency-aware execution system.

The latest architectural decisions in this handoff supersede conflicting assumptions in the baseline document.

Do not restart product-development methodology research from scratch.

## 4. Accepted operating principles

Preserve the following decisions.

### 4.1 Tool responsibilities

ChatGPT is the primary product and UX reasoning environment.

Codex is the default execution agent for structured design work, system construction, known design alternatives, implementation, and verification.

Figma Agent is an optional specialist for genuinely open-ended visual exploration, not a mandatory step in every feature.

The human owns important product, UX, visual, and architectural decisions.

These responsibilities are defaults, not claims that the tools are incapable of overlapping tasks.

### 4.2 Resolve uncertainty in the cheapest useful medium

Begin with product and UX reasoning.

If alternatives can be evaluated confidently through reasoning, select a direction without generating unnecessary visual artifacts.

If known alternatives require visual comparison, use Codex to materialize them in Figma.

If the remaining uncertainty concerns open-ended visual composition or visual differentiation, Figma Agent may be used.

If the uncertainty concerns runtime interaction, use a functional prototype rather than relying exclusively on static Figma frames.

### 4.3 Complete initial reasoning before construction

For greenfield projects, complete the initial product framing, UX architecture, technical specification, visual direction, and golden-slice definition before substantial design or implementation work.

Record unresolved hypotheses explicitly.

ChatGPT may be revisited when new evidence invalidates an earlier decision. These returns should be represented as explicit feedback routes.

### 4.4 Provisional design systems

Do not create a comprehensive design system before validating a meaningful product experience.

Start with minimal provisional foundations and components.

Compare unresolved UX alternatives before allowing the design system to unnecessarily constrain exploration.

Stabilize reusable foundations and components only after sufficient golden-slice validation.

### 4.5 Golden vertical slice

Develop one meaningful end-to-end product path before expanding the entire product.

The slice should expose relevant product behavior, core business logic, important visual patterns, responsive behavior, and key success/failure states.

### 4.6 Human review gates

Important intermediate artifacts must have explicit human review and routing conditions.

Visual review should distinguish between:

- Mechanical or structural corrections suitable for Codex.
- Open-ended visual uncertainty suitable for Figma Agent.
- Fundamental product or UX problems requiring renewed reasoning.
- Approved results that can proceed.

### 4.7 Parallel business logic and design

Once relevant product behavior and business/interface contracts are sufficiently approved, UI-independent business logic can be developed in parallel with design work.

Do not force all backend work to wait until the Figma workflow is complete.

Frontend integration should begin when its actual required inputs are available.

### 4.8 Design/code integration

Use Code Connect once corresponding stable Figma and production code components exist.

Connect high-value recurring components first.

Code Connect is a semantic mapping, not automatic bidirectional synchronization.

Design and running code should form a round trip rather than a one-way handoff.

### 4.9 Verification and evidence

Implementation includes incremental verification.

A final verification gate confirms readiness before delivery.

Real-user evidence should inform important product assumptions where feasible.

AI critique is useful but must not be represented as real-user validation.

### 4.10 Context efficiency

Use progressive disclosure.

Avoid loading complete product, design, engineering, or workflow documentation when only a small portion is relevant.

Use small entry points, exact file references, targeted searches, and task-specific context.

### 4.11 Search before create

Search existing code, design components, patterns, tokens, and documentation before introducing new reusable abstractions.

Avoid premature abstraction and duplication.

## 5. Target workflow architecture

Transform the current stage-based master document into independently executable workflow units.

The recommended starting structure is:

```text
workflow/
  README.md

  stages/
    <individually named stage files>

  policies/
    <shared operating policy files>
```

The final structure should be based on an inspection of the actual baseline document.

Do not blindly create files from this illustrative structure if a simpler organization preserves the same guarantees.

### 5.1 Workflow router

`workflow/README.md` should be a concise entry point.

It should contain:

- The workflow purpose.
- Entry points for greenfield products, new features, and maintenance.
- The stage index.
- Essential global operating principles.
- References to shared policies.
- Instructions for determining which stage is ready to execute.

It must not duplicate all stage procedures.

### 5.2 Stage files

Each meaningful executable stage should normally have its own Markdown file.

Each stage must contain:

- Stable stage identifier.
- Human-readable name.
- Responsible agent or human.
- Objective.
- Required inputs.
- Optional inputs.
- Preconditions.
- Applicable policies.
- Ordered execution instructions.
- Expected outputs.
- Acceptance criteria.
- Stop conditions.
- Human approval requirements where applicable.
- Explicit next-step routing by outcome.
- Parallelization rules.

Every possible material outcome must identify a valid subsequent stage, feedback route, blocked state, or terminal condition.

Keep procedures local to their stage.

Combine extremely small stages only when doing so demonstrably improves execution and context efficiency without hiding an important decision gate.

### 5.3 Shared policies

Extract genuinely reusable rules into dedicated policy files.

Potential policies include:

- Context loading.
- Search before create.
- Agent task contracts.
- Agent stop conditions.
- Sources of truth.
- Design-system expansion.
- Verification.
- Parallel execution and integration.

Avoid duplicating the same policy in multiple stage files.

Agents should load only policies relevant to the current assignment.

Do not require every agent to read every policy before starting work.

### 5.4 Structured metadata

Consider lightweight YAML frontmatter for stage metadata.

Illustrative example:

```yaml
---
id: provisional-components
owner: codex
requires:
  - approved-provisional-foundations
  - selected-ux
  - golden-slice-spec
produces:
  - provisional-component-set
policies:
  - context-loading
  - search-before-create
parallelization: limited
---
```

The exact metadata schema should be established consistently during implementation.

Prefer stable semantic identifiers over dependencies based exclusively on stage numbering.

Do not maintain multiple independently edited representations of the same routing logic.

### 5.5 Root AGENTS.md

Create a concise `AGENTS.md` in the root of the resulting system.

It must serve as the persistent entry point for future agents, including Codex, and must:

- Define essential global operating principles.
- Direct agents to the workflow router.
- Explain how to identify and load the relevant stage and policies.
- Enforce progressive disclosure of context.
- Reference the actual implemented file structure.
- Avoid duplicating detailed stage procedures or shared policies.
- Contain no temporary instructions specific to this migration task.
- Require no access to the original conversation or ChatGPT Work project.

Create or finalize this file after the modular architecture has been established.

Verify all references and instructions against the final implementation.

## 6. Artifact-dependent execution

The workflow must evolve from a strictly numbered sequence into an artifact-dependent execution model.

Stage numbers may remain useful for human readability, but execution readiness must depend on available and sufficiently approved inputs.

For example, frontend integration might require:

- Approved UX specification.
- Approved design or runtime prototype.
- Stable API contract.
- Required production components.

A task becomes ready when its actual prerequisites are satisfied, rather than merely because the preceding numbered stage has finished.

Distinguish between:

- Stage definitions: reusable instructions.
- Artifact definitions: expected inputs and outputs.
- Execution state: current progress for a particular product or feature.

Do not mix reusable workflow definitions with project-specific execution state.

Define a lightweight mechanism for tracking artifact readiness, approval, revision, and invalidation.

Avoid building a complex workflow engine unless explicitly requested later.

## 7. Parallel execution

The central principle is:

**Parallelize independent execution. Serialize dependent decisions.**

Potentially parallel work includes:

- Materialization of independent UX alternatives.
- Independent visual explorations.
- UI-independent business logic and design work.
- Independent components after shared conventions are established.
- Independent implementation units after relevant interfaces are stable.
- Independent verification activities.
- Code Connect mappings for verified components.

Parallel work must have:

- Shared approved input contracts.
- Clearly bounded scope.
- Explicit ownership.
- Non-conflicting write targets.
- Defined integration or review points.

Do not parallelize tasks when they depend on unresolved decisions that may invalidate each other's outputs.

Parallel agents must not independently modify shared contracts, foundations, or component conventions without coordination.

Define how revised decisions invalidate downstream artifacts and how affected work is reviewed or restarted.

Parallel execution is optional when its coordination and context costs exceed its benefit.

Do not assume parallelism automatically reduces total token usage.

## 8. Required implementation work

Perform the following sequence.

### Step 1 — Inspect

Inspect the local project folder and the baseline workflow.

Identify the current stages, shared rules, routing conditions, implicit dependencies, review gates, and missing execution tracks.

Preserve the original baseline during the migration.

### Step 2 — Design the modular architecture

Determine:

- Appropriate stage boundaries.
- Shared policies.
- Stable stage identifiers.
- Artifact identifiers.
- Input/output dependencies.
- Human decision gates.
- Entry points.
- Feedback routes.
- Parallel execution boundaries.
- Synchronization and integration points.

Explicitly resolve contradictions between the baseline and the latest decisions in this handoff.

Do not introduce unnecessary abstractions or files.

### Step 3 — Implement

Create the modular Markdown workflow files in the local project folder.

Include the engineering and UI-independent business-logic track that can run in parallel with design.

Preserve the useful detail of the original stage procedures.

Ensure that each stage remains understandable without loading unrelated stages.

Keep the workflow suitable for later visualization in Figma by another agent.

Do not create diagrams at this stage.

### Step 4 — Review

Review the resulting system critically.

Check for:

- Missing stages.
- Broken file references.
- Invalid routing destinations.
- Unreachable stages.
- Missing feedback routes.
- Accidental circular prerequisites.
- Ambiguous approval conditions.
- Contradictory instructions.
- Duplicated policies.
- Missing inputs or outputs.
- Unsafe parallelization.
- Excessive context-loading requirements.
- Unnecessary process overhead.
- Loss of useful baseline content.

Intentional iteration loops are allowed. Accidental deadlocks are not.

### Step 5 — Correct

Fix the problems discovered during the review.

Do not merely report issues that can be safely resolved within the approved scope.

### Step 6 — Scenario validation

Walk through the implemented workflow using representative scenarios:

1. Greenfield product with a sufficiently defined UX.
2. Greenfield product requiring visual comparison of UX hypotheses.
3. A design requiring open-ended Figma Agent exploration.
4. An interaction-heavy feature requiring runtime-first prototyping.
5. Parallel backend and design development.
6. A routine feature in an existing product.
7. A design or UX decision invalidated by new evidence.
8. Incremental Code Connect setup and design/code maintenance.

For each scenario, verify that the appropriate stages are reachable, prerequisites are satisfied, decision gates are respected, and the workflow can progress without unnecessary context loading or deadlocks.

## 9. Acceptance criteria

The task is complete when:

- The modular workflow exists as actual Markdown files in the local project folder.
- The original source document remains available for comparison.
- A concise router provides clear entry points.
- Every executable stage has explicit inputs, outputs, actions, acceptance criteria, and outcome-based routing.
- Shared policies are not unnecessarily duplicated.
- Stage dependencies are based on explicit artifacts and decisions.
- Parallel execution rules are clear and safe.
- Business logic and design can progress independently where appropriate.
- Important decisions remain subject to human approval.
- Runtime-first development is supported.
- Verification and feedback loops are preserved.
- All stage and policy references are valid.
- Representative execution scenarios have been checked.
- Identified structural problems have been corrected.
- The system remains lightweight enough for practical use by a solo builder.

## 10. Scope boundaries

Do not build an orchestration platform, application, database, or automation engine.

Do not create Figma diagrams.

Do not implement an example tourism product.

Do not replace the established methodology with an unrelated framework.

Do not assume every proposed parallel task should be parallelized.

Do not create excessive documentation merely to demonstrate completeness.

Focus on implementing a reusable, coherent, context-efficient Markdown-based workflow system.

This is a one-time system implementation assignment. ChatGPT Work is the implementation environment, not a permanent participant in the resulting workflow.

The resulting system must be portable and independently usable by future agents without access to this conversation, this ChatGPT project, or its project settings.

Do not introduce dependencies on ChatGPT Work-specific configuration unless explicitly required.

## 11. Working instructions

Think critically before writing.

Challenge existing architectural choices when evidence or internal consistency justifies doing so, but preserve accepted decisions unless there is a substantive reason to change them.

Prefer simple solutions with clear guarantees over elaborate process infrastructure.

Complete the requested implementation rather than stopping at a proposed architecture.

After implementation, perform a thorough review, correct discovered problems, and report the resulting file structure, important architectural decisions, validation results, and remaining limitations.

All workflow documentation must be written in English.