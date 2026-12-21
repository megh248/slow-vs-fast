import { describe, expect, it } from 'vitest';
import { applyOpen, buildTree, flatten, median, openKeys, shelfKey, toggleInSet, toggleInTree, BRANCHES, SHELVES } from './catalogue';

const [b] = BRANCHES, [s] = SHELVES, key = shelfKey(b, s);

describe('toggling', () => {
  it('in the tree flips one flag, but replaces every book object', () => {
    const before = buildTree(2);
    const after = toggleInTree(before, b, s);
    expect(after[b].shelves[s].open).toBe(true);
    expect(before[b].shelves[s].open).toBe(false);
    const other = (t: typeof before) => Object.values(t[BRANCHES[5]].shelves[s].books)[0];
    expect(other(after)).toEqual(other(before));
    expect(other(after)).not.toBe(other(before)); // this is what defeats React.memo
  });
  it('in a Set adds then removes the key without mutating', () => {
    const start = new Set<string>();
    const on = toggleInSet(start, key);
    expect([...on]).toEqual([key]);
    expect(start.size).toBe(0);
    expect(toggleInSet(on, key).size).toBe(0);
  });
});

describe('open state', () => {
  it('survives a round trip between the two models', () => {
    const open = new Set([b, key]);
    expect(openKeys(applyOpen(buildTree(1), open))).toEqual(open);
  });
});

describe('flatten', () => {
  const tree = buildTree(3);
  const count = (open: Set<string>) => flatten(tree, (k) => open.has(k)).length;
  it('contains only expanded rows', () => {
    expect(count(new Set())).toBe(BRANCHES.length);
    expect(count(new Set([b]))).toBe(BRANCHES.length + SHELVES.length);
    expect(count(new Set([b, key]))).toBe(BRANCHES.length + SHELVES.length + 3);
  });
  it('hides an open shelf inside a closed branch', () => expect(count(new Set([key]))).toBe(BRANCHES.length));
});

it('median handles odd and even lengths', () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
});
