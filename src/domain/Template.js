// Diagram classes: Template (abstract), TaskTemplate, LessonPlan, GroupLayout, GroupTemplate
import { SessionTask } from './Session.js';
import { Group, assignToGroup } from './Group.js';
import { SessionStatus } from './enums.js';
import { newId, now } from './util.js';

export class Template {
  constructor(name) {
    if (new.target === Template) throw new Error('Template is abstract');
    if (!name || !String(name).trim()) throw new Error('Template name is required');
    this.id = newId('tpl');
    this.name = String(name).trim();
    this.createdAt = now();
    this.lastUsedAt = null;
  }

  /** Abstract here; each subclass returns a copy of itself. */
  duplicate() {
    throw new Error('duplicate() is implemented by Template subclasses');
  }
}

export class TaskTemplate extends Template {
  constructor(name, title, description, completionCriteria, estimatedMinutes) {
    super(name);
    if (!title || !String(title).trim()) throw new Error('Task title is required');
    this.title = String(title).trim();
    this.description = description ?? '';
    this.completionCriteria = completionCriteria ?? '';
    this.estimatedMinutes = Math.max(1, Number.parseInt(estimatedMinutes, 10) || 1);

    this.lessonPlans = []; // LessonPlan "0..*" o-- "1..*" TaskTemplate : includes (ordered)
    this.sessionTasks = []; // SessionTask "0..*" -- "0..1" TaskTemplate : copied from
  }

  instantiate(position) {
    this.lastUsedAt = now();
    return new SessionTask(
      position,
      this.title,
      this.description,
      this.completionCriteria,
      this.estimatedMinutes,
      this,
    );
  }

  duplicate() {
    return new TaskTemplate(
      `Copy of ${this.name}`,
      this.title,
      this.description,
      this.completionCriteria,
      this.estimatedMinutes,
    );
  }
}

export class LessonPlan extends Template {
  constructor(name) {
    super(name);
    this.taskTemplates = []; // LessonPlan "0..*" o-- "1..*" TaskTemplate : includes (ordered)
    this.sessions = []; // Session "0..*" -- "0..*" LessonPlan : imports from
  }

  /** position is 1-based; out-of-range positions are clamped (append at the end). */
  addTask(t, position) {
    if (this.taskTemplates.includes(t)) throw new Error(`"${t.title}" is already in this lesson plan`);
    const idx = clampIndex(position, this.taskTemplates.length);
    this.taskTemplates.splice(idx, 0, t);
    if (!t.lessonPlans.includes(this)) t.lessonPlans.push(this);
  }

  reorderTasks(order) {
    assertPermutation(order, this.taskTemplates);
    this.taskTemplates = [...order];
  }

  /** Appends this plan's tasks after any tasks the session already has. */
  applyTo(ses) {
    for (const t of this.taskTemplates) ses.addTask(t, ses.tasks.length + 1);
    if (!ses.importedPlans.includes(this)) ses.importedPlans.push(this);
    if (!this.sessions.includes(ses)) this.sessions.push(ses);
    this.lastUsedAt = now();
  }

  duplicate() {
    const copy = new LessonPlan(`Copy of ${this.name}`);
    this.taskTemplates.forEach((t, i) => copy.addTask(t, i + 1)); // aggregation: templates are shared
    return copy;
  }
}

export class GroupLayout extends Template {
  constructor(name, groupTemplates = [], course = null) {
    super(name);
    this.groupTemplates = []; // GroupLayout "1" *-- "1..*" GroupTemplate : contains
    for (const gt of groupTemplates) {
      gt.layout = this;
      this.groupTemplates.push(gt);
    }
    this.course = course; // Course "0..1" -- "0..*" GroupLayout : saved for
    if (course) course.groupLayouts.push(this);
    this.sessions = []; // Session "0..*" -- "0..1" GroupLayout : groups loaded from
  }

  /**
   * Creates one Group per GroupTemplate (reusing a same-named Group if present) and places
   * members who have already joined. Members who join later are placed by Student.joinSession.
   */
  applyTo(ses) {
    if (ses.status === SessionStatus.ENDED) throw new Error('Session has ended');
    for (const gt of this.groupTemplates) {
      let g = ses.groups.find((x) => x.name === gt.name);
      if (!g) {
        g = new Group(gt.name, true);
        ses.addGroup(g);
      }
      for (const student of gt.members) {
        const p = ses.participations.find((x) => x.student === student);
        if (p) assignToGroup(p, g);
      }
    }
    if (ses.groupLayout && ses.groupLayout !== this) {
      ses.groupLayout.sessions = ses.groupLayout.sessions.filter((s) => s !== ses);
    }
    ses.groupLayout = this;
    if (!this.sessions.includes(ses)) this.sessions.push(ses);
    this.lastUsedAt = now();
  }

  duplicate() {
    // composition: GroupTemplates are deep-copied, not shared
    const copies = this.groupTemplates.map((gt) => new GroupTemplate(gt.name, [...gt.members]));
    return new GroupLayout(`Copy of ${this.name}`, copies, this.course);
  }
}

export class GroupTemplate {
  constructor(name, members = []) {
    this.name = name;
    this.layout = null; // GroupLayout "1" *-- "1..*" GroupTemplate : contains
    this.members = []; // GroupTemplate "0..*" -- "0..*" Student : members
    for (const s of members) {
      this.members.push(s);
      s.groupTemplates.push(this);
    }
  }
}

// --- shared helpers (module-private) ---
export function clampIndex(position, length) {
  const p = Number.parseInt(position, 10);
  if (!Number.isFinite(p)) return length;
  return Math.min(Math.max(p - 1, 0), length);
}

export function assertPermutation(order, current) {
  const ok =
    Array.isArray(order) &&
    order.length === current.length &&
    new Set(order).size === order.length &&
    order.every((x) => current.includes(x));
  if (!ok) throw new Error('New order must contain exactly the current items');
}
