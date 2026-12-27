import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  generateNextQuestionId,
  parseRouteFromHash,
  statusToAction,
} from './appRoute';
import type { Question } from '../types/domain';

test('parseRouteFromHash handles defaults, nested product IDs, and module sub-tabs', () => {
  assert.equal(parseRouteFromHash('').section, 'home');
  assert.deepEqual(parseRouteFromHash('#products/dairy-milk-1'), {
    section: 'products',
    productId: 'dairy-milk-1',
    adminTab: 'overview',
    learningTab: 'overview',
    achievementsTab: 'overview',
    competitionsTab: 'competitions',
  });

  assert.equal(parseRouteFromHash('#learning/analytics').learningTab, 'analytics');
  assert.equal(parseRouteFromHash('#learning/invalid-tab').learningTab, 'overview');

  assert.equal(parseRouteFromHash('#achievements/wallet').achievementsTab, 'wallet');
  assert.equal(parseRouteFromHash('#competitions/duels').competitionsTab, 'duels');
  assert.equal(parseRouteFromHash('#unknown-section').section, 'home');
});

test('generateNextQuestionId increments deterministically past highest Q-NNN identifier', () => {
  const sample = [{ id: 'Q-101' }, { id: 'Q-114' }, { id: 'custom-id' }] as Question[];
  assert.equal(generateNextQuestionId(sample), 'Q-115');
  assert.equal(generateNextQuestionId([]), 'Q-101');
});

test('statusToAction maps content workflow transitions accurately', () => {
  assert.equal(statusToAction('Pending Review', 'Draft'), 'submitted');
  assert.equal(statusToAction('Approved', 'Pending Review'), 'approved');
  assert.equal(statusToAction('Published', 'Approved'), 'published');
  assert.equal(statusToAction('Archived', 'Published'), 'archived');
  assert.equal(statusToAction('Draft', 'Pending Review'), 'rejected');
  assert.equal(statusToAction('Draft', 'Draft'), 'updated');
});
