import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_TAB_GROUPS,
  ADMIN_TABS,
  MAIN_NAVIGATION,
  NAV_GROUPS,
  isValidAdminTab,
  isValidNavSection,
} from '../config/navigation';

test('MAIN_NAVIGATION items have unique ids and valid group references', () => {
  const validGroups = new Set(NAV_GROUPS.map((g) => g.id));
  const ids = new Set<string>();

  for (const item of MAIN_NAVIGATION) {
    assert.ok(!ids.has(item.id), `Duplicate nav id: ${item.id}`);
    ids.add(item.id);
    assert.ok(validGroups.has(item.group), `Invalid nav group on ${item.id}: ${item.group}`);
    assert.equal(isValidNavSection(item.id), true);
  }
  assert.equal(isValidNavSection('nonexistent-route'), false);
});

test('ADMIN_TABS items map cleanly to the 4 compact top-level groups with zero duplicates', () => {
  assert.equal(ADMIN_TAB_GROUPS.length, 4);
  const validGroups = new Set(ADMIN_TAB_GROUPS.map((g) => g.id));
  const ids = new Set<string>();

  for (const tab of ADMIN_TABS) {
    assert.ok(!ids.has(tab.id), `Duplicate admin tab id: ${tab.id}`);
    ids.add(tab.id);
    assert.ok(validGroups.has(tab.group), `Invalid group on admin tab ${tab.id}`);
    assert.equal(isValidAdminTab(tab.id), true);
  }

  for (const group of ADMIN_TAB_GROUPS) {
    const count = ADMIN_TABS.filter((tab) => tab.group === group.id).length;
    assert.ok(count >= 1, `Admin tab group ${group.id} should contain at least one tab`);
  }
  assert.equal(isValidAdminTab('unknown-tab'), false);
});
