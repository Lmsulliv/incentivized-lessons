// ADDITION: turns domain objects into plain JSON for the UI. The domain graph has
// two-way references (cycles), so it cannot be passed to JSON.stringify directly.
// Read-only: it only reads attributes and calls query methods.
import { Staff, Student } from './domain/User.js';
import { TaskTemplate, LessonPlan, GroupLayout } from './domain/Template.js';
import { HelpRequestStatus, ProgressStatus } from './domain/enums.js';
import { store } from './store.js';

export function user(u) {
  return {
    id: u.id,
    displayName: u.displayName,
    email: u.email,
    kind: u instanceof Staff ? 'Staff' : 'Student',
    role: u instanceof Staff ? u.role : null,
  };
}

export function course(c) {
  // teaches is navigable Staff -> Course only, so look the instructor up from the Staff side
  const instructor = store.users.find((u) => u instanceof Staff && u.coursesTaught.includes(c));
  return {
    id: c.id,
    name: c.name,
    code: c.code,
    term: c.term,
    enrollCode: c.enrollCode,
    instructor: instructor ? user(instructor) : null,
    assistants: c.assistants.map(user),
    roster: c.getRoster().map(user),
    sessions: c.getSessions().map((s) => ({ id: s.id, title: s.title, status: s.status, joinCode: s.joinCode })),
  };
}

export function template(t) {
  const base = {
    id: t.id,
    name: t.name,
    createdAt: t.createdAt,
    lastUsedAt: t.lastUsedAt,
  };
  if (t instanceof TaskTemplate) {
    return {
      ...base,
      kind: 'TaskTemplate',
      title: t.title,
      description: t.description,
      completionCriteria: t.completionCriteria,
      estimatedMinutes: t.estimatedMinutes,
    };
  }
  if (t instanceof LessonPlan) {
    return { ...base, kind: 'LessonPlan', tasks: t.taskTemplates.map((x) => ({ id: x.id, title: x.title })) };
  }
  if (t instanceof GroupLayout) {
    return {
      ...base,
      kind: 'GroupLayout',
      course: t.course ? { id: t.course.id, code: t.course.code } : null,
      groups: t.groupTemplates.map((gt) => ({ name: gt.name, members: gt.members.map((s) => s.displayName) })),
    };
  }
  return { ...base, kind: 'Template' };
}

function group(g) {
  return {
    id: g.id,
    name: g.name,
    isOpenToJoin: g.isOpenToJoin,
    score: g.getScore(),
    progressPct: g.getProgressPct(),
    members: g.members.map((p) => ({ id: p.id, name: p.student.displayName })),
  };
}

function progressMap(p) {
  const map = {};
  for (const tp of p.progresses) {
    map[tp.sessionTask.id] = {
      status: tp.status,
      startedAt: tp.startedAt,
      completedAt: tp.completedAt,
      durationMinutes: tp.getDurationMinutes(),
    };
  }
  return map;
}

function helpRequest(r) {
  return {
    id: r.id,
    status: r.status,
    createdAt: r.createdAt,
    claimedAt: r.claimedAt,
    resolvedAt: r.resolvedAt,
    studentName: r.participation.student.displayName,
    groupName: r.participation.group?.name ?? null,
    task: r.sessionTask ? { id: r.sessionTask.id, title: r.sessionTask.title, position: r.sessionTask.position } : null,
    claimedBy: r.claimedBy ? user(r.claimedBy) : null,
  };
}

function sessionCore(ses) {
  return {
    id: ses.id,
    title: ses.title,
    status: ses.status,
    isActive: ses.isActive(),
    joinCode: ses.joinCode,
    joinUrl: ses.joinUrl,
    startedAt: ses.startedAt,
    endedAt: ses.endedAt,
    stuckThresholdMinutes: ses.stuckThresholdMinutes,
    bottleneckThresholdPct: ses.bottleneckThresholdPct,
    leaderboardTopN: ses.leaderboardTopN,
    allowSelfSelectGroups: ses.allowSelfSelectGroups,
    course: { id: ses.course.id, name: ses.course.name, code: ses.course.code },
    rules: ses.scoringPolicy.describeRules(),
    tasks: ses.tasks.map((t) => ({
      id: t.id,
      position: t.position,
      title: t.title,
      description: t.description,
      completionCriteria: t.completionCriteria,
      estimatedMinutes: t.estimatedMinutes,
    })),
    groups: ses.groups.map(group),
    leaderboard: ses.getTopGroups().map(group),
  };
}

/** Everything the staff session page / live dashboard needs. */
export function sessionForStaff(ses, viewer) {
  const stuck = ses.getStuckParticipants();
  const bottlenecks = ses.getBottlenecks();
  const n = ses.participations.length;
  const threshold = ses.stuckThresholdMinutes;
  const core = sessionCore(ses);

  const staffWithAccess = store.users.filter(
    (u) =>
      u instanceof Staff &&
      (u.sessionsRun.includes(ses) || u.coursesTaught.includes(ses.course) || u.coursesAssisted.includes(ses.course)),
  );
  const ownTemplates = viewer.templates;
  const layouts = [...new Set([...ownTemplates.filter((t) => t instanceof GroupLayout), ...ses.course.groupLayouts])];

  return {
    ...core,
    qrSvg: ses.isActive() ? ses.generateQrCode() : null,
    tasks: ses.tasks.map((t, i) => ({
      ...core.tasks[i],
      stuckCount: t.getStuckCount(),
      completedCount: t.progresses.filter((tp) => tp.status === ProgressStatus.COMPLETED).length,
      inProgressCount: t.progresses.filter((tp) => tp.status === ProgressStatus.IN_PROGRESS).length,
      fromTemplate: t.sourceTemplate ? t.sourceTemplate.name : null,
    })),
    participations: ses.participations.map((p) => ({
      id: p.id,
      studentName: p.student.displayName,
      joinedAt: p.joinedAt,
      helpsGiven: p.helpsGiven,
      groupId: p.group?.id ?? null,
      currentTask: p.getCurrentTask()?.title ?? null,
      isStuck: stuck.includes(p),
      progress: progressMap(p),
    })),
    stuckParticipants: stuck.map((p) => ({
      id: p.id,
      studentName: p.student.displayName,
      groupName: p.group?.name ?? null,
      stuckOn: p.progresses
        .filter((tp) => tp.isStuck(threshold))
        .map((tp) => ({ title: tp.sessionTask.title, minutes: tp.getDurationMinutes() })),
    })),
    bottlenecks: bottlenecks.map((t) => ({
      id: t.id,
      position: t.position,
      title: t.title,
      stuckCount: t.getStuckCount(),
      pct: n ? Math.round((t.getStuckCount() / n) * 100) : 0,
    })),
    helpQueue: {
      openCount: ses.helpQueue.getOpenCount(),
      nextOpenId: ses.helpQueue.nextOpen()?.id ?? null,
      active: ses.helpQueue.requests
        .filter((r) => r.status === HelpRequestStatus.OPEN || r.status === HelpRequestStatus.CLAIMED)
        .map(helpRequest),
      resolvedCount: ses.helpQueue.requests.filter((r) => r.status === HelpRequestStatus.RESOLVED).length,
    },
    importedPlans: ses.importedPlans.map((p) => p.name),
    groupLayout: ses.groupLayout ? ses.groupLayout.name : null,
    staffWithAccess: staffWithAccess.map(user),
    library: {
      taskTemplates: ownTemplates.filter((t) => t instanceof TaskTemplate).map(template),
      lessonPlans: ownTemplates.filter((t) => t instanceof LessonPlan).map(template),
      groupLayouts: layouts.map(template),
    },
  };
}

/** What a student sees inside a session they have joined. */
export function sessionForStudent(ses, p) {
  const current = p.getCurrentTask();
  return {
    ...sessionCore(ses),
    me: {
      id: p.id,
      groupId: p.group?.id ?? null,
      groupName: p.group?.name ?? null,
      helpsGiven: p.helpsGiven,
      totalHelpsGiven: p.student.getTotalHelpsGiven(),
      currentTaskId: current?.id ?? null,
      progress: progressMap(p),
      helpRequests: p.helpRequests.map(helpRequest).reverse(),
    },
    peers: ses.participations
      .filter((x) => x !== p)
      .map((x) => ({ id: x.id, name: x.student.displayName, groupName: x.group?.name ?? null })),
  };
}

export function studentHome(s) {
  return {
    courses: s.getCourses().map((c) => ({
      id: c.id,
      name: c.name,
      code: c.code,
      term: c.term,
      sessions: c.getSessions().map((x) => ({ id: x.id, title: x.title, status: x.status })),
    })),
    participations: s.participations.map((p) => ({
      sessionId: p.session.id,
      title: p.session.title,
      courseCode: p.session.course.code,
      status: p.session.status,
      joinedAt: p.joinedAt,
    })),
    totalHelpsGiven: s.getTotalHelpsGiven(),
  };
}

export function staffHome(st) {
  const courses = [...new Set([...st.coursesTaught, ...st.coursesAssisted])];
  return {
    courses: courses.map((c) => ({ ...course(c), relation: st.coursesTaught.includes(c) ? 'teaches' : 'assists' })),
    templates: st.templates.map(template),
    allStudents: store.users.filter((u) => u instanceof Student).map(user),
    allStaff: store.users.filter((u) => u instanceof Staff).map(user),
  };
}
