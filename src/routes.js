// REST API. Each handler resolves ids to domain objects, checks the caller, and calls
// the matching diagram method. No domain rules live here.
import express from 'express';
import { Staff, Student } from './domain/User.js';
import { TaskTemplate, LessonPlan, GroupLayout } from './domain/Template.js';
import { Group } from './domain/Group.js';
import * as dto from './serialize.js';
import { store } from './store.js';

export const router = express.Router();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Runs a synchronous handler, returning its value as JSON or a {error} with 4xx. */
const wrap = (fn) => (req, res) => {
  try {
    const out = fn(req, res);
    res.json(out ?? { ok: true });
  } catch (e) {
    res.status(e.status ?? 400).json({ error: e.message });
  }
};

// "Sign in as": the browser tab sends the chosen user id in a header. No real auth.
router.use((req, _res, next) => {
  req.user = store.findUser(req.get('X-User-Id'));
  next();
});

function asStaff(req) {
  if (!(req.user instanceof Staff)) throw new HttpError(401, 'Sign in as a staff member first');
  return req.user;
}
function asStudent(req) {
  if (!(req.user instanceof Student)) throw new HttpError(401, 'Sign in as a student first');
  return req.user;
}
function must(x, what) {
  if (!x) throw new HttpError(404, `${what} not found`);
  return x;
}
function courseFor(st, id) {
  const c = must(store.findCourse(id), 'Course');
  if (!st.coursesTaught.includes(c) && !st.coursesAssisted.includes(c)) {
    throw new HttpError(403, `${st.displayName} does not teach or assist ${c.name}`);
  }
  return c;
}
/** Staff session routes use Staff.viewDashboard(ses) as the access check. */
function staffSession(req) {
  const st = asStaff(req);
  const ses = must(store.findSession(req.params.id), 'Session');
  st.viewDashboard(ses);
  return { st, ses };
}
function ownTemplate(st, id, Kind) {
  const t = st.templates.find((x) => x.id === id && x instanceof Kind);
  return must(t, Kind.name);
}
function taskOf(ses, id) {
  return must(ses.tasks.find((t) => t.id === id), 'Task');
}
function groupOf(ses, id) {
  return must(ses.groups.find((g) => g.id === id), 'Group');
}
function requestOf(ses, id) {
  return must(ses.helpQueue.requests.find((r) => r.id === id), 'Help request');
}
function myParticipation(req) {
  const s = asStudent(req);
  const ses = must(store.findSession(req.params.id), 'Session');
  const p = must(s.participations.find((x) => x.session === ses), 'Your participation in this session');
  return { s, ses, p };
}
const int = (v, name) => {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a whole number`);
  return n;
};

// ---------- users ----------
router.get('/users', wrap(() => store.users.map(dto.user)));
router.get('/me', wrap((req) => (req.user ? dto.user(req.user) : null)));

// ---------- staff: courses ----------
router.get('/staff/home', wrap((req) => dto.staffHome(asStaff(req))));

router.post('/courses', wrap((req) => {
  const c = asStaff(req).createCourse(req.body.name, req.body.term);
  return dto.course(c);
}));

router.post('/courses/:id/enroll', wrap((req) => {
  const st = asStaff(req);
  const c = courseFor(st, req.params.id);
  const ids = req.body.studentIds ?? [];
  const students = ids.map((id) => {
    const u = store.findUser(id);
    if (!(u instanceof Student)) throw new Error(`Student ${id} not found`);
    return u;
  });
  st.enrollStudents(c, students);
  return dto.course(c);
}));

router.post('/courses/:id/drop', wrap((req) => {
  const c = courseFor(asStaff(req), req.params.id);
  const s = store.findUser(req.body.studentId);
  if (!(s instanceof Student)) throw new Error('Student not found');
  c.drop(s);
  return dto.course(c);
}));

router.post('/courses/:id/assistants', wrap((req) => {
  const c = courseFor(asStaff(req), req.params.id);
  const s = store.findUser(req.body.staffId);
  if (!(s instanceof Staff)) throw new Error('Staff member not found');
  c.addAssistant(s);
  return dto.course(c);
}));

router.post('/courses/:id/sessions', wrap((req) => {
  const st = asStaff(req);
  const ses = st.createSession(courseFor(st, req.params.id), req.body.title);
  return { id: ses.id };
}));

// ---------- staff: templates ----------
router.post('/templates/task', wrap((req) => {
  const st = asStaff(req);
  const b = req.body;
  const t = new TaskTemplate(b.name || b.title, b.title, b.description, b.completionCriteria, b.estimatedMinutes);
  st.createTemplate(t);
  return dto.template(t);
}));

router.post('/templates/lesson-plan', wrap((req) => {
  const st = asStaff(req);
  const ids = req.body.taskTemplateIds ?? [];
  if (ids.length === 0) throw new Error('A lesson plan needs at least one task (LessonPlan o-- 1..* TaskTemplate)');
  const tasks = ids.map((id) => ownTemplate(st, id, TaskTemplate));
  const plan = new LessonPlan(req.body.name);
  tasks.forEach((t, i) => plan.addTask(t, i + 1));
  st.createTemplate(plan);
  return dto.template(plan);
}));

router.post('/templates/:tid/tasks', wrap((req) => {
  const st = asStaff(req);
  const plan = ownTemplate(st, req.params.tid, LessonPlan);
  const t = ownTemplate(st, req.body.taskTemplateId, TaskTemplate);
  plan.addTask(t, req.body.position ?? plan.taskTemplates.length + 1);
  return dto.template(plan);
}));

router.post('/templates/:tid/reorder', wrap((req) => {
  const st = asStaff(req);
  const plan = ownTemplate(st, req.params.tid, LessonPlan);
  const order = (req.body.taskTemplateIds ?? []).map((id) =>
    must(plan.taskTemplates.find((t) => t.id === id), 'Task template'),
  );
  plan.reorderTasks(order);
  return dto.template(plan);
}));

router.post('/templates/:tid/duplicate', wrap((req) => {
  const st = asStaff(req);
  const t = must(st.templates.find((x) => x.id === req.params.tid), 'Template');
  const copy = t.duplicate();
  st.createTemplate(copy);
  return dto.template(copy);
}));

// ---------- staff: session setup ----------
router.get('/sessions/:id/dashboard', wrap((req) => {
  const { st, ses } = staffSession(req);
  return dto.sessionForStaff(ses, st);
}));

// The diagram gives these four attributes no setter; staff edit them directly (see ADDITIONS.md).
router.patch('/sessions/:id/settings', wrap((req) => {
  const { ses } = staffSession(req);
  const b = req.body;
  if (b.stuckThresholdMinutes !== undefined) ses.stuckThresholdMinutes = Math.max(0, int(b.stuckThresholdMinutes, 'Stuck threshold'));
  if (b.bottleneckThresholdPct !== undefined) ses.bottleneckThresholdPct = Math.min(100, Math.max(1, int(b.bottleneckThresholdPct, 'Bottleneck %')));
  if (b.leaderboardTopN !== undefined) ses.leaderboardTopN = Math.max(1, int(b.leaderboardTopN, 'Leaderboard size'));
  if (b.allowSelfSelectGroups !== undefined) ses.allowSelfSelectGroups = Boolean(b.allowSelfSelectGroups);
  return { ok: true };
}));

router.post('/sessions/:id/tasks', wrap((req) => {
  const { st, ses } = staffSession(req);
  const t = ownTemplate(st, req.body.taskTemplateId, TaskTemplate);
  ses.addTask(t, req.body.position ?? ses.tasks.length + 1);
}));

router.delete('/sessions/:id/tasks/:taskId', wrap((req) => {
  const { ses } = staffSession(req);
  ses.removeTask(taskOf(ses, req.params.taskId));
}));

router.post('/sessions/:id/tasks/reorder', wrap((req) => {
  const { ses } = staffSession(req);
  ses.reorderTasks((req.body.taskIds ?? []).map((id) => taskOf(ses, id)));
}));

router.post('/sessions/:id/import-plan', wrap((req) => {
  const { st, ses } = staffSession(req);
  ownTemplate(st, req.body.lessonPlanId, LessonPlan).applyTo(ses);
}));

router.post('/sessions/:id/apply-layout', wrap((req) => {
  const { st, ses } = staffSession(req);
  const layout =
    st.templates.find((t) => t.id === req.body.groupLayoutId && t instanceof GroupLayout) ??
    ses.course.groupLayouts.find((t) => t.id === req.body.groupLayoutId);
  must(layout, 'Group layout').applyTo(ses);
}));

router.post('/sessions/:id/groups', wrap((req) => {
  const { ses } = staffSession(req);
  ses.addGroup(new Group(req.body.name, req.body.isOpenToJoin ?? true));
}));

router.delete('/sessions/:id/groups/:groupId', wrap((req) => {
  const { ses } = staffSession(req);
  ses.removeGroup(groupOf(ses, req.params.groupId));
}));

router.post('/sessions/:id/groups/randomize', wrap((req) => {
  const { ses } = staffSession(req);
  ses.randomizeGroups(int(req.body.groupSize, 'Group size'));
}));

router.post('/sessions/:id/start', wrap((req) => {
  const { st, ses } = staffSession(req);
  st.startSession(ses);
}));

router.post('/sessions/:id/end', wrap((req) => {
  const { st, ses } = staffSession(req);
  st.endSession(ses);
}));

router.post('/sessions/:id/save-plan', wrap((req) => {
  const { st, ses } = staffSession(req);
  const plan = ses.saveAsLessonPlan(req.body.name);
  st.createTemplate(plan); // Staff "1" --> Template : owns
  return dto.template(plan);
}));

router.post('/sessions/:id/save-layout', wrap((req) => {
  const { st, ses } = staffSession(req);
  const layout = ses.saveGroupLayout(req.body.name);
  st.createTemplate(layout);
  return dto.template(layout);
}));

// ---------- staff: live dashboard actions ----------
router.post('/sessions/:id/move', wrap((req) => {
  const { st, ses } = staffSession(req);
  const p = must(ses.participations.find((x) => x.id === req.body.participationId), 'Participant');
  const g = req.body.groupId ? groupOf(ses, req.body.groupId) : null;
  st.moveStudent(p, g);
}));

router.post('/sessions/:id/help/claim-next', wrap((req) => {
  const { st, ses } = staffSession(req);
  const next = ses.helpQueue.nextOpen();
  if (!next) throw new Error('No open help requests');
  st.claimHelpRequest(next);
}));

router.post('/sessions/:id/help/:reqId/claim', wrap((req) => {
  const { st, ses } = staffSession(req);
  st.claimHelpRequest(requestOf(ses, req.params.reqId));
}));

router.post('/sessions/:id/help/:reqId/assign', wrap((req) => {
  const { st, ses } = staffSession(req);
  const helper = store.findUser(req.body.staffId);
  if (!(helper instanceof Staff)) throw new Error('Staff member not found');
  st.assignHelpRequest(requestOf(ses, req.params.reqId), helper);
}));

router.post('/sessions/:id/help/:reqId/resolve', wrap((req) => {
  const { st, ses } = staffSession(req);
  st.resolveHelpRequest(requestOf(ses, req.params.reqId));
}));

// ---------- student ----------
router.get('/student/home', wrap((req) => dto.studentHome(asStudent(req))));

router.post('/student/join-course', wrap((req) => {
  asStudent(req).joinCourse(req.body.enrollCode);
}));

router.post('/student/join-session', wrap((req) => {
  const s = asStudent(req);
  s.joinSession(req.body.joinCode); // returns void, so look the session up afterwards
  return { sessionId: store.findSessionByJoinCode(req.body.joinCode).id };
}));

router.get('/student/sessions/:id', wrap((req) => {
  const { ses, p } = myParticipation(req);
  return dto.sessionForStudent(ses, p);
}));

router.post('/student/sessions/:id/group', wrap((req) => {
  const { ses, p } = myParticipation(req);
  return { result: p.joinGroup(groupOf(ses, req.body.groupId)) };
}));

router.post('/student/sessions/:id/progress', wrap((req) => {
  const { ses, p } = myParticipation(req);
  p.updateStatus(taskOf(ses, req.body.taskId), req.body.status);
}));

router.post('/student/sessions/:id/help', wrap((req) => {
  const { ses, p } = myParticipation(req);
  const req2 = p.requestHelp(req.body.taskId ? taskOf(ses, req.body.taskId) : null);
  return { id: req2.id, status: req2.status };
}));

router.post('/student/sessions/:id/help/:reqId/cancel', wrap((req) => {
  const { p } = myParticipation(req);
  must(p.helpRequests.find((r) => r.id === req.params.reqId), 'Your help request').cancel();
}));

router.post('/student/sessions/:id/credit', wrap((req) => {
  const { ses, p } = myParticipation(req);
  const helper = ses.participations.find((x) => x.id === req.body.helperId) ?? null;
  return { credited: p.creditHelper(helper) };
}));
