import { describe, it, expect } from 'vitest';
import { layoutOverlapping } from '../../src/frontend/js/util/overlap.js';

function makeEvent(id, startHour, startMin, endHour, endMin) {
  return {
    id,
    start: new Date(2026, 3, 12, startHour, startMin),
    end: new Date(2026, 3, 12, endHour, endMin),
  };
}

describe('layoutOverlapping', () => {
  it('returns empty for empty input', () => {
    expect(layoutOverlapping([])).toEqual([]);
  });

  it('single event gets column 0, totalColumns 1', () => {
    const result = layoutOverlapping([makeEvent('a', 9, 0, 10, 0)]);
    expect(result).toHaveLength(1);
    expect(result[0].column).toBe(0);
    expect(result[0].totalColumns).toBe(1);
  });

  it('non-overlapping events each get column 0', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 10, 0),
      makeEvent('b', 10, 0, 11, 0),
      makeEvent('c', 11, 0, 12, 0),
    ]);
    for (const e of result) {
      expect(e.column).toBe(0);
      expect(e.totalColumns).toBe(1);
    }
  });

  it('two overlapping events get columns 0 and 1', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 11, 0),
      makeEvent('b', 10, 0, 12, 0),
    ]);
    expect(result).toHaveLength(2);
    const a = result.find(e => e.id === 'a');
    const b = result.find(e => e.id === 'b');
    expect(a.column).toBe(0);
    expect(b.column).toBe(1);
    expect(a.totalColumns).toBe(2);
    expect(b.totalColumns).toBe(2);
  });

  it('three-way overlap: all in same cluster with 3 columns', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 12, 0),
      makeEvent('b', 10, 0, 13, 0),
      makeEvent('c', 11, 0, 14, 0),
    ]);
    for (const e of result) {
      expect(e.totalColumns).toBe(3);
    }
    const cols = result.map(e => e.column).sort();
    expect(cols).toEqual([0, 1, 2]);
  });

  it('partial overlap: A overlaps B, B overlaps C, but A does not overlap C', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 10, 30),
      makeEvent('b', 10, 0, 11, 30),
      makeEvent('c', 11, 0, 12, 0),
    ]);
    // A and B overlap, B and C overlap => all in one cluster
    // Max simultaneous overlap is 2 (A+B or B+C)
    const a = result.find(e => e.id === 'a');
    const b = result.find(e => e.id === 'b');
    const c = result.find(e => e.id === 'c');
    expect(a.totalColumns).toBe(2);
    expect(b.totalColumns).toBe(2);
    expect(c.totalColumns).toBe(2);
    // A gets col 0, B gets col 1, C can reuse col 0 (A is done)
    expect(a.column).toBe(0);
    expect(b.column).toBe(1);
    expect(c.column).toBe(0);
  });

  it('two separate clusters', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 10, 0),
      makeEvent('b', 9, 30, 10, 30),
      makeEvent('c', 14, 0, 15, 0),
      makeEvent('d', 14, 30, 15, 30),
    ]);
    const a = result.find(e => e.id === 'a');
    const b = result.find(e => e.id === 'b');
    const c = result.find(e => e.id === 'c');
    const d = result.find(e => e.id === 'd');
    // Cluster 1: a+b
    expect(a.totalColumns).toBe(2);
    expect(b.totalColumns).toBe(2);
    // Cluster 2: c+d
    expect(c.totalColumns).toBe(2);
    expect(d.totalColumns).toBe(2);
  });

  it('touching events (end == start) do not overlap', () => {
    const result = layoutOverlapping([
      makeEvent('a', 9, 0, 10, 0),
      makeEvent('b', 10, 0, 11, 0),
    ]);
    // They don't overlap, so both get column 0
    expect(result.find(e => e.id === 'a').column).toBe(0);
    expect(result.find(e => e.id === 'b').column).toBe(0);
    expect(result.find(e => e.id === 'a').totalColumns).toBe(1);
  });

  it('handles unsorted input', () => {
    const result = layoutOverlapping([
      makeEvent('c', 11, 0, 12, 0),
      makeEvent('a', 9, 0, 11, 0),
      makeEvent('b', 10, 0, 12, 0),
    ]);
    const a = result.find(e => e.id === 'a');
    const b = result.find(e => e.id === 'b');
    expect(a.column).toBe(0);
    expect(b.column).toBe(1);
  });
});
