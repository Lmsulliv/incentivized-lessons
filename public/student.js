import { api, esc, act, poll, renderInto, requireUser, onAction, fmtTime, minutesAgo, label, medal } from '/api.js';

await requireUser('Student');
const params = new URLSearchParams(location.search);
const sessionId = params.get('session');

const JOIN_MESSAGES = {
  JOINED: 'You joined the group',
  ALREADY_MEMBER: 'You are already in that group',
  GROUP_CLOSED: 'That group is closed to new members',
  SELF_SELECT_DISABLED: 'Your instructor assigns groups for this session',
  SESSION_NOT_ACTIVE: 'The session is not active',
};

// =============== home ===============
async function refreshHome() {
  const h = await api('GET', '/student/home');
  const live = h.participations.filter((p) => p.status === 'ACTIVE');
  const past = h.participations.filter((p) => p.status !== 'ACTIVE');
  renderInto('mySessions', `<h2>My sessions</h2>
    <ul class="list">${live.map((p) => `<li class="row between"><span>${esc(p.courseCode)} · <strong>${esc(p.title)}</strong> <span class="badge ACTIVE">live</span></span>
      <a class="btn" href="/student.html?session=${esc(p.sessionId)}">Open</a></li>`).join('') || '<li class="empty">No live sessions joined. Enter a join code above.</li>'}
    ${past.map((p) => `<li class="row between"><span>${esc(p.courseCode)} · ${esc(p.title)} <span class="badge ${esc(p.status)}">${esc(p.status)}</span></span>
      <a class="btn" href="/student.html?session=${esc(p.sessionId)}">View</a></li>`).join('')}</ul>
    <p class="muted small">Total helps given across sessions: <strong>${h.totalHelpsGiven}</strong> <span class="small">(Student.getTotalHelpsGiven())</span></p>`);
  renderInto('myCourses', `<h2>My courses <span class="muted small">Student.getCourses()</span></h2>
    <ul class="list">${h.courses.map((c) => `<li><strong>${esc(c.code)}</strong> ${esc(c.name)} <span class="muted small">${esc(c.term)}</span>
      <div class="small muted">${c.sessions.map((x) => `${esc(x.title)} <span class="badge ${esc(x.status)}">${esc(x.status)}</span>`).join(' ') || 'No sessions yet'}</div></li>`).join('') || '<li class="empty">Not enrolled in any course.</li>'}</ul>`);
}

async function joinSession(code) {
  return act(() => api('POST', '/student/join-session', { joinCode: code }), (r) => (location.href = `/student.html?session=${r.sessionId}`));
}

// =============== session ===============
let s;
async function refreshSession() {
  try {
    s = await api('GET', `/student/sessions/${sessionId}`);
  } catch (e) {
    renderInto('sHead', `<p class="alert">${esc(e.message)}</p><p><a href="/student.html">Back</a></p>`);
    return;
  }
  document.title = `${s.title} · Student`;
  const active = s.isActive;
  const cur = s.tasks.find((t) => t.id === s.me.currentTaskId);
  const done = s.tasks.filter((t) => s.me.progress[t.id]?.status === 'COMPLETED').length;
  const myGroup = s.groups.find((g) => g.id === s.me.groupId);

  renderInto('sHead', `<div class="row between"><div>
      <div class="muted small">${esc(s.course.code)} · ${esc(s.course.name)}</div>
      <h1>${esc(s.title)} <span class="badge ${esc(s.status)}">${esc(s.status)}</span></h1>
      <div class="small">Group: <strong>${esc(s.me.groupName ?? 'none yet')}</strong>${myGroup ? ` (${myGroup.score} pts)` : ''}
        · ${done}/${s.tasks.length} tasks done · Current: <strong>${esc(cur?.title ?? 'all done 🎉')}</strong>
        · Helps given: ${s.me.helpsGiven}</div></div>
      <a class="btn" href="/student.html">All sessions</a></div>
    ${!active ? '<p class="alert" style="margin-top:8px">This session is not active. Progress is read-only.</p>' : ''}
    ${active && !s.me.groupId ? '<p class="alert" style="margin-top:8px">Join a group to start earning points for your team.</p>' : ''}
    <p class="muted small" style="margin-top:6px">${esc(s.rules)}</p>`);

  renderInto('sTasks', `<h2>Tasks</h2>${s.tasks.map((t) => taskHtml(t, active)).join('')}`);

  renderInto('sGroups', `<h2>Groups ${s.allowSelfSelectGroups ? '' : '<span class="muted small">assigned by staff</span>'}</h2>
    <ul class="list">${s.groups.map((g) => `<li class="row between">
        <span><strong>${esc(g.name)}</strong>${g.id === s.me.groupId ? ' <span class="badge JOINED">your group</span>' : ''}${g.isOpenToJoin ? '' : ' <span class="badge ENDED">closed</span>'}
          <div class="small muted">${g.members.map((m) => esc(m.name)).join(', ') || 'empty'}</div></span>
        ${active && g.id !== s.me.groupId ? `<button class="small primary" data-action="joinGroup" data-group="${esc(g.id)}">Join</button>` : ''}</li>`).join('') || '<li class="empty">No groups yet. Your instructor will add them.</li>'}</ul>`);

  renderInto('sLeaderboard', `<h2>Leaderboard</h2>${s.leaderboard.map((g, i) => `<div class="leader"><span class="rank">${medal(i)}</span>
      <div style="flex:1"><strong>${esc(g.name)}</strong>${g.id === s.me.groupId ? ' <span class="badge JOINED">you</span>' : ''}
      <div class="bar"><span style="width:${g.progressPct}%"></span></div></div><span class="pts">${g.score}</span></div>`).join('') || '<p class="empty">No groups yet.</p>'}`);

  renderInto('sCredit', `<h2>Credit a helper <span class="muted small">Participation.creditHelper(helper)</span></h2>
    <p class="small muted">Did a classmate help you? Credit them and their group earns points.</p>
    <form class="inline" data-action="credit">
      <select name="helperId" ${active ? '' : 'disabled'}>${s.peers.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}${p.groupName ? ` (${esc(p.groupName)})` : ''}</option>`).join('') || '<option value="">No classmates yet</option>'}</select>
      <button class="primary" ${active && s.peers.length ? '' : 'disabled'}>👏 Credit</button></form>`);

  renderInto('sHelp', `<h2>My help requests</h2>
    <ul class="list">${s.me.helpRequests.map((r) => `<li class="row between"><span>${r.task ? esc(r.task.title) : 'General'} <span class="badge ${esc(r.status)}">${esc(r.status)}</span>
        <div class="small muted">asked ${fmtTime(r.createdAt)}${r.claimedBy ? ` · ${esc(r.claimedBy.displayName)} is on the way` : r.status === 'OPEN' ? ` · waiting ${minutesAgo(r.createdAt)} min` : ''}</div></span>
        ${active && (r.status === 'OPEN' || r.status === 'CLAIMED') ? `<button class="small" data-action="cancelHelp" data-req="${esc(r.id)}">Cancel</button>` : ''}</li>`).join('') || '<li class="empty">None. Use “Request help” on a task.</li>'}</ul>`);
}

function taskHtml(t, active) {
  const pr = s.me.progress[t.id];
  const st = pr?.status ?? 'NOT_STARTED';
  const openReq = s.me.helpRequests.find((r) => r.task?.id === t.id && (r.status === 'OPEN' || r.status === 'CLAIMED'));
  const seg = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED']
    .map((v) => `<button class="${v === st ? 'on' : ''}" data-action="status" data-task="${esc(t.id)}" data-status="${v}" ${active ? '' : 'disabled'}>${label(v)}</button>`)
    .join('');
  return `<div class="task ${t.id === s.me.currentTaskId ? 'current' : ''}">
    <div class="row between"><strong>${t.position}. ${esc(t.title)}</strong><span class="badge ${esc(st)}">${label(st)}</span></div>
    <div class="small">${esc(t.description)}</div>
    ${t.completionCriteria ? `<div class="small muted">✔ Done when: ${esc(t.completionCriteria)}</div>` : ''}
    <div class="small muted">Estimated ${t.estimatedMinutes} min${pr?.startedAt ? ` · ${pr.durationMinutes} min so far` : ''}</div>
    <div class="row" style="margin-top:8px"><span class="seg">${seg}</span><span class="spacer"></span>
      ${openReq ? `<span class="badge ${esc(openReq.status)}">help ${label(openReq.status)}</span>`
        : `<button class="small" data-action="help" data-task="${esc(t.id)}" ${active ? '' : 'disabled'}>✋ Request help</button>`}</div>
  </div>`;
}

const post = (path, body) => api('POST', `/student/sessions/${sessionId}${path}`, body);

onAction(document.body, {
  joinSession: (d) => joinSession(d.joinCode),
  joinCourse: (d, form) => act(() => api('POST', '/student/join-course', d), () => { form.reset(); return refreshHome(); }, 'Enrolled!'),
  joinGroup: (ds) =>
    act(() => post('/group', { groupId: ds.group }), refreshSession, (r) => JOIN_MESSAGES[r.result] ?? r.result),
  status: (ds) => act(() => post('/progress', { taskId: ds.task, status: ds.status }), refreshSession),
  help: (ds) => act(() => post('/help', { taskId: ds.task }), refreshSession, 'Help requested, staff will see it in the queue'),
  cancelHelp: (ds) => act(() => post(`/help/${ds.req}/cancel`), refreshSession, 'Request cancelled'),
  credit: (d) =>
    act(() => post('/credit', d), (r) => { document.activeElement?.blur(); return refreshSession(r); }, (r) => (r.credited ? 'Thanks sent! Helper credited.' : 'Could not credit that helper')),
});

if (sessionId) {
  document.getElementById('sessionView').hidden = false;
  poll(refreshSession, 3000);
} else {
  document.getElementById('homeView').hidden = false;
  poll(refreshHome, 5000);
  const code = params.get('code');
  if (code) {
    document.getElementById('joinCode').value = code;
    joinSession(code); // arrived via the QR / join URL
  }
}
