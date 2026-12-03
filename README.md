# Gamified Assignment Dashboard: prototype

A clickable localhost demo of the class diagram in [gamified-dashboard.mmd](gamified-dashboard.mmd).
All state is in memory and resets on restart. There is no real login and no database.

```bash
npm install && npm start
# open http://localhost:3000
```

- Domain model (compare to the diagram): [src/domain/](src/domain/)
- Everything added or interpreted: [ADDITIONS.md](ADDITIONS.md)

## Demo walkthrough

Use **two browser tabs**. Each tab keeps its own signed-in user.

**Tab 1: staff**

1. Sign in as **Prof. Dana Rivera**.
2. Set up a course and session:
   1. Under *Create course*, enter a name (e.g. `CS 201: Data Structures`) and a term.
   2. On the new course card, tick students and click **Enroll selected**. Optionally add Sam Lee as a TA.
   3. Create a session (e.g. `Week 1 Lab`). This opens the session page.
   4. Click **Import** next to *Import lesson plan* ("Intro Lab").
   5. Under Groups, add a couple of groups (e.g. `Red`, `Blue`).
3. Click **▶ Start session**. The join code, join URL and QR code appear.

**Tab 2: student**

4. Open `http://localhost:3000` in a second tab and sign in as a student you enrolled (e.g. **Ava Chen**).
5. Enter the join code, or open the join URL. Click **Join** on a group.
6. Set a task to *in progress*, then *completed*. Points appear on the leaderboard.
7. Set another task to *in progress* and click **✋ Request help**.

**Back in Tab 1**

8. Watch the dashboard. It refreshes every 3 s.
   - **Stuck participants** and **Bottlenecks** fill in after 1 minute in progress (the default stuck threshold). To see them right away, set *Stuck after* to `0` in Settings.
   - In the **Help queue**, click **Claim** (or **Claim next**), then **✓ Resolve**.

**Peer credit**

9. Sign in as a second student in another tab, join the session and join a group.
10. From either student, choose the other under **Credit a helper** and click **👏 Credit**. The helper's group gains 3 points on both leaderboards.

**End and save**

11. In Tab 1, click **■ End session**. Then click **Save as lesson plan** and **Save group layout**. Both now appear in the template library on Staff home.

Scoring rules (diagram defaults): +10 per completed task, +5 if finished within the estimate, and +3 per peer-help credit. Points go to your group.

To let phones scan the QR code, start with `BASE_URL=http://<your-LAN-IP>:3000 npm start`.
