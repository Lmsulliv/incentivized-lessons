import { api, esc, act, poll, renderInto, requireUser, onAction, fmtTime } from '/api.js';

await requireUser('Staff');
let home;

async function refresh() {
  home = await api('GET', '/staff/home');
  renderInto('courses', home.courses.length ? home.courses.map(courseCard).join('') : '<div class="card empty">No courses yet.</div>');
  renderInto('library', libraryHtml());
  renderInto('newPlan', newPlanHtml());
}

function courseCard(c) {
  const enrolled = new Set(c.roster.map((s) => s.id));
  const notEnrolled = home.allStudents.filter((s) => !enrolled.has(s.id));
  const staffIds = new Set([c.instructor?.id, ...c.assistants.map((a) => a.id)]);
  const otherStaff = home.allStaff.filter((s) => !staffIds.has(s.id));
  return `<div class="card">
    <div class="row between"><h2 style="margin:0">${esc(c.name)}</h2><span class="badge">${esc(c.relation)}</span></div>
    <p class="muted small">Code <strong class="mono">${esc(c.code)}</strong> · ${esc(c.term || 'no term')} ·
      Enroll code <strong class="mono">${esc(c.enrollCode)}</strong> · Instructor ${esc(c.instructor?.displayName ?? '—')}
      · TAs: ${c.assistants.map((a) => esc(a.displayName)).join(', ') || 'none'}</p>

    <h3>Sessions <span class="muted small">Course.getSessions()</span></h3>
    <ul class="list">${c.sessions.map((s) => `<li class="row between">
        <span>${esc(s.title)} <span class="badge ${esc(s.status)}">${esc(s.status)}</span>${s.joinCode ? ` <span class="mono small">${esc(s.joinCode)}</span>` : ''}</span>
        <a class="btn" href="/session.html?id=${esc(s.id)}">Open</a></li>`).join('') || '<li class="empty">No sessions yet.</li>'}</ul>
    <form class="inline" data-action="createSession" data-course="${esc(c.id)}" style="margin-top:8px">
      <input name="title" placeholder="New session title, e.g. Week 3 Lab" required />
      <button class="primary">Create session</button>
    </form>

    <h3>Roster (${c.roster.length}) <span class="muted small">Course.getRoster()</span></h3>
    <ul class="list">${c.roster.map((s) => `<li class="row between"><span>${esc(s.displayName)} <span class="muted small">${esc(s.email)}</span></span>
        <button class="small danger" data-action="drop" data-course="${esc(c.id)}" data-student="${esc(s.id)}">Drop</button></li>`).join('') || '<li class="empty">No students enrolled.</li>'}</ul>
    ${notEnrolled.length ? `<form data-action="enroll" data-course="${esc(c.id)}" style="margin-top:8px">
        <label>Enroll students <span class="small">Staff.enrollStudents(c, students)</span></label>
        <div class="row" style="margin:6px 0">${notEnrolled.map((s) => `<label class="row" style="gap:4px;color:var(--ink)"><input type="checkbox" name="s_${esc(s.id)}" value="${esc(s.id)}" checked /> ${esc(s.displayName)}</label>`).join('')}</div>
        <button class="primary">Enroll selected</button></form>` : ''}
    ${otherStaff.length && c.relation === 'teaches' ? `<form class="inline" data-action="addAssistant" data-course="${esc(c.id)}" style="margin-top:10px">
        <label>Add assistant</label><select name="staffId">${otherStaff.map((s) => `<option value="${esc(s.id)}">${esc(s.displayName)}</option>`).join('')}</select>
        <button>Add TA</button></form>` : ''}
  </div>`;
}

function libraryHtml() {
  const by = (k) => home.templates.filter((t) => t.kind === k);
  const tasks = by('TaskTemplate');
  const plans = by('LessonPlan');
  const layouts = by('GroupLayout');
  const used = (t) => `<span class="muted small">created ${fmtTime(t.createdAt)} · last used ${fmtTime(t.lastUsedAt)}</span>`;
  const dup = (t) => `<button class="small" data-action="duplicate" data-id="${esc(t.id)}" title="Template.duplicate()">Duplicate</button>`;
  return `<h2>Template library <span class="muted small">Staff owns Template</span></h2>
    <h3>Task templates</h3>
    <ul class="list">${tasks.map((t) => `<li class="row between"><span><strong>${esc(t.title)}</strong> <span class="muted small">~${t.estimatedMinutes} min</span><br/>${used(t)}</span>${dup(t)}</li>`).join('') || '<li class="empty">None</li>'}</ul>
    <h3>Lesson plans</h3>
    <ul class="list">${plans.map((p) => `<li>
        <div class="row between"><strong>${esc(p.name)}</strong><span class="row">${dup(p)}</span></div>
        <div>${used(p)}</div>
        <ol style="margin:6px 0 6px 18px;padding:0">${p.tasks.map((t, i) => `<li class="row between">${esc(t.title)}
          <span><button class="small" data-action="planMove" data-plan="${esc(p.id)}" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="small" data-action="planMove" data-plan="${esc(p.id)}" data-i="${i}" data-dir="1" ${i === p.tasks.length - 1 ? 'disabled' : ''}>↓</button></span></li>`).join('')}</ol>
        ${tasks.some((t) => !p.tasks.find((x) => x.id === t.id)) ? `<form class="inline" data-action="planAdd" data-plan="${esc(p.id)}">
          <select name="taskTemplateId">${tasks.filter((t) => !p.tasks.find((x) => x.id === t.id)).map((t) => `<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select>
          <input name="position" type="number" min="1" placeholder="pos" style="width:70px;flex:0 0 70px" />
          <button class="small">Add task</button></form>` : ''}
      </li>`).join('') || '<li class="empty">None</li>'}</ul>
    <h3>Group layouts</h3>
    <ul class="list">${layouts.map((l) => `<li><div class="row between"><strong>${esc(l.name)}</strong>${dup(l)}</div>
        <div class="muted small">${l.course ? `saved for ${esc(l.course.code)} · ` : ''}${l.groups.map((g) => `${esc(g.name)}: ${g.members.map(esc).join(', ') || '—'}`).join(' · ')}</div>
        <div>${used(l)}</div></li>`).join('') || '<li class="empty">None yet. Save one from an ended session.</li>'}</ul>`;
}

function newPlanHtml() {
  const tasks = home.templates.filter((t) => t.kind === 'TaskTemplate');
  return `<h2>New lesson plan <span class="muted small">LessonPlan.addTask(t, position)</span></h2>
    <form class="stack" data-action="createPlan">
      <input name="name" placeholder="Lesson plan name" required style="width:100%" />
      <div class="row">${tasks.map((t) => `<label class="row" style="gap:4px;color:var(--ink)"><input type="checkbox" name="t_${esc(t.id)}" value="${esc(t.id)}" /> ${esc(t.title)}</label>`).join('')}</div>
      <button class="primary">Create lesson plan</button>
    </form>`;
}

const checkedValues = (data, prefix) => Object.entries(data).filter(([k]) => k.startsWith(prefix)).map(([, v]) => v);
const force = async () => {
  for (const id of ['courses', 'library', 'newPlan']) renderInto(id, '', { force: true });
  await refresh();
};

onAction(document.body, {
  createCourse: (d, form) => act(() => api('POST', '/courses', d), () => { form.reset(); return force(); }, 'Course created'),
  createSession: (d, form) =>
    act(() => api('POST', `/courses/${form.dataset.course}/sessions`, d), (r) => (location.href = `/session.html?id=${r.id}`)),
  enroll: (d, form) =>
    act(() => api('POST', `/courses/${form.dataset.course}/enroll`, { studentIds: checkedValues(d, 's_') }), force, 'Students enrolled'),
  drop: (ds) => act(() => api('POST', `/courses/${ds.course}/drop`, { studentId: ds.student }), force, 'Student dropped'),
  addAssistant: (d, form) => act(() => api('POST', `/courses/${form.dataset.course}/assistants`, d), force, 'Assistant added'),
  createTask: (d, form) => act(() => api('POST', '/templates/task', d), () => { form.reset(); return force(); }, 'Task template created'),
  createPlan: (d, form) =>
    act(() => api('POST', '/templates/lesson-plan', { name: d.name, taskTemplateIds: checkedValues(d, 't_') }), () => { form.reset(); return force(); }, 'Lesson plan created'),
  planAdd: (d, form) =>
    act(() => api('POST', `/templates/${form.dataset.plan}/tasks`, { taskTemplateId: d.taskTemplateId, position: d.position || undefined }), force),
  planMove: (ds) => {
    const plan = home.templates.find((t) => t.id === ds.plan);
    const ids = plan.tasks.map((t) => t.id);
    const i = Number(ds.i), j = i + Number(ds.dir);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act(() => api('POST', `/templates/${ds.plan}/reorder`, { taskTemplateIds: ids }), force);
  },
  duplicate: (ds) => act(() => api('POST', `/templates/${ds.id}/duplicate`), force, 'Duplicated'),
});

poll(refresh, 5000);
