// Enum types referenced but not defined by the diagram.
// ADDITION: minimal value sets (see ADDITIONS.md §2).

export const StaffRole = Object.freeze({
  INSTRUCTOR: 'INSTRUCTOR',
  TA: 'TA',
});

export const SessionStatus = Object.freeze({
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  ENDED: 'ENDED',
});

export const ProgressStatus = Object.freeze({
  NOT_STARTED: 'NOT_STARTED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
});

export const HelpRequestStatus = Object.freeze({
  OPEN: 'OPEN',
  CLAIMED: 'CLAIMED',
  RESOLVED: 'RESOLVED',
  CANCELLED: 'CANCELLED',
});

export const ScoreType = Object.freeze({
  TASK_COMPLETION: 'TASK_COMPLETION',
  SPEED_BONUS: 'SPEED_BONUS',
  PEER_HELP: 'PEER_HELP',
});

export const JoinResult = Object.freeze({
  JOINED: 'JOINED',
  ALREADY_MEMBER: 'ALREADY_MEMBER',
  GROUP_CLOSED: 'GROUP_CLOSED',
  SELF_SELECT_DISABLED: 'SELF_SELECT_DISABLED',
  SESSION_NOT_ACTIVE: 'SESSION_NOT_ACTIVE',
});
