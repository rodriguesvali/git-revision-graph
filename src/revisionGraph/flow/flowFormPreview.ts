import { formatFlowBranchNameCollision, type FlowBranchNameCollision } from './flowBranchNameCollision';
import { validateGitBranchName } from '../../refActions/branchValidation';
import { resolveFlowBranchName } from './flowReleaseBranch';
import { resolveFlowEqualizationBranchName } from './flowEqualizationNaming';
import type { NormalizedFlowConfig } from './flowTypes';
import { translateEnglish, type Translate } from '../../localization';

const availabilityDetails = 'Checks known local and remote-tracking branches only. Availability is checked again on submission; remote permissions are not checked.';

/** Read-only preview using the same naming rules as branch creation. */
export function describeFlowFormPreview(
  action: RevisionGraphProtocol.FlowFormPreviewAction,
  config: NormalizedFlowConfig,
  findCollision?: (name: string) => FlowBranchNameCollision | undefined,
  t: Translate = translateEnglish
): Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text' | 'summary'> {
  if (action.type === 'start-flow-branch') {
    const name = resolveFlowBranchName(action.branchKind, action.name, config, t);
    const availability = describeNameAvailability(name.branchName, findCollision, t);
    const validation = name.ok ? availability : { status: 'unavailable' as const, text: name.message ?? t('Enter a branch name.') };
    return {
      status: name.ok && availability.status === 'ready' ? 'ready' : 'unavailable',
      summary: {
        branchName: name.branchName ?? t('Enter a branch name'),
        context: t('From: {0}', action.sourceRefName),
        effects: t('Creates locally and switches to the new branch.') + '\n' + t('You’ll be asked whether to publish.'),
        ...describeSummaryValidation(validation, !action.name.trim(), t),
        details: name.ok ? t(availabilityDetails) : describeNameExample(action.branchKind, config, t)
      },
      text: t('Source branch: {0}', action.sourceRefName) + '\n'
        + t('Expected branch: {0}', name.branchName ?? '—') + '\n'
        + t('Create a local branch from the source and check it out. Publishing is offered after creation.') + '\n'
        + (name.ok ? validation.text : validation.text + '\n' + describeNameExample(action.branchKind, config, t))
    };
  }
  return describeEqualizationPreview(action, config, findCollision, t);
}

function describeEqualizationPreview(
  action: Extract<RevisionGraphProtocol.FlowFormPreviewAction, { type: 'prepare-flow-equalization' }>,
  config: NormalizedFlowConfig,
  findCollision: ((name: string) => FlowBranchNameCollision | undefined) | undefined,
  t: Translate
): Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text' | 'summary'> {
  const name = resolveFlowEqualizationBranchName(action.targetRefName, config, t);
  const issue = name.ok ? validateGitBranchName(name.branchName, t) : name.message;
  const availability = describeNameAvailability(name.ok ? name.branchName : undefined, findCollision, t);
  return {
    status: name.ok && !issue && availability.status === 'ready' ? 'ready' : 'unavailable',
    summary: {
      branchName: name.ok && !issue ? name.branchName : t('Name unavailable'),
      context: t('Base: {0}', action.targetRefName) + '\n' + t('Merge from: {0}', action.originRefName),
      effects: t('Creates locally and switches to the new branch.') + '\n' + t('Merges the origin; no automatic push.'),
      ...describeSummaryValidation(issue ? { status: 'unavailable', text: issue } : availability, false, t),
      details: t(availabilityDetails)
    },
    text: t('Origin to merge: {0}', action.originRefName) + '\n' + t('Target / base branch: {0}', action.targetRefName) + '\n'
      + t('Expected branch: {0}', name.ok && !issue ? name.branchName : '—') + '\n'
      + t('Create and check out a local branch from the target, then merge the origin into the new branch. No automatic push.') + '\n'
      + (issue || availability.text)
  };
}

function describeNameAvailability(
  name: string | undefined,
  findCollision: ((name: string) => FlowBranchNameCollision | undefined) | undefined,
  t: Translate
): Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text' | 'summary'> {
  const collision = name && findCollision ? findCollision(name) : undefined;
  if (collision && name) return { status: 'unavailable', text: formatFlowBranchNameCollision(name, collision, t) };
  return { status: 'ready', text: findCollision
    ? t('No conflict in known local or remote-tracking branches. Availability is checked again when you submit.')
    : t('Branch availability is checked when you submit.') };
}

function describeNameExample(
  kind: Extract<RevisionGraphProtocol.FlowFormPreviewAction, { type: 'start-flow-branch' }>['branchKind'],
  config: NormalizedFlowConfig,
  t: Translate
): string {
  const candidate = kind === 'release' || kind === 'package' ? '1.7.1' : '42-payment';
  const example = resolveFlowBranchName(kind, candidate, config);
  return example.ok ? t('Example branch: {0}', example.branchName ?? candidate) : t('Required pattern: {0}', config.patterns[kind]);
}

function describeSummaryValidation(
  result: Pick<RevisionGraphProtocol.FlowFormPreview, 'status' | 'text'>,
  incomplete: boolean,
  t: Translate
): Pick<RevisionGraphProtocol.FlowPreviewSummary, 'validation' | 'validationState'> {
  if (incomplete) return { validation: t('Complete the name to check for conflicts.'), validationState: 'neutral' };
  return result.status === 'ready'
    ? { validation: t('No conflicts in known branches'), validationState: 'valid' }
    : { validation: result.text, validationState: 'invalid' };
}
