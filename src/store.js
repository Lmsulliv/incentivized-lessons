// ADDITION: in-memory registry. The diagram has no root object, but
// Student.joinSession(joinCode) / joinCourse(enrollCode) must find a Session / Course
// from a bare code, and the API must find objects by id. Everything resets on restart.

export const store = {
  baseUrl: 'http://localhost:3000', // used by Session.start() to build joinUrl
  users: [], // Student | Staff
  courses: [],
  sessions: [],
  scoringPolicy: null, // the single default ScoringPolicy shared by all sessions

  findUser(id) {
    return this.users.find((u) => u.id === id) ?? null;
  },
  findCourse(id) {
    return this.courses.find((c) => c.id === id) ?? null;
  },
  findSession(id) {
    return this.sessions.find((s) => s.id === id) ?? null;
  },
  findSessionByJoinCode(code) {
    const c = String(code ?? '').trim().toUpperCase();
    return this.sessions.find((s) => s.joinCode === c) ?? null;
  },
  findCourseByEnrollCode(code) {
    const c = String(code ?? '').trim().toUpperCase();
    return this.courses.find((x) => x.enrollCode === c) ?? null;
  },
};
