// Diagram classes: HelpQueue, HelpRequest
import { HelpRequestStatus } from './enums.js';
import { newId, now } from './util.js';

export class HelpQueue {
  constructor(session) {
    this.session = session; // Session "1" *-- "1" HelpQueue : has (back-reference)
    this.requests = []; // HelpQueue "1" *-- "0..*" HelpRequest : holds (ordered, FIFO)
  }

  enqueue(req) {
    req.queue = this;
    this.requests.push(req);
  }

  /** Oldest OPEN request, or null. */
  nextOpen() {
    return this.requests.find((r) => r.status === HelpRequestStatus.OPEN) ?? null;
  }

  getOpenCount() {
    return this.requests.filter((r) => r.status === HelpRequestStatus.OPEN).length;
  }
}

export class HelpRequest {
  constructor(participation, sessionTask = null) {
    this.id = newId('help'); // ADDITION: internal id
    this.status = HelpRequestStatus.OPEN;
    this.createdAt = now();
    this.claimedAt = null;
    this.resolvedAt = null;

    this.queue = null; // HelpQueue "1" *-- "0..*" HelpRequest (back-reference, set by enqueue)
    this.participation = participation; // Participation "1" -- "0..*" HelpRequest : raises
    participation.helpRequests.push(this);
    this.sessionTask = sessionTask; // HelpRequest "0..*" -- "0..1" SessionTask : about
    if (sessionTask) sessionTask.helpRequests.push(this);
    this.claimedBy = null; // HelpRequest "0..*" -- "0..1" Staff : claimed by
  }

  claim(by) {
    if (this.status !== HelpRequestStatus.OPEN) throw new Error(`Cannot claim a ${this.status} request`);
    this.status = HelpRequestStatus.CLAIMED;
    this.claimedAt = now();
    this.claimedBy = by;
    by.claimedRequests.push(this);
  }

  resolve() {
    this.#assertOpenOrClaimed('resolve');
    this.status = HelpRequestStatus.RESOLVED;
    this.resolvedAt = now();
  }

  cancel() {
    this.#assertOpenOrClaimed('cancel');
    this.status = HelpRequestStatus.CANCELLED;
  }

  #assertOpenOrClaimed(action) {
    if (this.status !== HelpRequestStatus.OPEN && this.status !== HelpRequestStatus.CLAIMED) {
      throw new Error(`Cannot ${action} a ${this.status} request`);
    }
  }
}
