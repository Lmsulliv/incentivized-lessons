// Diagram class: Course
import { newId } from './util.js';

export class Course {
  constructor(name, code, term, enrollCode) {
    this.id = newId('course');
    this.name = name;
    this.code = code;
    this.term = term;
    this.enrollCode = enrollCode;

    this.students = []; // Student "0..*" -- "0..*" Course : enrolled in
    this.assistants = []; // Staff "0..*" -- "0..*" Course : assists
    this.sessions = []; // Course "1" -- "0..*" Session : holds
    this.groupLayouts = []; // Course "0..1" -- "0..*" GroupLayout : saved for
    // (Staff "1" --> "0..*" Course : teaches is navigable from Staff only, so no back-reference here.)
  }

  enroll(s) {
    if (this.students.includes(s)) return;
    this.students.push(s);
    s.courses.push(this);
  }

  drop(s) {
    this.students = this.students.filter((x) => x !== s);
    s.courses = s.courses.filter((c) => c !== this);
  }

  addAssistant(s) {
    if (this.assistants.includes(s)) return;
    this.assistants.push(s);
    s.coursesAssisted.push(this);
  }

  getRoster() {
    return [...this.students];
  }

  getSessions() {
    return [...this.sessions];
  }
}
