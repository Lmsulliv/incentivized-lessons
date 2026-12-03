// Diagram class: Group
import { ProgressStatus } from './enums.js';
import { newId } from './util.js';

export class Group {
  constructor(name, isOpenToJoin = true) {
    if (!name || !String(name).trim()) throw new Error('Group name is required');
    this.id = newId('group'); // ADDITION: internal id
    this.name = String(name).trim();
    this.isOpenToJoin = Boolean(isOpenToJoin);

    this.session = null; // Session "1" *-- "0..*" Group (back-reference, set by Session.addGroup)
    this.members = []; // Group "0..1" -- "0..*" Participation : members
    this.scoreEntries = []; // Group "1" *-- "0..*" ScoreEntry : earns
  }

  getScore() {
    return this.scoreEntries.reduce((sum, e) => sum + e.points, 0);
  }

  /** completed TaskProgress across members / (members x tasks) x 100 */
  getProgressPct() {
    const tasks = this.session?.tasks ?? [];
    if (this.members.length === 0 || tasks.length === 0) return 0;
    let done = 0;
    for (const p of this.members) {
      done += p.progresses.filter(
        (tp) => tp.status === ProgressStatus.COMPLETED && tasks.includes(tp.sessionTask),
      ).length;
    }
    return (done / (this.members.length * tasks.length)) * 100;
  }
}

/**
 * Internal helper (not a diagram method): keeps both ends of
 * Group "0..1" -- "0..*" Participation consistent. g = null leaves the current group.
 * Used by Participation.joinGroup, Staff.moveStudent, Session.removeGroup/randomizeGroups,
 * GroupLayout.applyTo and Student.joinSession.
 */
export function assignToGroup(p, g) {
  if (p.group === g) return;
  if (p.group) p.group.members = p.group.members.filter((x) => x !== p);
  p.group = g ?? null;
  if (g) g.members.push(p);
}
