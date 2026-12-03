import { api, esc, act, poll, renderInto, requireUser, onAction, fmtTime, minutesAgo, label, medal } from '/api.js';

await requireUser('Staff');
const id = new URLSearchParams(location.search).get('id');
let s; // latest dashboard payload

async function refresh() {
  try {
    s = await api('GET', `/sessions/${id}/dashboard`);
  } catch (e) {
    renderInto('head', `<p class="alert">${esc(e.message)}</p>`);
    return;
  }
  document.title = `${s.title} · Dashboard`;
  const ended = s.status === 'ENDED';
  document.getElementById('join').hidden = !s.isActive;
  document.getElementById('save').hidden = !ended;
  document.getElementById('liveWrap').hidden = s.status === 'DRAFT';

  renderInto('head', headHtml());
  if (s.isActive) renderInto('join', joinHtml());
  if (ended) renderInto('save', saveHtml());
  if (s.status !== 'DRAFT') {
    renderInto('help', helpHtml());
    renderInto('stuck', stuckHtml());
    renderInto('bottlenecks', bottlenecksHtml());
    renderInto('leaderboard', leaderboardHtml());
    renderInto('participants', participantsHtml());
  }
  renderInto('tasks', tasksHtml());
  renderInto('taskForms', ended ? '' : taskFormsHtml());
  renderInto('groups', groupsHtml());
  renderInto('groupForms', ended ? '' : groupFormsHtml());
  renderInto('settings', settingsHtml());
}

// ---------- sections ----------
function headHtml() {
  const btn =
    s.status === 'DRAFT'
      ? `<button class="primary" data-action="start" ${s.tasks.length ? '' : 'disabled title="Add at least one task first"'}>▶ Start session</button>`
      : s.status === 'ACTIVE'
        ? `<button class="danger" data-action="end">■ End session</button>`
        : '';
  return `<div class="row between">
      <div><div class="muted small">${esc(s.course.code)} · ${esc(s.course.name)}</div>
        <h1>${esc(s.title)} <span class="badge ${esc(s.status)}">${esc(s.status)}</span></h1>
        <div class="muted small">Started ${fmtTime(s.startedAt)} · Ended ${fmtTime(s.endedAt)} · ${s.participations?.length ?? 0} participants
          ${s.importedPlans.length ? ` · Imported: ${s.importedPlans.map(esc).join(', ')}` : ''}${s.groupLayout ? ` · Layout: ${esc(s.groupLayout)}` : ''}</div></div>
      <div class="row">${btn}</div></div>
    ${s.status === 'DRAFT' ? '<p class="muted small" style="margin-top:8px">Set up tasks and groups below, then start the session to get a join code.</p>' : ''}`;
}

function joinHtml() {
  return `<div class="join-panel">
      <div class="qr" title="Session.generateQrCode()">${s.qrSvg}</div>
      <div><div class="muted small">Join code</div><div class="join-code">${esc(s.joinCode)}</div>
        <div class="muted small" style="margin-top:8px">or open <a href="${esc(s.joinUrl)}" target="_blank" class="mono">${esc(s.joinUrl)}</a></div>
        <p class="small muted" style="margin-top:8px;max-width:420px">${esc(s.rules)}</p></div>
    </div>`;
}

function helpHtml() {
  const q = s.helpQueue;
  const others = s.staffWithAccess;
  const items = q.active.map((r) => `<li>
      <div class="row between"><strong>${esc(r.studentName)}</strong><span class="badge ${esc(r.status)}">${esc(r.status)}</span></div>
      <div class="small">${r.task ? `Task ${r.task.position}: ${esc(r.task.title)}` : 'General question'} ${r.groupName ? `· ${esc(r.groupName)}` : ''}
        · waiting ${minutesAgo(r.createdAt)} min${r.claimedBy ? ` · claimed by <strong>${esc(r.claimedBy.displayName)}</strong>` : ''}</div>
      <div class="row" style="margin-top:6px">
        ${r.status === 'OPEN' ? `<button class="small primary" data-action="claim" data-req="${esc(r.id)}">Claim</button>
          <select class="small" data-assign="${esc(r.id)}"><option value="">Assign to…</option>${others.map((o) => `<option value="${esc(o.id)}">${esc(o.displayName)}</option>`).join('')}</select>` : ''}
        <button class="small" data-action="resolve" data-req="${esc(r.id)}">✓ Resolve</button>
      </div></li>`);
  return `<div class="row between"><h2 style="margin:0">Help queue</h2>
      <span class="row"><span class="badge OPEN">${q.openCount} open</span>
      <button class="small primary" data-action="claimNext" ${q.nextOpenId ? '' : 'disabled'} title="HelpQueue.nextOpen()">Claim next</button></span></div>
    <ul class="list" style="margin-top:8px">${items.join('') || '<li class="empty">No open or claimed requests.</li>'}</ul>
    <p class="muted small">${q.resolvedCount} resolved so far</p>`;
}

function stuckHtml() {
  return `<h2>Stuck participants <span class="muted small">≥ ${s.stuckThresholdMinutes} min in progress</span></h2>
    <ul class="list">${s.stuckParticipants.map((p) => `<li><span class="badge stuck">stuck</span> <strong>${esc(p.studentName)}</strong>
        <span class="muted small">${p.groupName ? esc(p.groupName) : 'no group'}</span>
        <div class="small">${p.stuckOn.map((t) => `${esc(t.title)} (${t.minutes} min)`).join(', ')}</div></li>`).join('') || '<li class="empty">Nobody is stuck right now.</li>'}</ul>`;
}

function bottlenecksHtml() {
  return `<h2>Bottlenecks <span class="muted small">≥ ${s.bottleneckThresholdPct}% of participants stuck</span></h2>
    <ul class="list">${s.bottlenecks.map((t) => `<li><div class="row between"><strong>${t.position}. ${esc(t.title)}</strong><span class="badge stuck">${t.pct}%</span></div>
        <div class="small muted">${t.stuckCount} participant(s) stuck</div></li>`).join('') || '<li class="empty">No bottleneck tasks.</li>'}</ul>`;
}

function leaderboardHtml() {
  return `<h2>Leaderboard <span class="muted small">top ${s.leaderboardTopN} groups</span></h2>
    ${s.leaderboard.map((g, i) => `<div class="leader"><span class="rank">${medal(i)}</span>
        <div style="flex:1"><strong>${esc(g.name)}</strong><div class="bar" title="${Math.round(g.progressPct)}% complete"><span style="width:${g.progressPct}%"></span></div>
        <div class="muted small">${Math.round(g.progressPct)}% complete · ${g.members.length} members</div></div>
        <span class="pts">${g.score}</span></div>`).join('') || '<p class="empty">No groups yet.</p>'}`;
}

function participantsHtml() {
  const groupOpts = (sel) =>
    `<option value="">— none —</option>` + s.groups.map((g) => `<option value="${esc(g.id)}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  const rows = s.participations.map((p) => `<tr>
      <td><strong>${esc(p.studentName)}</strong>${p.isStuck ? ' <span class="badge stuck">stuck</span>' : ''}</td>
      <td>${s.status === 'ENDED' ? esc(s.groups.find((g) => g.id === p.groupId)?.name ?? '—') : `<select data-move="${esc(p.id)}" title="Staff.moveStudent(p, g)">${groupOpts(p.groupId)}</select>`}</td>
      ${s.tasks.map((t) => {
        const pr = p.progress[t.id];
        const st = pr?.status ?? 'NOT_STARTED';
        const stuck = st === 'IN_PROGRESS' && pr.durationMinutes >= s.stuckThresholdMinutes;
        return `<td class="cell-status" title="${esc(t.title)}: ${label(st)}${pr?.startedAt ? `, ${pr.durationMinutes} min` : ''}"><span class="dot ${stuck ? 'stuck' : st}"></span></td>`;
      }).join('')}
      <td class="small">${esc(p.currentTask ?? 'all done')}</td>
      <td>${p.helpsGiven}</td></tr>`);
  return `<div class="row between"><h2 style="margin:0">Participants (${s.participations.length})</h2>
      <span class="small muted"><span class="dot"></span> not started <span class="dot IN_PROGRESS"></span> in progress <span class="dot stuck"></span> stuck <span class="dot COMPLETED"></span> done</span></div>
    <div class="table-wrap"><table style="margin-top:8px"><thead><tr><th>Student</th><th>Group</th>
      ${s.tasks.map((t) => `<th class="cell-status" title="${esc(t.title)}">T${t.position}</th>`).join('')}<th>Current task</th><th>Helps</th></tr></thead>
      <tbody>${rows.join('') || `<tr><td colspan="${s.tasks.length + 4}" class="empty">Waiting for students to join with code ${esc(s.joinCode ?? '')}…</td></tr>`}</tbody></table></div>`;
}

function tasksHtml() {
  const editable = s.status !== 'ENDED';
  return `<h2>Tasks (${s.tasks.length})</h2>
    <ul class="list">${s.tasks.map((t, i) => `<li>
        <div class="row between"><strong>${t.position}. ${esc(t.title)}</strong>
          ${editable ? `<span class="row" style="gap:4px">
            <button class="small" data-action="taskMove" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="small" data-action="taskMove" data-i="${i}" data-dir="1" ${i === s.tasks.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="small danger" data-action="taskRemove" data-task="${esc(t.id)}">✕</button></span>` : ''}</div>
        <div class="small muted">~${t.estimatedMinutes} min${t.fromTemplate ? ` · from “${esc(t.fromTemplate)}”` : ''}
          ${s.status !== 'DRAFT' ? ` · ${t.inProgressCount} in progress · ${t.completedCount} done · <span style="color:var(--bad)">${t.stuckCount} stuck</span>` : ''}</div>
        ${t.completionCriteria ? `<div class="small">✔ ${esc(t.completionCriteria)}</div>` : ''}</li>`).join('') || '<li class="empty">No tasks yet. Import a lesson plan or add task templates.</li>'}</ul>`;
}

function taskFormsHtml() {
  const lib = s.library;
  return `<form class="inline" data-action="importPlan" style="margin-top:12px">
      <label>Import lesson plan</label>
      <select name="lessonPlanId">${lib.lessonPlans.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${p.tasks.length} tasks)</option>`).join('')}</select>
      <button class="primary" ${lib.lessonPlans.length ? '' : 'disabled'}>Import</button></form>
    <form class="inline" data-action="addTask" style="margin-top:8px">
      <label>Add task</label>
      <select name="taskTemplateId">${lib.taskTemplates.map((t) => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select>
      <input name="position" type="number" min="1" placeholder="pos" style="width:70px;flex:0 0 70px" />
      <button ${lib.taskTemplates.length ? '' : 'disabled'}>Add</button></form>`;
}

function groupsHtml() {
  const editable = s.status !== 'ENDED';
  return `<h2>Groups (${s.groups.length})</h2>
    <ul class="list">${s.groups.map((g) => `<li>
        <div class="row between"><strong>${esc(g.name)}</strong>
          <span class="row" style="gap:6px"><span class="badge">${g.score} pts</span>${g.isOpenToJoin ? '' : '<span class="badge ENDED">closed</span>'}
          ${editable ? `<button class="small danger" data-action="groupRemove" data-group="${esc(g.id)}">✕</button>` : ''}</span></div>
        <div class="small muted">${g.members.map((m) => esc(m.name)).join(', ') || 'no members'}</div></li>`).join('') || '<li class="empty">No groups yet.</li>'}</ul>`;
}

function groupFormsHtml() {
  const layouts = s.library.groupLayouts;
  return `<form class="inline" data-action="addGroup" style="margin-top:12px">
      <input name="name" placeholder="Group name" required />
      <label class="row" style="gap:4px"><input type="checkbox" name="isOpenToJoin" checked /> open to join</label>
      <button>Add group</button></form>
    <form class="inline" data-action="randomize" style="margin-top:8px">
      <label>Randomize, size</label><input name="groupSize" type="number" min="1" value="3" style="width:70px;flex:0 0 70px" />
      <button title="Replaces all groups; existing group points are discarded">Randomize</button></form>
    ${layouts.length ? `<form class="inline" data-action="applyLayout" style="margin-top:8px">
      <label>Apply layout</label><select name="groupLayoutId">${layouts.map((l) => `<option value="${esc(l.id)}">${esc(l.name)} (${l.groups.length} groups)</option>`).join('')}</select>
      <button>Apply</button></form>` : ''}`;
}

function settingsHtml() {
  const dis = s.status === 'ENDED' ? 'disabled' : '';
  return `<h2>Settings</h2>
    <form class="stack" data-action="settings">
      <label>Stuck after (minutes in progress)<br/><input name="stuckThresholdMinutes" type="number" min="0" value="${s.stuckThresholdMinutes}" ${dis} /></label>
      <label>Bottleneck when ≥ % of participants stuck<br/><input name="bottleneckThresholdPct" type="number" min="1" max="100" value="${s.bottleneckThresholdPct}" ${dis} /></label>
      <label>Leaderboard shows top N groups<br/><input name="leaderboardTopN" type="number" min="1" value="${s.leaderboardTopN}" ${dis} /></label>
      <label class="row" style="gap:6px"><input type="checkbox" name="allowSelfSelectGroups" ${s.allowSelfSelectGroups ? 'checked' : ''} ${dis} /> Students may pick their own group</label>
      <button ${dis}>Save settings</button>
    </form>`;
}

function saveHtml() {
  return `<h2>Session ended. Save it for next time.</h2>
    <div class="grid">
      <form class="inline" data-action="savePlan"><input name="name" placeholder="Lesson plan name" value="${esc(s.title)} plan" required />
        <button class="primary" title="Session.saveAsLessonPlan(name)">Save as lesson plan</button></form>
      <form class="inline" data-action="saveLayout"><input name="name" placeholder="Group layout name" value="${esc(s.title)} groups" required />
        <button class="primary" ${s.groups.length ? '' : 'disabled'} title="Session.saveGroupLayout(name)">Save group layout</button></form>
    </div>
    <p class="muted small" style="margin-top:8px">Saved templates appear in your <a href="/staff.html">template library</a>.</p>`;
}

// ---------- actions ----------
const post = (path, body) => api('POST', `/sessions/${id}${path}`, body);
const after = refresh;

onAction(document.body, {
  start: () => act(() => post('/start'), after, 'Session started'),
  end: () => confirm('End this session?') && act(() => post('/end'), after, 'Session ended'),
  claim: (ds) => act(() => post(`/help/${ds.req}/claim`), after, 'Claimed'),
  claimNext: () => act(() => post('/help/claim-next'), after, 'Claimed next request'),
  resolve: (ds) => act(() => post(`/help/${ds.req}/resolve`), after, 'Resolved'),
  taskMove: (ds) => {
    const ids = s.tasks.map((t) => t.id);
    const i = Number(ds.i), j = i + Number(ds.dir);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(() => post('/tasks/reorder', { taskIds: ids }), after);
  },
  taskRemove: (ds) => confirm('Remove this task (and any progress on it)?') && act(() => api('DELETE', `/sessions/${id}/tasks/${ds.task}`), after),
  importPlan: (d) => act(() => post('/import-plan', d), after, 'Lesson plan imported'),
  addTask: (d) => act(() => post('/tasks', { taskTemplateId: d.taskTemplateId, position: d.position || undefined }), after),
  addGroup: (d, form) => act(() => post('/groups', { name: d.name, isOpenToJoin: d.isOpenToJoin === 'on' }), () => { form.reset(); return after(); }),
  groupRemove: (ds) => act(() => api('DELETE', `/sessions/${id}/groups/${ds.group}`), after),
  randomize: (d) =>
    (!s.groups.length || confirm('Replace all groups? Points earned by current groups are discarded.')) &&
    act(() => post('/groups/randomize', d), after, 'Groups randomized'),
  applyLayout: (d) => act(() => post('/apply-layout', d), after, 'Layout applied'),
  settings: (d) =>
    act(() => api('PATCH', `/sessions/${id}/settings`, { ...d, allowSelfSelectGroups: d.allowSelfSelectGroups === 'on' }), () => { document.activeElement?.blur(); return after(); }, 'Settings saved'),
  savePlan: (d) => act(() => post('/save-plan', d), after, (t) => `Saved lesson plan “${t.name}”`),
  saveLayout: (d) => act(() => post('/save-layout', d), after, (t) => `Saved group layout “${t.name}”`),
});

// <select> changes: move a participant, or assign a help request to a staff member.
document.body.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.dataset.move !== undefined) {
    act(() => post('/move', { participationId: el.dataset.move, groupId: el.value || null }), () => { el.blur(); return after(); }, 'Student moved');
  } else if (el.dataset.assign && el.value) {
    act(() => post(`/help/${el.dataset.assign}/assign`, { staffId: el.value }), () => { el.blur(); return after(); }, 'Assigned');
  }
});

poll(refresh, 3000);
