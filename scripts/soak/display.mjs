const short = (sha) => sha?.slice(0, 12) ?? 'initial';
const duration = (ms) => (ms < 60000 ? Math.floor(ms / 1000) + 's' : Math.floor(ms / 60000) + 'm');
const clean = (value) =>
  String(value).replace(/\p{Cc}/gu, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

function describePlan(data) {
  const lines = [
    'Candidate  ' + short(data.candidate.commit) + '    Base  ' + short(data.impact.base),
    'Release    ' +
      data.total +
      ' new tasks    Smoke  ' +
      (data.needsSmoke ? 'required' : data.smokeBatch ? 'verified' : 'not required'),
  ];
  for (const suite of data.required) {
    const run = data.selected[suite];
    const details = run
      ? 'reuse ' + run + '  ' + data.reasons[suite]
      : data.budgets.find((b) => b.suite === suite).tasks + ' tasks';
    lines.push('  ' + suite.padEnd(10) + details);
  }
  const budget = data.budgets.find((b) => b.suite === 'engine')?.parameters;
  if (budget)
    lines.push(
      '  Samples   oracle ' +
        budget.oracle +
        ' per family    latex ' +
        budget.fuzz4 +
        ' per group    short ' +
        budget.fuzz4Short
    );
  for (const item of data.blocked) lines.push('Blocked    ' + item.failureId + '  ' + clean(item.reason));
  for (const item of data.ignoredProofs) lines.push('Excluded   ' + item.runId + '  ' + clean(item.reason));
  if (data.uncommitted.length) {
    lines.push('Worktree   ' + data.uncommitted.length + ' uncommitted entries excluded');
    for (const file of data.uncommitted.slice(0, 6)) lines.push('  ' + clean(file));
    if (data.uncommitted.length > 6) lines.push('  git status --short');
  }
  const next = data.blocked.find((b) => !b.missing);
  if (next) lines.push('pnpm soak failure ' + next.failureId);
  else if (!data.uncommitted.length) lines.push(data.eligible === 'yes' ? 'pnpm check:release-soak' : 'pnpm soak run');
  return lines.join('\n');
}
function describeBatch(row) {
  const eta = row.remainingMinutes
    ? row.remainingMinutes.join('–') + ' min remaining'
    : row.controllerActive
      ? 'estimating'
      : '';
  const lines = [
    [
      row.phase.toUpperCase(),
      row.batchId,
      short(row.commit) + (row.currentHead ? ' (HEAD)' : ''),
      row.paused ? 'paused' : '',
      row.stopped ? 'dispatch stopped' : '',
    ]
      .filter(Boolean)
      .join('  '),
    [row.verified + '/' + row.total + ' verified', duration(row.elapsedMs) + ' elapsed', eta]
      .filter(Boolean)
      .join('    '),
  ];
  for (const r of row.runs) {
    lines.push(
      [
        '  ' + r.suite.padEnd(8),
        r.verified + '/' + r.total,
        r.cancelled ? 'cancelled' : r.superseded ? 'superseded' : r.paused ? 'paused' : r.status,
        r.runId,
      ].join('  ')
    );
    for (const t of r.active) {
      lines.push(
        ['    ' + t.host, t.taskId, t.status, t.stalled ? 'stalled' : '', t.progress, t.reason]
          .filter(Boolean)
          .map(clean)
          .join('  ')
      );
    }
    if (r.awaitingLatexCoverage?.length)
      lines.push(
        '    Pending latex coverage  ' +
          r.awaitingLatexCoverage.map((g) => g.shard + ' (' + g.completed + '/4)').join(', ')
      );
  }
  for (const h of row.hosts) {
    const slots =
      h.slots === undefined
        ? ''
        : h.active +
          '/' +
          h.slots +
          ' slots    capacity ' +
          h.suggestion +
          '    max ' +
          (h.limit ?? 'auto') +
          '    epoch ' +
          h.hostEpoch;
    lines.push(
      [
        '  ' + h.alias.padEnd(8),
        h.status,
        h.node ? 'Node ' + h.node : '',
        h.pnpm ? 'pnpm ' + h.pnpm : '',
        h.suites?.join(','),
        slots,
        h.speed ? 'speed ' + h.speed.toFixed(2) + '×/slot' : h.rate ? h.rate.toFixed(1) + ' tasks/h' : '',
        h.cacheHit ? 'cached' : '',
        h.cacheWriteFailed ? 'cache write failed' : '',
        h.reason,
      ]
        .filter(Boolean)
        .map(clean)
        .join('  ')
    );
  }
  for (const issue of row.issues)
    lines.push([issue.kind, issue.failureId, issue.taskId, issue.message].filter(Boolean).map(clean).join('  '));
  if (row.cleanup?.length) lines.push('Cleanup pending  ' + JSON.stringify(row.cleanup));
  if (!row.controllerActive && row.updatedAt) lines.push('Snapshot   ' + new Date(row.updatedAt).toISOString());
  lines.push(row.next);
  return lines.join('\n');
}
export function display(reply) {
  if (reply.error) return clean(reply.error);
  if (reply.command === 'plan') return describePlan(reply);
  if (reply.batches) return reply.batches.length ? reply.batches.map(describeBatch).join('\n\n') : reply.next;
  if (reply.batchId && reply.runs) return describeBatch(reply);
  if (reply.outcome === 'accepted') return 'Accepted  ' + reply.batchId + '  ' + reply.phase + '\n' + reply.next;
  return JSON.stringify(reply, null, 2);
}
