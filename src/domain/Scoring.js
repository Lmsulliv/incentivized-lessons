// Diagram classes: ScoringPolicy, ScoreEntry
import { ScoreType } from './enums.js';
import { now } from './util.js';

export class ScoringPolicy {
  constructor(pointsPerTask = 10, speedBonusPoints = 5, pointsPerHelp = 3) {
    this.pointsPerTask = pointsPerTask;
    this.speedBonusPoints = speedBonusPoints;
    this.pointsPerHelp = pointsPerHelp;

    this.sessions = []; // ScoringPolicy "1" -- "0..*" Session : applies to
    this.entries = []; // ScoringPolicy "1" -- "0..*" ScoreEntry : produces
  }

  /** pointsPerTask, plus speedBonusPoints if finished within the task's estimatedMinutes. */
  scoreCompletion(p) {
    const result = [new ScoreEntry(this.pointsPerTask, ScoreType.TASK_COMPLETION, this, { progress: p })];
    if (p.getDurationMinutes() <= p.sessionTask.estimatedMinutes) {
      result.push(new ScoreEntry(this.speedBonusPoints, ScoreType.SPEED_BONUS, this, { progress: p }));
    }
    return result;
  }

  scoreHelp(helper) {
    return new ScoreEntry(this.pointsPerHelp, ScoreType.PEER_HELP, this, { helper });
  }

  describeRules() {
    return (
      `+${this.pointsPerTask} points to your group for each completed task. ` +
      `+${this.speedBonusPoints} speed bonus if you finish within the task's estimated time. ` +
      `+${this.pointsPerHelp} points to a helper's group each time a classmate credits them. ` +
      `You must be in a group to earn points.`
    );
  }
}

export class ScoreEntry {
  /** source: { progress } for task points, or { helper } for peer-help points. */
  constructor(points, type, policy, source = {}) {
    this.points = points;
    this.type = type;
    this.awardedAt = now();

    this.policy = policy; // ScoringPolicy "1" -- "0..*" ScoreEntry : produces
    policy.entries.push(this);
    this.group = null; // Group "1" *-- "0..*" ScoreEntry : earns (set by the caller that awards it)
    this.sourceProgress = source.progress ?? null; // TaskProgress "1" -- "0..*" ScoreEntry : source of
    if (this.sourceProgress) this.sourceProgress.scoreEntries.push(this);
    this.sourceHelper = source.helper ?? null; // Participation "1" -- "0..*" ScoreEntry : peer help source
    if (this.sourceHelper) this.sourceHelper.peerHelpEntries.push(this);
  }
}
