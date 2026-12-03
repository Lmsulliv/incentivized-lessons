# Additions & Interpretations

This file lists everything in the prototype that is **not literally in
[gamified-dashboard.mmd](gamified-dashboard.mmd)**. That covers every addition and every
place the diagram was ambiguous, with the interpretation chosen.

The domain model lives in [src/domain/](src/domain/), one file per class or small group of
related classes. Class, attribute and method names match the diagram exactly. Everything
outside `src/domain/` is infrastructure: the HTTP API, the UI, the seed data and the in-memory store.

| Diagram classes | File |
|---|---|
| User, Student, Staff | [src/domain/User.js](src/domain/User.js) |
| Template, TaskTemplate, LessonPlan, GroupLayout, GroupTemplate | [src/domain/Template.js](src/domain/Template.js) |
| Course | [src/domain/Course.js](src/domain/Course.js) |
| Session, SessionTask | [src/domain/Session.js](src/domain/Session.js) |
| Group | [src/domain/Group.js](src/domain/Group.js) |
| Participation, TaskProgress | [src/domain/Participation.js](src/domain/Participation.js) |
| HelpQueue, HelpRequest | [src/domain/Help.js](src/domain/Help.js) |
| ScoringPolicy, ScoreEntry | [src/domain/Scoring.js](src/domain/Scoring.js) |
| StaffRole, SessionStatus, ProgressStatus, HelpRequestStatus, ScoreType, JoinResult | [src/domain/enums.js](src/domain/enums.js) |

---

## 1. Additions to the domain model

### 1.1 Internal ids
| What | Where | Why |
|---|---|---|
| `id` on `User` (Student and Staff inherit it) | User.js | "Sign in as" and the API need to address users. |
| `id` on `SessionTask`, `Group`, `Participation`, `HelpRequest` | Session.js, Group.js, Participation.js, Help.js | The UI acts on these individually (update a task, join or move to a group, claim a request). |

`Template`, `Course` and `Session` already have `id : ID` in the diagram. `GroupTemplate`,
`TaskProgress`, `HelpQueue`, `ScoringPolicy` and `ScoreEntry` are never addressed directly,
so they get no id. An id looks like `session3`, from `newId()` in [src/domain/util.js](src/domain/util.js).

### 1.2 Enum values (the diagram names the types but not their values)
| Enum | Values | Notes |
|---|---|---|
| `StaffRole` | `INSTRUCTOR`, `TA` | Informational only; see §3.1. |
| `SessionStatus` | `DRAFT`, `ACTIVE`, `ENDED` | Lifecycle is `start()` DRAFT→ACTIVE, then `end()` ACTIVE→ENDED. |
| `ProgressStatus` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED` | "Stuck" is computed from time, not stored as a status (§3.4). |
| `HelpRequestStatus` | `OPEN`, `CLAIMED`, `RESOLVED`, `CANCELLED` | One value per method: `claim()`, `resolve()`, `cancel()`. |
| `ScoreType` | `TASK_COMPLETION`, `SPEED_BONUS`, `PEER_HELP` | One value per kind of points in `ScoringPolicy`: `pointsPerTask`, `speedBonusPoints`, `pointsPerHelp`. |
| `JoinResult` | `JOINED`, `ALREADY_MEMBER`, `GROUP_CLOSED`, `SELF_SELECT_DISABLED`, `SESSION_NOT_ACTIVE` | One value per outcome `joinGroup()` can produce, given `isOpenToJoin` and `allowSelfSelectGroups`. |

### 1.3 Primitive types
| Diagram type | Implementation |
|---|---|
| `ID` | string (`"course2"`) |
| `DateTime` | JS `Date` |
| `Image` (from `generateQrCode()`) | SVG markup string, rendered synchronously so the method can return `Image` directly instead of a Promise. |
| `List~T~` | JS array |
| `int` / `double` / `bool` / `String` | number / number / boolean / string |

### 1.4 Association references
The diagram does not name association ends, so each end gets a property named after its role.
- A directed `-->` association is stored only on the source side, as drawn.
- Undirected `--`, composition `*--` and aggregation `o--` are stored on **both** sides, and both sides are kept consistent.

| Diagram association | Property (class.property) |
|---|---|
| `Staff "1" --> "0..*" Course : teaches` | `Staff.coursesTaught` (no back-reference on Course) |
| `Staff "0..*" -- "0..*" Course : assists` | `Staff.coursesAssisted` ↔ `Course.assistants` |
| `Student "0..*" -- "0..*" Course : enrolled in` | `Student.courses` ↔ `Course.students` |
| `Course "1" -- "0..*" Session : holds` | `Course.sessions` ↔ `Session.course` |
| `Course "0..1" -- "0..*" GroupLayout : saved for` | `Course.groupLayouts` ↔ `GroupLayout.course` |
| `Staff "1" --> "0..*" Template : owns` | `Staff.templates` (no back-reference) |
| `Staff "1" --> "0..*" Session : runs` | `Staff.sessionsRun` (no back-reference) |
| `LessonPlan "0..*" o-- "1..*" TaskTemplate : includes (ordered)` | `LessonPlan.taskTemplates` (ordered array) ↔ `TaskTemplate.lessonPlans` |
| `GroupLayout "1" *-- "1..*" GroupTemplate : contains` | `GroupLayout.groupTemplates` ↔ `GroupTemplate.layout` |
| `GroupTemplate "0..*" -- "0..*" Student : members` | `GroupTemplate.members` ↔ `Student.groupTemplates` |
| `Session "0..*" -- "0..*" LessonPlan : imports from` | `Session.importedPlans` ↔ `LessonPlan.sessions` |
| `Session "0..*" -- "0..1" GroupLayout : groups loaded from` | `Session.groupLayout` ↔ `GroupLayout.sessions` |
| `Session "1" *-- "1..*" SessionTask : contains (ordered)` | `Session.tasks` (ordered) ↔ `SessionTask.session` |
| `SessionTask "0..*" -- "0..1" TaskTemplate : copied from` | `SessionTask.sourceTemplate` ↔ `TaskTemplate.sessionTasks` |
| `Session "1" *-- "0..*" Group : contains` | `Session.groups` ↔ `Group.session` |
| `Session "1" *-- "0..*" Participation : contains` | `Session.participations` ↔ `Participation.session` |
| `Student "1" -- "0..*" Participation : has` | `Student.participations` ↔ `Participation.student` |
| `Group "0..1" -- "0..*" Participation : members` | `Group.members` ↔ `Participation.group` |
| `Participation "1" *-- "0..*" TaskProgress : tracks` | `Participation.progresses` ↔ `TaskProgress.participation` |
| `SessionTask "1" -- "0..*" TaskProgress : tracked by` | `SessionTask.progresses` ↔ `TaskProgress.sessionTask` |
| `Session "1" *-- "1" HelpQueue : has` | `Session.helpQueue` ↔ `HelpQueue.session` |
| `HelpQueue "1" *-- "0..*" HelpRequest : holds (ordered)` | `HelpQueue.requests` (FIFO array) ↔ `HelpRequest.queue` |
| `Participation "1" -- "0..*" HelpRequest : raises` | `Participation.helpRequests` ↔ `HelpRequest.participation` |
| `HelpRequest "0..*" -- "0..1" SessionTask : about` | `HelpRequest.sessionTask` ↔ `SessionTask.helpRequests` |
| `HelpRequest "0..*" -- "0..1" Staff : claimed by` | `HelpRequest.claimedBy` ↔ `Staff.claimedRequests` |
| `ScoringPolicy "1" -- "0..*" Session : applies to` | `ScoringPolicy.sessions` ↔ `Session.scoringPolicy` |
| `ScoringPolicy "1" -- "0..*" ScoreEntry : produces` | `ScoringPolicy.entries` ↔ `ScoreEntry.policy` |
| `Group "1" *-- "0..*" ScoreEntry : earns` | `Group.scoreEntries` ↔ `ScoreEntry.group` |
| `TaskProgress "1" -- "0..*" ScoreEntry : source of` | `TaskProgress.scoreEntries` ↔ `ScoreEntry.sourceProgress` |
| `Participation "1" -- "0..*" ScoreEntry : peer help source` | `Participation.peerHelpEntries` ↔ `ScoreEntry.sourceHelper` |

Because the "runs", "owns" and "teaches" associations are one-way, a `Session` cannot reach the
staff member who runs it, and a `Course` cannot reach its instructor. Code that needs the reverse
direction looks it up from the Staff side. For example, the serializer finds a course's
instructor by scanning `Staff.coursesTaught`.

### 1.5 Constructors
Every class gets a constructor that takes its own attributes. The diagram shows no
constructors, so these are additions. Three of them take more than plain attributes:

- `GroupLayout(name, groupTemplates, course)`: the diagram gives GroupLayout no method for
  adding GroupTemplates, so the composition is set in the constructor.
- `ScoreEntry(points, type, policy, source)`: `source` is `{progress}` or `{helper}`, which
  wires the "source of" and "peer help source" associations.
- `User` and `Template` are `<<abstract>>`: calling `new User()` or `new Template()` throws.
  `Template.duplicate()` is declared on the base class and implemented by each subclass.

### 1.6 Helpers that are not diagram methods
These are kept outside each class's public interface so the public methods still match the
diagram. Most are module-level functions; three are JS `#private` methods (marked below).

| Helper | Where | Why |
|---|---|---|
| `assignToGroup(p, g)` | Group.js | Keeps both ends of `Group "0..1" -- Participation` consistent. Shared by `joinGroup`, `moveStudent`, `removeGroup`, `randomizeGroups`, `GroupLayout.applyTo` and `joinSession`. |
| `assertCourseAccess`, `assertSessionAccess` | User.js | Permission checks inside Staff methods (does this staff member teach, assist or run it?). |
| `clampIndex`, `assertPermutation` | Template.js | 1-based position insertion, and validation for `reorderTasks`. Shared by LessonPlan and Session. |
| `#assertNotEnded`, `#renumber` (JS `#private`) | Session.js | Blocks edits to an ended session, and keeps `SessionTask.position` contiguous after insert, remove or reorder. |
| `#assertOpenOrClaimed` (JS `#private`) | Help.js | Guards the status transitions of `resolve()` and `cancel()`. |
| `newId`, `randomCode`, `uniqueCode`, `now`, `deriveCourseCode`, `renderQrSvg` | util.js | Ids, join and enroll codes, clock, course code, QR rendering. |

---

## 2. Infrastructure (outside the domain)

| What | Where | Why |
|---|---|---|
| In-memory registry (`users`, `courses`, `sessions`, default `scoringPolicy`, `find*` helpers) | [src/store.js](src/store.js) | The diagram has no root object. `Student.joinSession(joinCode)` and `joinCourse(enrollCode)` must find a Session or Course from a bare code, and the API must find objects by id. `createCourse` and `createSession` register new objects here. Everything resets on restart. |
| One shared default `ScoringPolicy` | store.js, seed.js | Satisfies `ScoringPolicy "1" -- "0..*" Session`. Every session created via `createSession` uses it. Values are the diagram defaults: 10, 5, 3. |
| Seed data | [src/seed.js](src/seed.js) | 1 instructor (Prof. Dana Rivera), 1 TA (Sam Lee), 6 students, course "CS 101: Intro to Programming" (Fall 2026) with all 6 enrolled and the TA assisting, 4 TaskTemplates, and LessonPlan "Intro Lab" (the first 3 tasks). Built with diagram methods (`createCourse`, `addAssistant`, `enrollStudents`, `createTemplate`, `addTask`). |
| JSON serializer | [src/serialize.js](src/serialize.js) | The domain graph has two-way references, so it cannot be passed to `JSON.stringify` directly. Read-only: it reads attributes and calls query methods. |
| REST API | [src/routes.js](src/routes.js) | Resolves ids, checks the caller, and calls one diagram method per action. |
| "Sign in as" picker | [public/index.html](public/index.html), `X-User-Id` header | Stands in for real login. The choice is kept in `sessionStorage`, so each browser tab can be a different user (staff in one tab, student in another). |
| Polling every 3 s (dashboard and student session), 5 s (home pages) | `poll()` and `renderInto()` in [public/api.js](public/api.js) | Auto-refresh. A region is re-rendered only if its HTML changed and the user isn't typing in one of its fields, so a half-typed input or an open `<select>` is not wiped. |
| `GET /join?code=…` | [server.js](server.js) | The URL in `Session.joinUrl` and in the QR code. It redirects to the student page with the code filled in, and the student page joins automatically. |
| `BASE_URL` / `PORT` env vars | server.js | `joinUrl` defaults to `http://localhost:3000`. Set `BASE_URL=http://<your-LAN-IP>:3000` to let phones scan the QR code. |
| Dependencies: `express`, `qrcode` | package.json | Web server, and the QR matrix (`QRCode.create`). The SVG is drawn in `renderQrSvg`. |

---

## 3. Interpretations of ambiguous points

### 3.1 Users, courses, roles
- **`createCourse(name, term)` has no `code` parameter.** `code` is derived from the name
  (`"CS 201: Data Structures"` → `CS201`). `enrollCode` is a random, unique 6-character code.
- **Who "teaches" a course:** the staff member who created it.
- **`StaffRole` is informational.** The diagram attaches no behavior to it, so both INSTRUCTOR
  and TA can create courses and sessions. Access to a course or session comes from the
  teaches, assists and runs associations, not from the role.
- **Access rule for staff:** a staff member may act on a session if they run it, teach its
  course, or assist its course.
- **`viewDashboard(ses)` returns `void`,** so it is implemented as that access check. It
  throws if not allowed. Every staff route that touches a session calls it first, including
  routes for Session methods that have no Staff wrapper (e.g. `addTask`, `addGroup`).
- **`Course.drop` and `Course.addAssistant`** take no actor, so the route checks that the caller
  teaches or assists the course. In the UI, only the instructor sees the "Add TA" control.
- **`Staff.createTemplate(Template t)` takes an already-built template.** The caller builds it
  (in a route, `Template.duplicate()`, or `Session.saveAs…`), and `createTemplate` records
  ownership.
- **Template visibility:** staff see and use only templates they own, plus GroupLayouts saved for
  the session's course.

### 3.2 Session lifecycle
- **`start()`** requires DRAFT and **at least one task**, enforcing `Session *-- "1..*" SessionTask`.
  A session is created with no tasks, so the rule is checked at start rather than at
  construction. `start()` sets `startedAt` and generates a unique `joinCode` and `joinUrl`.
- **`end()`** requires ACTIVE and sets `endedAt`. An ended session cannot be restarted, and its tasks,
  groups and progress become read-only. Saving and resolving remaining help requests are still allowed.
  Open help requests are **not** automatically cancelled when a session ends.
- **`generateQrCode()`** only works once a `joinUrl` exists, i.e. after `start()`.
- **Settings have no setters.** `stuckThresholdMinutes`, `bottleneckThresholdPct`, `leaderboardTopN`
  and `allowSelfSelectGroups` are set directly from a settings form
  (`PATCH /api/sessions/:id/settings`). This is the smallest thing that lets staff change them.
- **Defaults** (not in the diagram): `stuckThresholdMinutes = 1` (deliberately low so a demo
  shows stuck students within a minute), `bottleneckThresholdPct = 25`, `leaderboardTopN = 3`,
  `allowSelfSelectGroups = true`.

### 3.3 Joining
- **`Student.joinSession(joinCode)`** requires the session to be ACTIVE and the student to be
  **enrolled in the session's course**. The code is matched case-insensitively. It returns
  `void`, so failures are thrown, and joining again keeps the existing Participation (one
  Participation per student per session). The route looks the session up afterwards to send
  the student there.
- **`joinCourse(enrollCode)`** enrolls the student in the course with that code
  (case-insensitive). Enrolling twice has no effect.
- **`joinGroup(g)`** checks, in order: session active → `SESSION_NOT_ACTIVE`; already in `g` →
  `ALREADY_MEMBER`; `!allowSelfSelectGroups` → `SELF_SELECT_DISABLED`; `!g.isOpenToJoin` →
  `GROUP_CLOSED`; otherwise the student leaves their old group, joins `g`, and gets `JOINED`.
  The diagram has no capacity attribute, so there is no "group full" result.
- **`Staff.moveStudent(p, g)`** bypasses `isOpenToJoin` and `allowSelfSelectGroups`. Passing
  `g = null` removes the student from their group.

### 3.4 Progress, stuck, bottlenecks
- **"Stuck" is time-based only:** `isStuck(t)` = status is `IN_PROGRESS` and
  `getDurationMinutes() >= t`. There is no STUCK status, and an open help request does not by itself mean stuck.
- **`getDurationMinutes()`** = whole minutes (floor) from `startedAt` to `completedAt`, or to
  now if the task is not finished. Before the task is started it is 0.
- **`SessionTask.getStuckCount()`** takes no argument. It uses its session's
  `stuckThresholdMinutes`, through the `SessionTask.session` back-reference.
- **`getStuckParticipants()`** returns participants with at least one stuck TaskProgress.
- **`getBottlenecks()`** returns tasks where `stuckCount / participantCount × 100 ≥ bottleneckThresholdPct`
  and `stuckCount > 0`.
- **`updateStatus(task, status)`** creates the TaskProgress the first time it's needed.
  `IN_PROGRESS` sets `startedAt` if it is not already set. `COMPLETED` sets `completedAt`, and
  also sets `startedAt` to now if the task was never started, giving a 0-minute duration.
  `NOT_STARTED` clears both timestamps. Only allowed while the session is ACTIVE.
- **`getCurrentTask()`** = the first task (by position) that is IN_PROGRESS. If there is none,
  the first that isn't COMPLETED. If all are done, `null`.

### 3.5 Scoring
- **A ScoreEntry needs a group** (`Group "1" *-- ScoreEntry`). A participant with **no group
  earns no points**. Their progress and `helpsGiven` are still tracked, and the UI tells them to
  join a group. Points are not awarded retroactively.
- **`scoreCompletion(p)`** returns a `TASK_COMPLETION` entry (`pointsPerTask`), plus a
  `SPEED_BONUS` entry (`speedBonusPoints`) when `getDurationMinutes() ≤ estimatedMinutes`.
  Each TaskProgress is scored **once**: completing it again after reopening awards nothing.
- **`scoreHelp(helper)`** returns a `PEER_HELP` entry (`pointsPerHelp`). It is added to the
  **helper's** group.
- **`creditHelper(helper)`** returns `false` if the session is not active, if the helper is
  yourself, or if the helper is in a different session. Otherwise it increments
  `helper.helpsGiven`, awards the points if the helper has a group, and returns `true`.
  **There is no limit on repeat credits.**
- **Points stay with the group that earned them.** Moving a student later does not move points.
  Under composition, removing a group (including via `randomizeGroups`) discards its points.
- **`Group.getScore()`** = sum of its entries' points. **`getProgressPct()`** = completed
  TaskProgress among members / (members × tasks) × 100.
- **`getTopGroups()`** = groups sorted by `getScore()` descending, first `leaderboardTopN`.
- **`Student.getTotalHelpsGiven()`** = sum of `helpsGiven` over all the student's participations.

### 3.6 Help queue
- **Queue order is FIFO.** `nextOpen()` returns the oldest OPEN request, or `null`.
- **`requestHelp(task)`**: if the participant already has an OPEN or CLAIMED request about
  the same task, it returns that one instead of creating a duplicate. `task` may be `null`,
  because the association is `0..1` (a general question), but the UI always passes a task.
- **Transitions:** `claim` only from OPEN. `resolve` and `cancel` from OPEN or CLAIMED, so
  resolving without claiming first is allowed. `cancel()` is done by the student who raised the
  request.
- **`assignHelpRequest(req, helper)`** calls `req.claim(helper)`. The helper must also have
  access to the session.

### 3.7 Tasks, lesson plans, layouts
- **Positions are 1-based.** `addTask(t, position)` inserts at that position and shifts later
  tasks down. An out-of-range position is clamped (append). `removeTask` and `reorderTasks`
  renumber the tasks.
- **`reorderTasks(order)`** must contain exactly the current items (a permutation).
- **`removeTask(t)`** also drops that task's TaskProgress records (composition). Score entries
  already earned stay with their group.
- **A LessonPlan can't contain the same TaskTemplate twice,** so `reorderTasks(List<TaskTemplate>)`
  is unambiguous. Creating a plan requires at least one task (`1..*`).
- **`TaskTemplate.instantiate(position)`** copies title, description, criteria and minutes into
  a new SessionTask linked by "copied from", and updates `lastUsedAt`.
- **`LessonPlan.applyTo(ses)`** **appends** the plan's tasks after any the session already has,
  records the "imports from" link, and updates `lastUsedAt`. Importing the same plan twice
  adds the tasks twice.
- **`Session.saveAsLessonPlan(name)`** builds a LessonPlan that **reuses** each task's source
  TaskTemplate (aggregation allows sharing). Session cannot reach its runner (`runs` is one-way),
  so the route then calls `staff.createTemplate(plan)` to record who owns the plan.
- **`Session.saveGroupLayout(name)`** creates one GroupTemplate per Group, with that group's
  students as members, saved for the session's course. It requires at least one group (`1..*`).
  Ownership is recorded the same way as for a lesson plan.
- **`GroupLayout.applyTo(ses)`** creates a Group for each GroupTemplate, reusing a group with
  the same name if one exists. It places members who have already joined, and records the
  "groups loaded from" link.
  **Interpretation:** layouts are usually applied *before* students join. So when a student joins a
  session that has a layout, `joinSession` puts them in their layout group automatically,
  matching group names.
- **`randomizeGroups(groupSize)`** replaces **all** groups with ⌈participants / groupSize⌉ new groups
  ("Group 1", "Group 2", …) and fills them round-robin from a shuffled list, so group sizes
  differ by at most one. Old groups' points are discarded, and the UI asks for confirmation.
- **`Template.duplicate()`** gives the copy a new id, the name "Copy of …", a fresh
  `createdAt`, and no `lastUsedAt`. A LessonPlan copy shares its TaskTemplates (aggregation).
  A GroupLayout copy deep-copies its GroupTemplates (composition). The caller then calls
  `staff.createTemplate(copy)`.
- **`TaskTemplate.name` vs `title`:** `name` is the label in the template library and `title`
  is what students see. In the UI, `name` defaults to `title`.

### 3.8 Visibility
`-` (private) attributes are **plain JS properties** with the exact diagram names, so the code
reads like the diagram. Privacy is kept by convention: state changes only through diagram methods.
The exception is the four session settings (§3.2), which have no setters. The serializer and
routes read attributes directly.
