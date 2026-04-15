/**
 * Column-packing algorithm for overlapping events.
 *
 * Given a list of events (each with start/end as Date objects),
 * assigns each event a `column` index and `totalColumns` count
 * so overlapping events sit side by side.
 *
 * Algorithm:
 * 1. Sort events by start time (ties broken by longer duration first).
 * 2. Greedily assign each event to the leftmost column that doesn't
 *    overlap with it.
 * 3. Group connected overlapping events into clusters.
 * 4. Each event's totalColumns = the max column count in its cluster.
 *
 * @param {Array} events - [{ id, start: Date, end: Date, ...rest }]
 * @returns {Array} - [{ id, column, totalColumns, ...rest }]
 */
export function layoutOverlapping(events) {
  if (events.length === 0) return [];

  // Sort: earliest start first, then longest duration first (for ties)
  const sorted = [...events].sort((a, b) => {
    const diff = a.start - b.start;
    if (diff !== 0) return diff;
    return (b.end - b.start) - (a.end - a.start);
  });

  // Assign columns greedily
  // columns[i] = the end time of the last event placed in column i
  const columns = [];
  const assignments = new Map(); // id -> { column }

  for (const event of sorted) {
    let placed = false;
    for (let col = 0; col < columns.length; col++) {
      if (columns[col] <= event.start) {
        columns[col] = event.end;
        assignments.set(event.id, { column: col });
        placed = true;
        break;
      }
    }
    if (!placed) {
      assignments.set(event.id, { column: columns.length });
      columns.push(event.end);
    }
  }

  // Build overlap clusters (connected components)
  // Two events are connected if they overlap in time
  const clusters = buildClusters(sorted);

  // For each cluster, find the max column count
  const result = sorted.map(event => {
    const { column } = assignments.get(event.id);
    const cluster = clusters.get(event.id);
    const totalColumns = cluster.maxColumns;
    return { ...event, column, totalColumns };
  });

  return result;
}

/**
 * Build connected overlap clusters.
 * Returns a Map from event id to its cluster object { maxColumns }.
 */
function buildClusters(sortedEvents) {
  const clusterMap = new Map(); // event id -> cluster ref

  // We'll use a simple sweep: maintain active events.
  // When a new event starts, it joins the cluster of any event it overlaps with.
  // All overlapping events share the same cluster object.

  // Use union-find for efficiency
  const parent = new Map();

  function find(id) {
    if (parent.get(id) !== id) {
      parent.set(id, find(parent.get(id)));
    }
    return parent.get(id);
  }

  function union(a, b) {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      parent.set(ra, rb);
    }
  }

  for (const event of sortedEvents) {
    parent.set(event.id, event.id);
  }

  // Check pairwise overlaps (within sorted order, we can stop early)
  for (let i = 0; i < sortedEvents.length; i++) {
    for (let j = i + 1; j < sortedEvents.length; j++) {
      if (sortedEvents[j].start >= sortedEvents[i].end) break;
      union(sortedEvents[i].id, sortedEvents[j].id);
    }
  }

  // Group events by cluster root
  const clusterGroups = new Map(); // root id -> [event ids]
  for (const event of sortedEvents) {
    const root = find(event.id);
    if (!clusterGroups.has(root)) clusterGroups.set(root, []);
    clusterGroups.get(root).push(event.id);
  }

  // For each cluster, count distinct columns used
  // We need the column assignments -- but we don't have them here.
  // Instead, the max columns for a cluster = the max overlap depth at any point.
  // We can compute this from the greedy assignment: it's the number of distinct columns
  // used by events in this cluster.
  // Since we don't pass columns here, we compute max overlap directly.

  const result = new Map();
  for (const [root, ids] of clusterGroups) {
    const clusterEvents = ids.map(id => sortedEvents.find(e => e.id === id));
    const maxCols = computeMaxOverlap(clusterEvents);
    const cluster = { maxColumns: maxCols };
    for (const id of ids) {
      result.set(id, cluster);
    }
  }

  return result;
}

/**
 * Compute the maximum number of simultaneously overlapping events.
 */
function computeMaxOverlap(events) {
  const points = [];
  for (const e of events) {
    points.push({ time: e.start.getTime(), type: 1 });
    points.push({ time: e.end.getTime(), type: -1 });
  }
  // Sort by time, with ends before starts at the same time
  points.sort((a, b) => a.time - b.time || a.type - b.type);

  let current = 0;
  let max = 0;
  for (const p of points) {
    current += p.type;
    if (current > max) max = current;
  }
  return max;
}
