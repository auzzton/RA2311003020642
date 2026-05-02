# Notification System Design

---

## Stage 1

### What the platform needs to do

Students need to see notifications when they log in — placements, results, events. The frontend needs to know:
- What notifications exist for a given user
- Which ones are unread
- A way to get only the most important ones (priority inbox)
- Something to push new notifications in real time without polling every few seconds

### REST API Contract

All endpoints require `Authorization: Bearer <token>` in the headers. Responses always return `Content-Type: application/json`.

---

#### Get all notifications for the logged-in student

```
GET /api/v1/notifications
```

Query params (all optional):
- `type` — filter by `Placement | Result | Event`
- `isRead` — filter by `true | false`
- `limit` — default 20
- `cursor` — for cursor-based pagination (ID of last seen notification)

**Response 200:**
```json
{
  "notifications": [
    {
      "id": "d146095a-0d86-4a34-9e69-3900a14576bc",
      "type": "Placement",
      "message": "CSX Corporation hiring",
      "isRead": false,
      "createdAt": "2026-05-02T05:49:45Z"
    }
  ],
  "nextCursor": "abc123",
  "hasMore": true
}
```

---

#### Get priority inbox (top n unread, ranked by importance)

```
GET /api/v1/notifications/priority?n=10
```

**Response 200:**
```json
{
  "notifications": [...],
  "requested": 10,
  "returned": 10
}
```

---

#### Mark a single notification as read

```
PATCH /api/v1/notifications/:id/read
```

**Response 200:**
```json
{
  "id": "d146095a-...",
  "isRead": true
}
```

---

#### Mark all notifications as read

```
PATCH /api/v1/notifications/read-all
```

**Response 200:**
```json
{ "updated": 14 }
```

---

#### Real-time notifications

WebSockets or SSE — I'd go with **Server-Sent Events (SSE)** here. Notifications only flow one way (server → client), so WebSockets is overkill. SSE is simpler, works over HTTP/1.1, and browsers handle reconnections automatically.

```
GET /api/v1/notifications/stream
```

Headers from client:
```
Authorization: Bearer <token>
Accept: text/event-stream
```

The server keeps the connection open and pushes events:
```
event: notification
data: {"id":"...","type":"Placement","message":"Google hiring","createdAt":"..."}
```

On the frontend, just use `new EventSource('/api/v1/notifications/stream')` with the auth header passed as a query param (since `EventSource` doesn't support custom headers).

---

## Stage 2

### Database choice — PostgreSQL

Notifications have a fixed, predictable shape: a type, a message, a student it belongs to, a timestamp, and whether it's been read. That screams relational. PostgreSQL gives us:

- Strong typing with enums for notification type
- Fast filtering with indexes on `student_id`, `is_read`, `created_at`
- ACID guarantees — a notification either exists or it doesn't, no partial writes
- Excellent support for the kinds of queries we need (`ORDER BY`, `WHERE`, pagination)

A document store like MongoDB would work too, but we don't gain much from schema flexibility here since the shape is fixed. The query patterns are relational by nature.

### Schema

```sql
CREATE TABLE students (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  email       VARCHAR(255) UNIQUE NOT NULL,
  roll_no     VARCHAR(50)  UNIQUE NOT NULL,
  created_at  TIMESTAMP DEFAULT NOW()
);

CREATE TYPE notification_type AS ENUM ('Placement', 'Result', 'Event');

CREATE TABLE notifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id          INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  notification_type   notification_type NOT NULL,
  message             TEXT NOT NULL,
  is_read             BOOLEAN DEFAULT FALSE,
  created_at          TIMESTAMP DEFAULT NOW()
);

-- indexes we'll actually need
CREATE INDEX idx_notif_student     ON notifications(student_id);
CREATE INDEX idx_notif_student_unread ON notifications(student_id, is_read, created_at DESC);
CREATE INDEX idx_notif_type_date   ON notifications(notification_type, created_at DESC);
```

### What breaks as data grows

At 50K students and 5M notifications it's manageable. At 500K students and 500M notifications, a few things start hurting:

- **Full table scans** if queries aren't properly indexed — `ORDER BY created_at DESC` without an index on that column will sort the whole table
- **The `notifications` table becomes a hot spot** — every user login hits it, every notification delivery writes to it
- **Marking all as read becomes slow** — `UPDATE notifications SET is_read = true WHERE student_id = X AND is_read = false` touches potentially thousands of rows

One practical approach for very large scale: partition the table by `created_at` (monthly partitions), so old data doesn't affect query performance on recent notifications.

### Queries for Stage 1 APIs

**Get unread notifications for a student (paginated):**
```sql
SELECT id, notification_type, message, is_read, created_at
FROM notifications
WHERE student_id = $1
  AND is_read = false
ORDER BY created_at DESC
LIMIT $2
OFFSET $3;
```

**Mark one notification as read:**
```sql
UPDATE notifications
SET is_read = true
WHERE id = $1 AND student_id = $2
RETURNING id, is_read;
```

**Mark all as read for a student:**
```sql
UPDATE notifications
SET is_read = true
WHERE student_id = $1 AND is_read = false;
```

**Get notifications by type:**
```sql
SELECT id, notification_type, message, is_read, created_at
FROM notifications
WHERE student_id = $1
  AND notification_type = $2
ORDER BY created_at DESC
LIMIT 20;
```

---

## Stage 3

### The slow query

```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

The query is logically correct — it returns the right rows. The problem is performance.

**Why it's slow at 5M rows:**

1. If there's no index on `(studentID, isRead)`, Postgres does a sequential scan — reads every single row in the table and filters. At 5M rows that's a lot of I/O.
2. Even with a basic index on `studentID`, once it finds the matching rows it still has to sort them by `createdAt DESC` unless there's an index that covers the sort too.
3. `SELECT *` pulls every column across the wire unnecessarily.
4. There's no `LIMIT`, so if student 1042 has 2000 unread notifications, all 2000 come back.

**Likely computation cost:** O(n) for the scan where n is the total number of rows. At 5M rows, each query is effectively reading a large portion of the table. With 50K students all loading their notifications on page load simultaneously, this brings the DB to its knees.

**What to change:**

```sql
-- add this index (covers filter + sort in one shot)
CREATE INDEX idx_notif_student_unread_date
ON notifications(student_id, is_read, created_at DESC);

-- rewrite the query
SELECT id, notification_type, message, created_at
FROM notifications
WHERE student_id = 1042
  AND is_read = false
ORDER BY created_at DESC
LIMIT 50;
```

The composite index `(student_id, is_read, created_at DESC)` lets Postgres jump straight to student 1042's unread notifications, already sorted. No full scan, no sort step.

### Should we add indexes on every column?

No — this is genuinely bad advice and would make things worse.

Each index is a separate B-tree that Postgres has to maintain. Every `INSERT`, `UPDATE`, or `DELETE` has to update all applicable indexes. Notifications are written at high frequency (every time the HR portal sends an alert or a result is published). With indexes on every column, each write touches 8-10 indexes instead of 1-2. Write throughput drops, and insert latency goes up.

On top of that, the query planner gets confused when there are too many indexes — it might pick a suboptimal one, or spend more time evaluating which index to use than it saves.

Index only the columns that appear in `WHERE` clauses, `JOIN` conditions, or `ORDER BY` in your actual queries. Everything else is overhead.

### Students who received a Placement notification in the last 7 days

```sql
SELECT DISTINCT s.id, s.name, s.email, s.roll_no
FROM students s
JOIN notifications n ON n.student_id = s.id
WHERE n.notification_type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days'
ORDER BY s.id;
```

---

## Stage 4

### Notifications on every page load are killing the DB

When 50K students log in (say, after exam results drop), every single one hits the DB simultaneously. The connection pool fills up, queries queue up, and response times spike.

There are a few approaches, each with tradeoffs:

---

**Option 1: Redis cache per student**

On first load, fetch from DB and store in Redis with a short TTL (say 60 seconds). Subsequent requests within that window hit Redis, not Postgres.

```
GET /api/v1/notifications
→ check Redis key: notif:{student_id}
  → cache hit: return immediately
  → cache miss: query DB, write to Redis with TTL, return
```

When a new notification is created for a student, invalidate their cache key.

*Pros:* Dramatic reduction in DB read load. Redis reads are microsecond-fast.

*Cons:* Cache invalidation is tricky. If a notification is marked read on device A and device B has a cached response, device B shows stale data until TTL expires. You have to decide how stale is acceptable.

---

**Option 2: Pagination instead of loading everything**

Most students don't scroll past the first 20 notifications. Fetching 500 rows when only 20 are visible is wasteful.

Cursor-based pagination with a `LIMIT 20` means each query is fast and cheap. The "load more" button or infinite scroll triggers the next page.

*Pros:* Simple, always consistent (no stale cache). Works well for the common case.

*Cons:* If a student wants to search or jump to old notifications, they have to page through. Not a real problem for most notification UIs.

---

**Option 3: Read replicas**

Route all `SELECT` queries to a read replica, keep writes on the primary. This scales read throughput horizontally.

*Pros:* Completely transparent to the application beyond the connection string. No cache invalidation logic needed.

*Cons:* Replication lag — a notification created 200ms ago might not appear on the replica yet. For notifications, a 1-2 second delay is usually acceptable. Infrastructure cost goes up.

---

In practice, the right answer is **pagination first** (it's free and fixes the worst case), then **Redis caching** as traffic grows, and **read replicas** once the DB itself is the bottleneck.

---

## Stage 5

### What's wrong with notify_all()

```python
function notify_all(student_ids: array, message: string):
  for student_id in student_ids:
    send_email(student_id, message)   # calls Email API
    save_to_db(student_id, message)   # DB insert
    push_to_app(student_id, message)  # real-time
```

Several problems:

1. **It's synchronous and sequential.** With 50K students, if each iteration takes 50ms (email API call + DB write + push), the total is 2500 seconds. The HTTP request that triggered this never returns.

2. **No error isolation.** When `send_email` fails for student 200, the function either crashes and stops (students 201-50000 get nothing) or swallows the error and continues (student 200 just silently missed the email with no record of failure).

3. **No retry logic.** Transient email API failures (rate limits, timeouts) permanently lose those sends.

4. **DB inserts are not batched.** 50K individual `INSERT` statements instead of one batch insert. Each round trip to the DB adds latency.

5. **Email and DB are tightly coupled in the loop.** If the DB insert succeeds but the email fails, there's no consistent record of what state each student is in.

---

### When send_email failed for 200 students midway

Those 200 students simply never received their email. Since there's no retry mechanism and no log of which students succeeded or failed, there's no way to re-run just the failed ones. The only option is to run the whole thing again and hope students who already received the email don't mind getting it twice.

---

### Redesigned approach

The key insight is: **save to DB first, always.** The DB is the source of truth. Email and push are delivery mechanisms — they can fail and retry without affecting data integrity.

```
1. Bulk insert all notifications to DB in one transaction
2. Enqueue a job for each student (or batch of students) in a message queue
3. Worker pool processes the queue — send email + push per student
4. Failed jobs go back into the queue with exponential backoff
5. After N retries, move to a dead letter queue for manual review
```

**Revised pseudocode:**

```typescript
async function notify_all(student_ids: string[], message: string) {
  // single transaction, all or nothing
  await db.batch_insert(
    student_ids.map(id => ({ student_id: id, message, type: "Placement" }))
  );

  // enqueue in chunks so the queue doesn't get slammed at once
  for (const batch of chunk(student_ids, 100)) {
    await queue.addBulk(batch.map(id => ({ data: { student_id: id, message } })));
  }
}

// worker — runs N instances in parallel
async function worker(job: Job) {
  const { student_id, message } = job.data;

  await Promise.allSettled([
    send_email(student_id, message),
    push_to_app(student_id, message),
  ]);
  // allSettled means one failing doesn't block the other
}
```

Bull (Node.js) or BullMQ handles the retry logic, concurrency, and dead letter queue out of the box. The worker pool can scale horizontally — run 10 workers and you process 10 students in parallel instead of 1.

---

**Should saving to DB and sending email happen in the same step?**

No. They're different concerns with different failure modes:

- The DB insert is a local operation that should always succeed
- The email depends on an external service with its own rate limits, downtime, and latency
- Coupling them means a flaky email provider causes you to lose notification records, which is worse

Save to DB immediately. Treat email (and push) as async side effects that eventually happen. This is the standard pattern for any notification system at scale — the notification *exists* from the moment it's in the DB, and delivery is best-effort with retries.

---

## Stage 6

### Priority Inbox Implementation

The actual code lives in `notification_app_be/src/priority.ts`. Here's the thinking behind it.

**Scoring**

Two signals matter: what type the notification is, and how recent it is.

Type weights:
- Placement → 3 (highest, career-critical)
- Result → 2 (important but less urgent)
- Event → 1 (informational)

Both signals are normalized to a 0–1 range so they can be blended:

```
typeScore  = weight / 3              → 0.33 to 1.0
recency    = (ts - oldest) / range   → 0.0 to 1.0

finalScore = typeScore * 0.6 + recency * 0.4
```

Type gets 60% of the weight because a Placement notification from yesterday should outrank an Event from this morning. But recency still matters — a Placement from 3 months ago probably shouldn't beat a fresh Result.

**Why a min-heap and not just sort()**

If you use `notifications.sort(byScore).slice(0, n)`, you're doing O(n log n) work every time. For n=10 out of 1000 notifications, you're sorting 990 notifications you're going to throw away.

A min-heap of size k gives you O(n log k). You iterate through all notifications once, and for each one: if its score beats the weakest item currently in your top-k (the root of the min-heap), you pop the root and push the new one. The heap always holds exactly the top k.

```
for each notification:
  score = compute(notification)
  if heap.size < k:
    heap.push({ notification, score })
  else if score > heap.root.score:
    heap.pop()
    heap.push({ notification, score })
```

**As new notifications keep streaming in**

You run the same logic. When a new notification arrives, compute its score and compare it against the current heap root. If it's better, it displaces the weakest item in your top-10. The heap stays at size 10 always. Each incoming notification costs O(log k) — constant and fast regardless of total volume.

The implementation handles recency normalization by recalculating the oldest/newest bounds each time `getTopN` is called, which is fine since we're fetching from the test server on each request anyway. In a streaming setup (SSE), you'd update the bounds incrementally.
