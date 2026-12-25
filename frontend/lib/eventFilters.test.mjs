import assert from 'node:assert/strict';
import test from 'node:test';
import { isOpenForRegistration, matchesEventFilter } from './eventFilters.js';

const NOW = new Date('2026-12-25T10:00:00Z');

test('excludes events with expired registrationEnd from Open for Registration while keeping them in All Events', () => {
  const closedByDeadline = {
    _id: '1',
    title: 'Past Deadline Event',
    status: 'registration',
    registrationStart: '2026-12-01T00:00:00Z',
    registrationEnd: '2026-12-20T23:59:59Z',
    eventStart: '2026-12-28T00:00:00Z',
    eventEnd: '2026-12-31T23:59:59Z',
  };

  assert.equal(isOpenForRegistration(closedByDeadline, NOW), false);
  assert.equal(matchesEventFilter(closedByDeadline, 'registration', NOW), false);
  assert.equal(matchesEventFilter(closedByDeadline, 'all', NOW), true);
});

test('excludes events whose eventEnd has passed or backend flagged isRegistrationOpen=false', () => {
  const endedEvent = {
    _id: '2',
    title: 'Ended Event',
    status: 'registration',
    registrationStart: '2026-12-01T00:00:00Z',
    registrationEnd: '2026-12-30T23:59:59Z',
    eventEnd: '2026-12-24T00:00:00Z',
  };
  const serverClosedEvent = {
    _id: '3',
    title: 'Server Closed Event',
    status: 'registration',
    isRegistrationOpen: false,
  };

  assert.equal(matchesEventFilter(endedEvent, 'registration', NOW), false);
  assert.equal(matchesEventFilter(endedEvent, 'all', NOW), true);
  assert.equal(matchesEventFilter(serverClosedEvent, 'registration', NOW), false);
  assert.equal(matchesEventFilter(serverClosedEvent, 'all', NOW), true);
});

test('excludes closed, completed, cancelled, archived, draft, and ongoing statuses from Open for Registration', () => {
  const statuses = ['draft', 'completed', 'closed', 'cancelled', 'archived', 'ongoing'];

  for (const status of statuses) {
    const event = {
      _id: status,
      title: `${status} event`,
      status,
      registrationStart: '2026-12-01T00:00:00Z',
      registrationEnd: '2026-12-30T23:59:59Z',
      eventEnd: '2026-12-31T23:59:59Z',
    };

    assert.equal(matchesEventFilter(event, 'registration', NOW), false);
    assert.equal(matchesEventFilter(event, 'all', NOW), true);
  }
});

test('excludes upcoming events whose registrationStart has not started yet', () => {
  const upcomingEvent = {
    _id: '4',
    title: 'Upcoming Event',
    status: 'registration',
    registrationStart: '2026-12-26T00:00:00Z',
    registrationEnd: '2026-12-30T23:59:59Z',
  };

  assert.equal(matchesEventFilter(upcomingEvent, 'registration', NOW), false);
  assert.equal(matchesEventFilter(upcomingEvent, 'all', NOW), true);
});

test('retains events with active registration in both Open for Registration and All Events', () => {
  const activeRegistrationEvent = {
    _id: '5',
    title: 'RWOC 2026',
    status: 'registration',
    registrationStart: '2026-11-25T00:00:00Z',
    registrationEnd: '2027-03-25T00:00:00Z',
    eventStart: '2026-11-25T00:00:00Z',
    eventEnd: '2027-03-25T00:00:00Z',
    isRegistrationOpen: true,
  };
  const publishedActiveWindowEvent = {
    _id: '6',
    title: 'Active Published Event',
    status: 'published',
    registrationStart: '2026-12-20T00:00:00Z',
    registrationEnd: '2026-12-30T00:00:00Z',
  };

  assert.equal(matchesEventFilter(activeRegistrationEvent, 'registration', NOW), true);
  assert.equal(matchesEventFilter(activeRegistrationEvent, 'all', NOW), true);
  assert.equal(matchesEventFilter(publishedActiveWindowEvent, 'registration', NOW), true);
  assert.equal(matchesEventFilter(publishedActiveWindowEvent, 'all', NOW), true);
});
