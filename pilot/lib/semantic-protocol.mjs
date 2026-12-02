import Ajv from 'ajv';
import { maxWorkflowText } from './validation.mjs';
import { experienceStages } from './semantic-experience.mjs';

const text = (maxLength, description) => ({ type: 'string', minLength: 1, maxLength, pattern: '\\S', ...(description && { description }) });
const record = (properties, optional = []) => ({
  type: 'object', properties, required: Object.keys(properties).filter(key => !optional.includes(key)),
  additionalProperties: false,
});
const outcome = (name, fields, optional) => record({ outcome: { const: name }, ...fields }, optional);

const list = (items, minItems = 1, maxItems = 8) => ({ type: 'array', items, minItems, maxItems, uniqueItems: true });
const words = (fields, limit = 600) => Object.fromEntries(fields.map(key => [key, text(limit)]));
const principles = ['hierarchy', 'typography', 'contrast', 'density', 'imagery', 'motion', 'responsive'];
const uxBehavior = record(Object.fromEntries([
  'flows', 'actions', 'states', 'permissions', 'validation', 'recovery', 'responsive', 'keyboard', 'accessibility',
].map(key => [key, text(520)])));
const domainModel = record({ glossary: text(2200), decisions: text(1800) }, ['decisions']);

// Codex 0.172.0 can erase a root union during schema compaction. Advertise a
// compact object derived from these rules and keep the exact union for validation.
const outcomeRules = [
  outcome('stage_facts', { facts: { type: 'object', minProperties: 1, maxProperties: 8,
    propertyNames: { pattern: '^[a-z][A-Za-z]+$' }, additionalProperties: { type: 'boolean' } } }),
  outcome('stage_result', { route: text(50), summary: text(1000),
    draft: { type: 'boolean' }, domain_model: domainModel,
    combined_review: list({ enum: ['handoff', 'evidence'] }, 1, 2),
    tdd_seam: text(280),
    sections: { type: 'object', minProperties: 1, maxProperties: 20,
      propertyNames: { pattern: '^[a-z_]+$' }, additionalProperties: text(1000) },
    requirements: record(Object.fromEntries(['runtimeOnly', 'separateDesign', 'handoff', 'sharedSystem',
      'validation', 'essentialBoundary'].map(key => [key, { type: 'boolean' }]))),
    release_checks: list(text(80), 1, 24),
    release_requirements: record(Object.fromEntries(['twoAxisReview', 'devtools', 'materialRelease',
      'validationRequired', 'mappingRequired', 'contractInputs', 'independentReview', 'userFacing']
      .map(key => [key, { type: 'boolean' }]))),
    comparison: record({ hypotheses: list(text(500), 2, 6), criteria: list(text(500)),
      medium: { enum: ['static', 'functional', 'figma_static', 'figma_functional'] },
      delivery: { enum: ['runtime_first', 'design_first'] } }),
  }, ['sections', 'requirements', 'comparison', 'draft', 'domain_model', 'combined_review', 'tdd_seam', 'release_requirements', 'release_checks']),
  outcome('method_facts', {
    material_decision: { type: 'boolean' }, material_domain_change: { type: 'boolean' },
  }, ['material_domain_change']),
  outcome('awaiting_user', { round: text(maxWorkflowText) }),
  outcome('interpret_answer', {
    answers: { type: 'array', minItems: 1,
      items: record({ question: { type: 'string', pattern: '^Q[1-9][0-9]*$' }, answer_excerpt: text(600) }) },
  }),
  outcome('shared_understanding', { summary: text(3600) }),
  outcome('ready', { product_brief: text(4000), ux_objective: text(600),
    next_need: { const: 'bounded_change' }, domain_model: domainModel }, ['next_need', 'domain_model']),
  outcome('ux_ready', {
    invariant: uxBehavior,
    hypotheses: { type: 'array', maxItems: 6, uniqueItems: true, items: text(500) },
    selection: record({ direction: text(1000), rationale: text(1000) }),
    next_need: { enum: ['visual_principles', 'technical_plan'] },
    existing_change: text(1000),
    domain_model: domainModel,
  }, ['selection', 'next_need', 'existing_change', 'domain_model']),
  outcome('ux_issue', {
    issue: { enum: ['value_challenged', 'feasibility_question', 'decision_unavailable'] },
    reason: text(1100),
    draft: text(3600),
    owner_excerpt: text(600),
  }, ['draft', 'owner_excerpt']),
  outcome('comparison_ready', {
    ...words(['variable', 'expected_difference', 'conditions', 'limitations']),
    hypotheses: list(text(500), 2, 6),
    controls: record(words(['content', 'labels', 'viewport', 'style', 'fidelity'], 220)),
    alternatives: list(record(words(['label', 'observation'], 480)), 2, 6),
  }),
  outcome('selection_ready', {
    route: { enum: ['runtime_build_needed', 'design_first', 'runtime_reusable',
      'visual_assumptions_changed', 'scope_changed', 'deferred_contract_ready'] },
    ...words(['choice', 'behavior', 'evaluation', 'rationale', 'caveats', 'visual_impact', 'scope_impact', 'contract_impact']),
    visual_fit: { type: 'boolean' },
    scope_fit: { type: 'boolean' },
    runtime_needed: { type: 'boolean' },
    deferred_input_supplied: { type: 'boolean' },
  }),
  outcome('visual_ready', {
    route: { enum: ['plan_ready', 'plan_needed', 'ordered_review', 'existing_feature'] },
    ...words(['character', 'surfaces', 'constraints', 'recommendation', 'remaining_questions']),
    principles: record(words(principles, 280)),
  }),
  outcome('visual_question', words(['question', 'constraints', 'surfaces', 'medium', 'criteria', 'reason'])),
  outcome('design_issue', {
    route: { enum: ['reasoning_sufficient', 'revise_hypotheses', 'value_challenged', 'behavior_challenged',
      'criteria_changed', 'evidence_unavailable', 'comparison_insufficient', 'invariant_behavior_changed',
      'selection_unavailable', 'prerequisite_unavailable'] },
    ...words(['reason', 'finding'], 900),
    conditions_still_fit: { type: 'boolean' },
    revised_medium: { enum: ['static', 'functional', 'figma_static', 'figma_functional'] },
    revised_criteria: list(text(500), 1, 8),
  }, ['conditions_still_fit', 'revised_medium', 'revised_criteria']),
  outcome('design_decision', { ...words(['question', 'recommendation']), alternatives: list(text(280), 2, 6) }),
];

function wireField(schema) {
  const { type, enum: values, const: literal, properties, required, additionalProperties, items,
    minimum, maximum } = schema;
  return {
    ...(type && { type }),
    ...(!type && (values || literal !== undefined) && { type: 'string' }),
    ...(properties && { properties: Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, wireField(value)])) }),
    ...(required?.includes('answer_excerpt') && { required }),
    ...(additionalProperties !== undefined && { additionalProperties: typeof additionalProperties === 'object'
      ? wireField(additionalProperties) : additionalProperties }),
    ...(items && { items: wireField(items) }),
    ...(minimum !== undefined && { minimum }),
    ...(maximum !== undefined && { maximum }),
  };
}

function outcomeParameters() {
  const names = outcomeRules.map(rule => rule.properties.outcome.const);
  const properties = { outcome: { type: 'string', enum: names } };
  for (const { properties: { outcome: _, ...fields } } of outcomeRules) {
    for (const [name, rule] of Object.entries(fields)) {
      const field = wireField(rule);
      const prior = properties[name];
      if (!prior || JSON.stringify(prior) === JSON.stringify(field)) properties[name] = field;
      // The stage result draft flag and the UX draft body share a field name.
      else if (name === 'draft') properties.draft = { type: ['boolean', 'string'] };
      else if (name === 'alternatives') properties.alternatives = { type: 'array',
        items: { anyOf: [prior.items, field.items] } };
      // Other shared fields vary only in string limits or permitted values.
      else {
        if (prior.type && prior.type !== 'string' || field.type && field.type !== 'string'
          || prior.properties || field.properties || prior.items || field.items) {
          throw new Error(`Conflicting semantic wire types for ${name}`);
        }
        properties[name] = prior.enum && field.enum
          ? { type: 'string', enum: [...new Set([...prior.enum, ...field.enum])] }
          : { type: 'string' };
      }
    }
  }
  return { type: 'object', properties, required: ['outcome'], additionalProperties: false };
}

export const semanticTools = [
  {
    name: 'select_stage',
    description: 'Propose the relevant supported workflow stage. A recommendation never changes an existing assignment.',
    inputSchema: record({
      stage: { enum: ['product-framing', 'compare-ux', 'select-ux', 'visual-direction', 'ux-definition', ...Object.keys(experienceStages), 'none'] },
      objective: text(320, 'A concise objective when it adds useful scope to the current user message.'),
      focus: text(120, 'An area named in the current user message, when needed to distinguish approved context.'),
      change_kind: { const: 'failure', description: 'Use only for a reported failure in Feature Intake.' },
    }, ['objective', 'focus', 'change_kind']),
  },
  {
    name: 'get_context',
    description: 'Read the next page of an exact assigned input by its listed kind. Omit page to read from the start.',
    inputSchema: record({ kind: text(50), page: { type: 'integer', minimum: 1, maximum: 1024 } }, ['page']),
  },
  {
    name: 'report_outcome',
    description: 'Report one semantic outcome for the assigned stage. Use outcome and only the fields for that outcome. '
      + 'Required fields by outcome: ' + outcomeRules.map(rule =>
        `${rule.properties.outcome.const}(${rule.required.slice(1).join(', ')})`).join(' | ')
      + '. Use draft as a flag for stage_result or as text for ux_issue. '
      + 'Use label/observation objects for comparison_ready alternatives or strings for design_decision alternatives.',
    inputSchema: outcomeParameters(),
  },
];

const ajv = new Ajv({ allErrors: true });
const outcomeValidators = new Map(outcomeRules.map(rule => [rule.properties.outcome.const, ajv.compile(rule)]));
const validators = new Map(semanticTools.filter(tool => tool.name !== 'report_outcome')
  .map(tool => [tool.name, ajv.compile(tool.inputSchema)]));
const names = new Map(semanticTools.map(({ name }) => [`mcp__semantic__${name}`, name]));
export const semanticName = wireName => names.get(wireName);
export const proposalAcknowledgement = 'Proposal received.';
export function proposalFeedback(name, input) {
  const validate = name === 'report_outcome' ? outcomeValidators.get(input?.outcome) : validators.get(name);
  if (!validate) return name === 'report_outcome' ? 'Use a listed outcome and its required fields.' : 'Use a listed semantic operation.';
  if (validate(input)) return null;
  return validate.errors.slice(0, 4).map(({ keyword, instancePath, params, message }) => {
    if (keyword === 'required') return `Provide ${instancePath ? instancePath.slice(1) + '/' : ''}${params.missingProperty}.`;
    if (keyword === 'additionalProperties') return 'Remove fields outside this operation or outcome.';
    return `${instancePath.slice(1) || 'Input'} ${message}.`;
  }).join(' ');
}
export const validProposal = (name, input) => proposalFeedback(name, input) === null;

export function successfulProposal(result) {
  return result && typeof result === 'object' && (result.isError === undefined || result.isError === false)
    && Object.keys(result).every(key => ['content', 'isError'].includes(key))
    && Array.isArray(result.content) && result.content.length === 1
    && Object.keys(result.content[0] ?? {}).length === 2
    && result.content[0].type === 'text' && result.content[0].text === proposalAcknowledgement;
}
