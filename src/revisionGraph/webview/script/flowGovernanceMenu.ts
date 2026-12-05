function appendFlowGovernanceActions(
  flowBranch: RevisionGraphWebviewLegacyFlowReference | null,
  target: RevisionGraphWebviewTarget
) {
  if (!flowBranch) {
    return;
  }
  const entries: RevisionGraphWebviewMenuEntry[] = [];
  if (flowBranch.kind === 'main') {
    entries.push(
      { label: graphText('Start New Release'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'release')) },
      { label: graphText('Start New Feature'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'feature')) },
      { label: graphText('Start New Package'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'package')) },
      { label: graphText('Start New Hot Fix'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'hotfix')) }
    );
  } else if (flowBranch.kind === 'feature') {
    entries.push(
      { label: graphText('Start New Package'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'package')) },
      { label: graphText('Start New Task'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'task')) },
      { label: graphText('Start New Bug'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'bug')) },
      { label: graphText('Prepare Equalization'), onClick: () => showFlowEqualizationForm(target) }
    );
  } else if (flowBranch.kind === 'release') {
    entries.push({ label: graphText('Start New Feature'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'feature')) }, { label: graphText('Start New Package'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'package')) }, { label: graphText('Start New Task'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'task')) }, { label: graphText('Start New Bug'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'bug')) });
    entries.push({ label: graphText('Prepare Equalization'), onClick: () => showFlowEqualizationForm(target) });
  } else if (flowBranch.kind === 'package') {
    entries.push(
      { label: graphText('Start New Feature'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'feature')) },
      { label: graphText('Start New Bug'), onClick: () => vscode.postMessage(createRevisionGraphPrepareStartFlowBranchMessage(target, 'bug')) }
    );
  }

  if (entries.length > 0) {
    appendMenuSection('Flow Governance');
    appendMenuSubmenu('Flow Governance', entries);
  }
}
