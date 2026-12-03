// Diagram classes: Participation, TaskProgress
import { ProgressStatus, JoinResult, HelpRequestStatus } from './enums.js';
import { HelpRequest } from './Help.js';
import { assignToGroup } from './Group.js';
import { newId, now } from './util.js';

export class Participation {
  constructor(student, session) {
    this.id = newId('part'); // ADDITION: internal id
    this.joinedAt = now();
    this.helpsGiven = 0;

    this.student = student; // Student "1" -- "0..*" Participation : has
    student.participations.push(this);
    this.session = session; // Session "1" *-- "0..*" Participation (back-reference)
    session.participations.push(this);
    this.group = null; // Group "0..1" -- "0..*" Participation : members
    this.progresses = []; // Participation "1" *-- "0..*" TaskProgress : tracks
    this.helpRequests = []; // Participation "1" -- "0..*" HelpRequest : raises
    this.peerHelpEntries = []; // Participation "1" -- "0..*" ScoreEntry : peer help source
  }

  /** First IN_PROGRESS task by position; else the first task not COMPLETED; else null. */
  getCurrentTask() {
    const ordered = [...this.session.tasks].sort((a, b) => a.position - b.position);
    const statusOf = (t) =>
      this.progresses.find((tp) => tp.sessionTask === t)?.status ?? ProgressStatus.NOT_STARTED;
    return (
      ordered.find((t) => statusOf(t) === ProgressStatus.IN_PROGRESS) ??
      ordered.find((t) => statusOf(t) !== ProgressStatus.COMPLETED) ??
      null
    );
  }

  joinGroup(g) {
    if (!this.session.isActive()) return JoinResult.SESSION_NOT_ACTIVE;
    if (g.session !== this.session) throw new Error('Group belongs to a different session');
    if (this.group === g) return JoinResult.ALREADY_MEMBER;
    if (!this.session.allowSelfSelectGroups) return JoinResult.SELF_SELECT_DISABLED;
    if (!g.isOpenToJoin) return JoinResult.GROUP_CLOSED;
    assignToGroup(this, g); // leaves the previous group, if any
    return JoinResult.JOINED;
  }

  updateStatus(task, status) {
    if (!this.session.isActive()) throw new Error('Session is not active');
    if (task.session !== this.session) throw new Error('Task belongs to a different session');
    if (!Object.values(ProgressStatus).includes(status)) throw new Error(`Unknown ProgressStatus ${status}`);

    const tp = this.progresses.find((x) => x.sessionTask === task) ?? new TaskProgress(this, task);
    tp.status = status;

    if (status === ProgressStatus.NOT_STARTED) {
      tp.startedAt = null;
      tp.completedAt = null;
    } else if (status === ProgressStatus.IN_PROGRESS) {
      tp.startedAt ??= now();
      tp.completedAt = null;
    } else if (status === ProgressStatus.COMPLETED) {
      tp.startedAt ??= now();
      tp.completedAt = now();
      // Score each TaskProgress at most once, and only when the participant is in a group
      // (Group "1" *-- ScoreEntry: every entry must belong to a group).
      if (tp.scoreEntries.length === 0 && this.group) {
        for (const e of this.session.scoringPolicy.scoreCompletion(tp)) {
          e.group = this.group;
          this.group.scoreEntries.push(e);
        }
      }
    }
  }

  /** Returns the existing OPEN/CLAIMED request for the same task instead of duplicating it. */
  requestHelp(task) {
    if (!this.session.isActive()) throw new Error('Session is not active');
    if (task && task.session !== this.session) throw new Error('Task belongs to a different session');
    const existing = this.helpRequests.find(
      (r) =>
        r.sessionTask === (task ?? null) &&
        (r.status === HelpRequestStatus.OPEN || r.status === HelpRequestStatus.CLAIMED),
    );
    if (existing) return existing;
    const req = new HelpRequest(this, task ?? null);
    this.session.helpQueue.enqueue(req);
    return req;
  }

  creditHelper(helper) {
    if (!this.session.isActive()) return false;
    if (!helper || helper === this || helper.session !== this.session) return false;
    helper.helpsGiven += 1;
    if (helper.group) {
      const e = this.session.scoringPolicy.scoreHelp(helper);
      e.group = helper.group;
      helper.group.scoreEntries.push(e);
    }
    return true;
  }
}

export class TaskProgress {
  constructor(participation, sessionTask) {
    this.status = ProgressStatus.NOT_STARTED;
    this.startedAt = null;
    this.completedAt = null;

    this.participation = participation; // Participation "1" *-- "0..*" TaskProgress : tracks
    participation.progresses.push(this);
    this.sessionTask = sessionTask; // SessionTask "1" -- "0..*" TaskProgress : tracked by
    sessionTask.progresses.push(this);
    this.scoreEntries = []; // TaskProgress "1" -- "0..*" ScoreEntry : source of
  }

  getDurationMinutes() {
    if (!this.startedAt) return 0;
    const end = this.completedAt ?? now();
    return Math.floor((end - this.startedAt) / 60000);
  }

  isStuck(thresholdMinutes) {
    return this.status === ProgressStatus.IN_PROGRESS && this.getDurationMinutes() >= thresholdMinutes;
  }
}
