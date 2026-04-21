/**
 * Recurrence engine.
 *
 * Recurrence rule schema (stored on event.recurrence):
 * {
 *   type: 'daily' | 'weekly' | 'monthly' | 'yearly',
 *   interval: 1,           // every N units (every 2 weeks, etc.)
 *   days_of_week: [1,3,5], // for weekly: 0=Mon, 6=Sun (only for weekly type)
 *   end_type: 'never' | 'count' | 'date',
 *   end_count: 10,         // if end_type === 'count'
 *   end_date: '2026-12-31',// if end_type === 'date'
 *   exceptions: [],        // ISO date strings of skipped occurrences
 * }
 *
 * Expansion produces "virtual" event instances that carry
 * `_recurrenceParentId` and `_recurrenceDate` fields but
 * otherwise look like normal events.
 */

import { addDays, toLocalISO, toDateISO } from './date.js';
import { expandPlaceholders } from './placeholders.js';

/**
 * Expand a recurring event into individual instances within a date range.
 *
 * @param {Object} event - the stored event with .recurrence set
 * @param {Date} rangeStart - start of the visible range
 * @param {Date} rangeEnd - end of the visible range
 * @returns {Array} array of virtual event instances
 */
export function expandRecurrence(event, rangeStart, rangeEnd, { maxInstances = 500, weekStartDay = 0 } = {}) {
  const rule = event.recurrence;
  if (!rule || !rule.type) return [event];

  const eventStart = new Date(event.start);
  const eventEnd = new Date(event.end);
  const durationMs = eventEnd.getTime() - eventStart.getTime();

  const exceptions = new Set(rule.exceptions || []);
  const instances = [];

  let count = 0;
  let cursor = new Date(eventStart);

  while (count < maxInstances) {
    if (rule.end_type === 'count' && count >= (rule.end_count || 1)) break;
    if (rule.end_type === 'date' && cursor > new Date(rule.end_date + 'T23:59:59')) break;

    if (rule.type === 'weekly' && rule.days_of_week?.length > 0) {
      count = expandWeeklyOccurrences(
        cursor, rule, eventStart, durationMs, exceptions,
        rangeStart, rangeEnd, event, instances, count, maxInstances, weekStartDay
      );
      cursor = addDays(cursor, 7 * (rule.interval || 1));
    } else {
      const occEnd = new Date(cursor.getTime() + durationMs);
      const occDateKey = toDateISO(cursor);

      if (!exceptions.has(occDateKey) && occEnd > rangeStart && cursor < rangeEnd) {
        instances.push(makeInstance(event, new Date(cursor), occEnd, occDateKey, count, weekStartDay));
      }
      count++;
      cursor = advanceCursor(cursor, rule);
    }

    if (cursor > rangeEnd && (rule.end_type === 'never' || rule.end_type === 'count')) {
      if (cursor.getTime() - rangeEnd.getTime() > 365 * 86400000) break;
      if (cursor > rangeEnd) break;
    }
  }

  return instances;
}

function expandWeeklyOccurrences(
  cursor, rule, eventStart, durationMs, exceptions,
  rangeStart, rangeEnd, event, instances, count, maxInstances, weekStartDay
) {
  const weekStart = new Date(cursor);
  for (const dow of rule.days_of_week) {
    if (count >= maxInstances) break;
    const dayOffset = ((dow - mondayIndex(weekStart)) + 7) % 7;
    const occ = addDays(weekStart, dayOffset);
    setTimeFrom(occ, eventStart);

    if (occ < eventStart) continue;
    if (rule.end_type === 'count' && count >= (rule.end_count || 1)) break;
    if (rule.end_type === 'date' && occ > new Date(rule.end_date + 'T23:59:59')) break;

    const occEnd = new Date(occ.getTime() + durationMs);
    const occDateKey = toDateISO(occ);

    if (!exceptions.has(occDateKey) && occEnd > rangeStart && occ < rangeEnd) {
      instances.push(makeInstance(event, occ, occEnd, occDateKey, count, weekStartDay));
    }
    count++;
  }
  return count;
}

function makeInstance(parentEvent, start, end, dateKey, occurrenceCount, weekStartDay) {
  // occurrenceCount is 0-based; expandPlaceholders converts using starting_index (default 1)
  const startingIndex = parentEvent.recurrence?.starting_index ?? 1;
  const expandedTitle = expandPlaceholders(
    parentEvent.title,
    occurrenceCount + 1, // make 1-based before passing
    startingIndex,
    start,
    weekStartDay,
  );

  return {
    ...parentEvent,
    id: parentEvent.id, // same ID so selection/edit works
    title: expandedTitle,
    start: toLocalISO(start),
    end: toLocalISO(end),
    _recurrenceParentId: parentEvent.id,
    _recurrenceDate: dateKey,
    _recurrenceOccurrenceIndex: occurrenceCount + 1,
    _isRecurrenceInstance: true,
  };
}

function advanceCursor(cursor, rule) {
  const interval = rule.interval || 1;
  const d = new Date(cursor);
  switch (rule.type) {
    case 'daily':
      d.setDate(d.getDate() + interval);
      break;
    case 'weekly':
      d.setDate(d.getDate() + 7 * interval);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + interval);
      break;
    case 'yearly':
      d.setFullYear(d.getFullYear() + interval);
      break;
  }
  return d;
}

function mondayIndex(date) {
  return (date.getDay() + 6) % 7; // 0=Mon
}

function setTimeFrom(target, source) {
  target.setHours(source.getHours(), source.getMinutes(), source.getSeconds(), source.getMilliseconds());
}

/**
 * Check if an event is the "base" recurring event (not an expanded instance).
 */
export function isRecurringEvent(event) {
  return event.recurrence && event.recurrence.type && !event._isRecurrenceInstance;
}

/**
 * Add an exception date to a recurring event (skip one occurrence).
 */
export function addException(recurrence, dateISO) {
  if (!recurrence.exceptions) recurrence.exceptions = [];
  if (!recurrence.exceptions.includes(dateISO)) {
    recurrence.exceptions.push(dateISO);
  }
  return recurrence;
}
