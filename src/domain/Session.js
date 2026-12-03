// Diagram classes: Session, SessionTask
import { SessionStatus } from './enums.js';
import { HelpQueue } from './Help.js';
import { Group, assignToGroup } from './Group.js';
import { LessonPlan, TaskTemplate, GroupLayout, GroupTemplate, clampIndex, assertPermutation } from './Template.js';
import { newId, now, uniqueCode, renderQrSvg } from './util.js';
import { store } from '../store.js';

export class Session {
  constructor(title, course, scoringPolicy) {
    this.id = newId('session');
    this.title = title;
    this.status = SessionStatus.DRAFT;
    this.joinCode = null;
    this.joinUrl = null;
    this.startedAt = null;
    this.endedAt = null;
    // Defaults are not in the diagram (see ADDITIONS.md). Stuck threshold is low for demos.
    this.stuckThresholdMinutes = 1;
    this.bottleneckThresholdPct = 25;
    this.leaderboardTopN = 3;
    this.allowSelfSelectGroups = true;

    this.course = course; // Course "1" -- "0..*" Session : holds
    course.sessions.push(this);
    this.scoringPolicy = scoringPolicy; // ScoringPolicy "1" -- "0..*" Session : applies to
    scoringPolicy.sessions.push(this);

    this.tasks = []; // Session "1" *-- "1..*" SessionTask : contains (ordered)
    this.groups = []; // Session "1" *-- "0..*" Group : contains
    this.participations = []; // Session "1" *-- "0..*" Participation : contains
    this.helpQueue = new HelpQueue(this); // Session "1" *-- "1" HelpQueue : has
    this.importedPlans = []; // Session "0..*" -- "0..*" LessonPlan : imports from
    this.groupLayout = null; // Session "0..*" -- "0..1" GroupLayout : groups loaded from
  }

  start() {
    if (this.status !== SessionStatus.DRAFT) throw new Error('Only a draft session can be started');
    if (this.tasks.length === 0) throw new Error('Add at least one task before starting (Session *-- 1..* SessionTask)');
    this.status = SessionStatus.ACTIVE;
    this.startedAt = now();
    this.joinCode = uniqueCode((code) => store.sessions.some((s) => s.joinCode === code));
    this.joinUrl = `${store.baseUrl}/join?code=${this.joinCode}`;
  }

  end() {
    if (this.status !== SessionStatus.ACTIVE) throw new Error('Only an active session can be ended');
    this.status = SessionStatus.ENDED;
    this.endedAt = now();
  }

  isActive() {
    return this.status === SessionStatus.ACTIVE;
  }

  generateQrCode() {
    if (!this.joinUrl) throw new Error('Session has no join URL until it is started');
    return renderQrSvg(this.joinUrl);
  }

  /** position is 1-based; later tasks shift down. */
  addTask(t, position) {
    this.#assertNotEnded();
    const idx = clampIndex(position, this.tasks.length);
    const st = t.instantiate(idx + 1);
    st.session = this;
    this.tasks.splice(idx, 0, st);
    this.#renumber();
  }

  removeTask(t) {
    this.#assertNotEnded();
    if (!this.tasks.includes(t)) throw new Error('Task is not in this session');
    this.tasks = this.tasks.filter((x) => x !== t);
    this.#renumber();
    // composition: the task's progress records go with it
    for (const tp of t.progresses) {
      tp.participation.progresses = tp.participation.progresses.filter((x) => x !== tp);
    }
    if (t.sourceTemplate) t.sourceTemplate.sessionTasks = t.sourceTemplate.sessionTasks.filter((x) => x !== t);
    t.session = null;
  }

  reorderTasks(order) {
    this.#assertNotEnded();
    assertPermutation(order, this.tasks);
    this.tasks = [...order];
    this.#renumber();
  }

  addGroup(g) {
    this.#assertNotEnded();
    if (this.groups.includes(g)) return;
    g.session = this;
    this.groups.push(g);
  }

  removeGroup(g) {
    this.#assertNotEnded();
    if (!this.groups.includes(g)) throw new Error('Group is not in this session');
    for (const p of [...g.members]) assignToGroup(p, null);
    this.groups = this.groups.filter((x) => x !== g);
    g.session = null;
  }

  /** Replaces all groups with ceil(n / groupSize) new groups, filled round-robin from a shuffle. */
  randomizeGroups(groupSize) {
    this.#assertNotEnded();
    const size = Number.parseInt(groupSize, 10);
    if (!(size >= 1)) throw new Error('Group size must be at least 1');
    if (this.participations.length === 0) throw new Error('No participants to group yet');
    for (const g of [...this.groups]) this.removeGroup(g);

    const shuffled = [...this.participations];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const k = Math.ceil(shuffled.length / size);
    const groups = Array.from({ length: k }, (_, i) => new Group(`Group ${i + 1}`, true));
    groups.forEach((g) => this.addGroup(g));
    shuffled.forEach((p, i) => assignToGroup(p, groups[i % k]));
  }

  saveAsLessonPlan(name) {
    if (this.tasks.length === 0) throw new Error('Session has no tasks to save');
    const plan = new LessonPlan(name);
    this.tasks.forEach((st, i) => {
      // SessionTask "0..*" -- "0..1" TaskTemplate: reuse the source template; rebuild one only if missing
      const t =
        st.sourceTemplate ??
        new TaskTemplate(st.title, st.title, st.description, st.completionCriteria, st.estimatedMinutes);
      plan.addTask(t, i + 1);
    });
    return plan;
  }

  saveGroupLayout(name) {
    if (this.groups.length === 0) throw new Error('Session has no groups to save');
    const templates = this.groups.map(
      (g) => new GroupTemplate(g.name, g.members.map((p) => p.student)),
    );
    return new GroupLayout(name, templates, this.course);
  }

  getStuckParticipants() {
    return this.participations.filter((p) =>
      p.progresses.some((tp) => tp.isStuck(this.stuckThresholdMinutes)),
    );
  }

  getBottlenecks() {
    const n = this.participations.length;
    if (n === 0) return [];
    return this.tasks.filter((t) => {
      const stuck = t.getStuckCount();
      return stuck > 0 && (stuck / n) * 100 >= this.bottleneckThresholdPct;
    });
  }

  getTopGroups() {
    return [...this.groups].sort((a, b) => b.getScore() - a.getScore()).slice(0, this.leaderboardTopN);
  }

  #assertNotEnded() {
    if (this.status === SessionStatus.ENDED) throw new Error('Session has ended');
  }

  #renumber() {
    this.tasks.forEach((t, i) => (t.position = i + 1));
  }
}

export class SessionTask {
  constructor(position, title, description, completionCriteria, estimatedMinutes, sourceTemplate = null) {
    this.id = newId('task'); // ADDITION: internal id
    this.position = position;
    this.title = title;
    this.description = description;
    this.completionCriteria = completionCriteria;
    this.estimatedMinutes = estimatedMinutes;

    this.session = null; // Session "1" *-- "1..*" SessionTask (back-reference, set by Session.addTask)
    this.progresses = []; // SessionTask "1" -- "0..*" TaskProgress : tracked by
    this.helpRequests = []; // HelpRequest "0..*" -- "0..1" SessionTask : about
    this.sourceTemplate = sourceTemplate; // SessionTask "0..*" -- "0..1" TaskTemplate : copied from
    if (sourceTemplate) sourceTemplate.sessionTasks.push(this);
  }

  getStuckCount() {
    const threshold = this.session?.stuckThresholdMinutes ?? Infinity;
    return this.progresses.filter((tp) => tp.isStuck(threshold)).length;
  }
}
