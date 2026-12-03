// Diagram classes: User (abstract), Student, Staff
import { StaffRole } from './enums.js';
import { Course } from './Course.js';
import { Session } from './Session.js';
import { Participation } from './Participation.js';
import { assignToGroup } from './Group.js';
import { newId, uniqueCode, deriveCourseCode } from './util.js';
import { store } from '../store.js';

export class User {
  constructor(displayName, email) {
    if (new.target === User) throw new Error('User is abstract');
    this.id = newId('user'); // ADDITION: internal id
    this.displayName = displayName;
    this.email = email;
  }
}

export class Student extends User {
  constructor(displayName, email) {
    super(displayName, email);
    this.courses = []; // Student "0..*" -- "0..*" Course : enrolled in
    this.participations = []; // Student "1" -- "0..*" Participation : has
    this.groupTemplates = []; // GroupTemplate "0..*" -- "0..*" Student : members
  }

  joinSession(joinCode) {
    const ses = store.findSessionByJoinCode(joinCode);
    if (!ses) throw new Error(`No session found for join code "${joinCode}"`);
    if (!ses.isActive()) throw new Error('That session is not active');
    if (!ses.course.getRoster().includes(this)) {
      throw new Error(`You are not enrolled in ${ses.course.name}`);
    }
    if (this.participations.some((p) => p.session === ses)) return; // re-join: keep existing Participation

    const p = new Participation(this, ses);

    // Session "0..*" -- "0..1" GroupLayout : groups loaded from.
    // If a layout was applied before this student joined, place them in their layout group.
    const gt = ses.groupLayout?.groupTemplates.find((t) => t.members.includes(this));
    const g = gt && ses.groups.find((grp) => grp.name === gt.name);
    if (g) assignToGroup(p, g);
  }

  getTotalHelpsGiven() {
    return this.participations.reduce((sum, p) => sum + p.helpsGiven, 0);
  }

  joinCourse(enrollCode) {
    const c = store.findCourseByEnrollCode(enrollCode);
    if (!c) throw new Error(`No course found for enroll code "${enrollCode}"`);
    c.enroll(this);
  }

  getCourses() {
    return [...this.courses];
  }
}

// --- access checks used by Staff methods (module-private, not part of the class interface) ---
function assertCourseAccess(staff, c) {
  if (!staff.coursesTaught.includes(c) && !staff.coursesAssisted.includes(c)) {
    throw new Error(`${staff.displayName} does not teach or assist ${c.name}`);
  }
}
function assertSessionAccess(staff, ses) {
  if (staff.sessionsRun.includes(ses)) return;
  assertCourseAccess(staff, ses.course);
}

export class Staff extends User {
  constructor(displayName, email, role) {
    super(displayName, email);
    if (!Object.values(StaffRole).includes(role)) throw new Error(`Unknown StaffRole ${role}`);
    this.role = role;
    this.coursesTaught = []; // Staff "1" --> "0..*" Course : teaches (navigable Staff -> Course only)
    this.coursesAssisted = []; // Staff "0..*" -- "0..*" Course : assists
    this.templates = []; // Staff "1" --> "0..*" Template : owns (navigable Staff -> Template only)
    this.sessionsRun = []; // Staff "1" --> "0..*" Session : runs (navigable Staff -> Session only)
    this.claimedRequests = []; // HelpRequest "0..*" -- "0..1" Staff : claimed by
  }

  /** Returns void, so it acts as the access check before the dashboard is read. */
  viewDashboard(ses) {
    assertSessionAccess(this, ses);
  }

  claimHelpRequest(req) {
    assertSessionAccess(this, req.queue.session);
    req.claim(this);
  }

  resolveHelpRequest(req) {
    assertSessionAccess(this, req.queue.session);
    req.resolve();
  }

  /** Staff override: ignores allowSelfSelectGroups and isOpenToJoin. g = null removes from any group. */
  moveStudent(p, g) {
    assertSessionAccess(this, p.session);
    if (g && g.session !== p.session) throw new Error('Group belongs to a different session');
    assignToGroup(p, g);
  }

  assignHelpRequest(req, helper) {
    const ses = req.queue.session;
    assertSessionAccess(this, ses);
    assertSessionAccess(helper, ses);
    req.claim(helper);
  }

  createSession(c, title) {
    assertCourseAccess(this, c);
    if (!title || !String(title).trim()) throw new Error('Session title is required');
    const ses = new Session(String(title).trim(), c, store.scoringPolicy);
    this.sessionsRun.push(ses);
    store.sessions.push(ses);
    return ses;
  }

  createCourse(name, term) {
    if (!name || !String(name).trim()) throw new Error('Course name is required');
    const enrollCode = uniqueCode((code) => store.courses.some((x) => x.enrollCode === code));
    const c = new Course(String(name).trim(), deriveCourseCode(name), String(term ?? '').trim(), enrollCode);
    this.coursesTaught.push(c);
    store.courses.push(c);
    return c;
  }

  enrollStudents(c, students) {
    assertCourseAccess(this, c);
    for (const s of students) c.enroll(s);
  }

  createTemplate(t) {
    if (!this.templates.includes(t)) this.templates.push(t);
  }

  startSession(ses) {
    assertSessionAccess(this, ses);
    ses.start();
  }

  endSession(ses) {
    assertSessionAccess(this, ses);
    ses.end();
  }
}
