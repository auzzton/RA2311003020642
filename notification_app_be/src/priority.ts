import { Notification, NotificationType } from "./api";

// placement carries the most weight, events the least
const TYPE_WEIGHT: Record<NotificationType, number> = {
  Placement: 3,
  Result: 2,
  Event: 1,
};

type ScoredNotification = {
  notification: Notification;
  score: number;
};

function computeScore(
  n: Notification,
  oldest: number,
  newest: number
): number {
  const range = newest - oldest || 1;
  const ts = new Date(n.Timestamp).getTime();

  // recency: 0 (oldest) → 1 (newest)
  const recency = (ts - oldest) / range;

  // type importance: normalized to 0.33 → 1
  const typeScore = TYPE_WEIGHT[n.Type] / 3;

  // type gets more weight since a fresh event shouldn't beat an old placement
  return typeScore * 0.6 + recency * 0.4;
}

// min-heap so we can efficiently maintain top-n
// the root is always the lowest-scored item in the heap
class MinHeap {
  private data: ScoredNotification[] = [];

  get size(): number {
    return this.data.length;
  }

  peek(): ScoredNotification | undefined {
    return this.data[0];
  }

  push(item: ScoredNotification): void {
    this.data.push(item);
    this.bubbleUp(this.data.length - 1);
  }

  pop(): ScoredNotification | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(i: number): void {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (this.data[parent]!.score > this.data[i]!.score) {
        [this.data[parent], this.data[i]] = [this.data[i]!, this.data[parent]!];
        i = parent;
      } else {
        break;
      }
    }
  }

  private sinkDown(i: number): void {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;

      if (left < n && this.data[left]!.score < this.data[smallest]!.score)
        smallest = left;
      if (right < n && this.data[right]!.score < this.data[smallest]!.score)
        smallest = right;

      if (smallest === i) break;

      [this.data[i], this.data[smallest]] = [
        this.data[smallest]!,
        this.data[i]!,
      ];
      i = smallest;
    }
  }
}

// returns top n notifications sorted by priority (highest first)
export function getTopN(
  notifications: Notification[],
  n: number
): Notification[] {
  if (notifications.length === 0) return [];

  const timestamps = notifications.map((notif) =>
    new Date(notif.Timestamp).getTime()
  );
  const oldest = Math.min(...timestamps);
  const newest = Math.max(...timestamps);

  const heap = new MinHeap();

  for (const notif of notifications) {
    const s = computeScore(notif, oldest, newest);

    if (heap.size < n) {
      heap.push({ notification: notif, score: s });
    } else if (heap.peek() && s > heap.peek()!.score) {
      // this notification beats the weakest one currently in the top-n
      heap.pop();
      heap.push({ notification: notif, score: s });
    }
  }

  // pop gives ascending order, so we reverse
  const result: Notification[] = [];
  while (heap.size > 0) {
    result.unshift(heap.pop()!.notification);
  }

  return result;
}
