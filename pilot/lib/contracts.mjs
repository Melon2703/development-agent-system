import { readFileSync } from 'node:fs';
import { digest, requireThat, shape } from './validation.mjs';

import { workflowContracts } from './stage-registry.mjs';

export const pilotStages = Object.freeze(['product-framing', 'ux-definition', ...Object.keys(workflowContracts)]);
const destinations = [...pilotStages, 'blocked', 'complete'];

const handoffs = {
  accept: ['approved_input', 'approved_ux_basis', 'separate_assignment', 'invariant_ux_only'],
  result: ['record_blocker', 'reassess_product_value', 'draft_feasibility_assessment'],
  recover: ['recheck_same_task'],
  revise: ['same_task_revision'],
  decline: ['decline'],
};

export function validateContract(contract) {
  const label = 'Pilot contract';
  const check = (condition, message) => requireThat(condition, `${label}: ${message}`);
  if (contract?.version === 2) {
    // The reviewed content pin covers the exact strict shape, including route-specific gates,
    // typed readiness profiles, original method paths and their mandatory trigger bindings.
    check(Object.hasOwn(workflowContracts, contract.stage) && digest(contract) === workflowContracts[contract.stage],
      'workflow contract differs from the reviewed binding');
    return contract;
  }
  shape(contract, ['stage', 'version', 'input', 'methods', 'outputs', 'check', 'gates', 'recoveryLimit', 'routes'], [], label);
  check(['product-framing', 'ux-definition'].includes(contract.stage) && contract.version === 1, 'unsupported stage or version');
  const framing = contract.stage === 'product-framing';
  shape(contract.input, ['kind', 'readiness'], [], label);
  check(contract.input.kind === (framing ? 'framing-input' : 'product-brief')
    && contract.input.readiness === (framing ? 'ready' : 'approved'), 'invalid required input');
  check(JSON.stringify(contract.outputs) === JSON.stringify(framing ? ['product-brief'] : ['ux-spec', 'selected-ux']),
    'invalid outputs');
  check(contract.check === 'exact_artifacts_and_method_evidence', 'invalid objective check');
  check(JSON.stringify(contract.gates) === '["exact_artifact_acceptance","separate_launch_grant"]', 'invalid gates');
  check(Number.isSafeInteger(contract.recoveryLimit) && contract.recoveryLimit >= 0 && contract.recoveryLimit <= 2,
    'invalid recovery limit');
  check(Array.isArray(contract.methods) && contract.methods.length === 2, 'missing required method binding');
  const triggers = {
    grilling: framing ? 'greenfield_or_material_decision' : 'material_decision',
    'domain-modeling': 'material_domain_change',
  };
  const methods = new Set();
  for (const method of contract.methods) {
    shape(method, ['id', 'path', 'trigger'], [], label);
    check(Object.hasOwn(triggers, method.id) && !methods.has(method.id)
      && method.trigger === triggers[method.id] && method.path === `../../../.agents/skills/${method.id}/SKILL.md`,
    'invalid or duplicate method binding');
    methods.add(method.id);
  }
  check(Array.isArray(contract.routes) && contract.routes.length === (framing ? 6 : 7), 'wrong route count');
  const codes = new Set();
  const lines = new Set();
  for (const route of contract.routes) {
    shape(route, ['code', 'on', 'destination', 'line', 'source', 'handoff'], [], label);
    check(typeof route.code === 'string' && /^[a-z][a-z_]+$/.test(route.code) && !codes.has(route.code),
      'invalid or duplicate route outcome');
    check(Object.hasOwn(handoffs, route.on) && handoffs[route.on].includes(route.handoff)
      && destinations.includes(route.destination), 'invalid immediate destination, handoff or gate');
    check(Number.isSafeInteger(route.line) && !lines.has(route.line), 'invalid or duplicate source row');
    const cells = typeof route.source === 'string' ? route.source.split('|') : [];
    const links = cells[2]?.match(/\]\([^)]+\)/g) ?? [];
    const target = ['blocked', 'complete'].includes(route.destination)
      ? `../README.md#${route.destination}` : `${route.destination}.md`;
    check(cells.length === 4 && links.length === 1 && links[0] === `](${target})`, 'source row must have exactly the named destination');
    codes.add(route.code);
    lines.add(route.line);
  }
  return contract;
}

export function loadContracts(root = new URL('../stages/', import.meta.url)) {
  return Object.fromEntries(pilotStages.map(stage => {
    const raw = JSON.parse(readFileSync(new URL(`${stage}/contract.json`, root), 'utf8'));
    const contract = validateContract(raw);
    requireThat(contract.stage === stage, 'Pilot contract: wrong stage at locator');
    return [stage, { ...contract, sha256: digest(contract) }];
  }));
}

export function requiredMethods(contract, track, facts = {}) {
  return contract.methods.filter(({ trigger }) => {
    if (contract.version === 2) return facts[trigger] === true;
    if (trigger === 'material_domain_change') return facts.materialDomainChange === true;
    return facts.materialDecision === true || (trigger === 'greenfield_or_material_decision' && track === 'greenfield');
  });
}
