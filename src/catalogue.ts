// Pure data functions: no React in here, so they are easy to test.

export type Book = { id: string; title: string; author: string; year: number; onLoan: boolean };

/** The "slow" shape: UI state (`open`) lives inside the data. */
export type Shelf = { open: boolean; books: Record<string, Book> };
export type Branch = { open: boolean; shelves: Record<string, Shelf> };
export type Tree = Record<string, Branch>;

export const BRANCHES = ['Harbour', 'Old Mill', 'Riverside', 'Station Road', 'Hilltop', 'Market Square',
  'Northgate', 'Orchard', 'Lakeside', 'Castle Street', 'Canal', 'Elm Park', 'Southfield', 'Abbey',
  'Bridge End', 'Foundry', 'Lighthouse', 'Meadow', 'Quayside', 'Westbrook'].map((n) => `${n} Library`);
export const SHELVES = ['Architecture', 'Biography', 'Cookery', 'Crime', 'Gardening', 'History',
  'Maps', 'Music', 'Natural history', 'Poetry'];

const A = ['The Quiet', 'A Borrowed', 'The Last', 'An Uncertain', 'The Paper', 'A Distant', 'The Salt', 'The Winter'];
const B = ['Garden', 'Atlas', 'Orchard', 'Staircase', 'Harbour', 'Letter', 'Machine', 'Lantern', 'Kitchen', 'Map'];
const F = ['Ines', 'Tomas', 'Leela', 'Owen', 'Maya', 'Jonas', 'Farah', 'Clara'];
const L = ['Marlow', 'Okafor', 'Lindqvist', 'Rao', 'Pereira', 'Hale', 'Novak', 'Brandt', 'Sato'];

/** Deterministic, so slow and fast always get identical data. */
export function buildTree(booksPerShelf: number, open: ReadonlySet<string> = new Set()): Tree {
  let seed = 7;
  const next = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
  const tree: Tree = {};
  BRANCHES.forEach((branch, b) => {
    const shelves: Record<string, Shelf> = {};
    SHELVES.forEach((shelf, s) => {
      const books: Record<string, Book> = {};
      for (let i = 0; i < booksPerShelf; i++) {
        const id = `b${b}-${s}-${i}`;
        books[id] = {
          id,
          title: `${A[next(A.length)]} ${B[next(B.length)]}`,
          author: `${F[next(F.length)]} ${L[next(L.length)]}`,
          year: 1950 + next(75),
          onLoan: next(101) < 25,
        };
      }
      shelves[shelf] = { open: open.has(shelfKey(branch, shelf)), books };
    });
    tree[branch] = { open: open.has(branch), shelves };
  });
  return tree;
}

export const shelfKey = (branch: string, shelf: string) => `${branch}/${shelf}`;

/** SLOW: flipping one boolean copies every book in the catalogue. */
export function toggleInTree(tree: Tree, branch: string, shelf?: string): Tree {
  const copy = structuredClone(tree);
  const node = shelf ? copy[branch].shelves[shelf] : copy[branch];
  node.open = !node.open;
  return copy;
}

/** FAST: flipping one key copies a small Set and leaves the data alone. */
export function toggleInSet(open: ReadonlySet<string>, key: string): Set<string> {
  const copy = new Set(open);
  if (!copy.delete(key)) copy.add(key);
  return copy;
}

export function openKeys(tree: Tree): Set<string> {
  const keys = new Set<string>();
  for (const b of Object.keys(tree)) {
    if (tree[b].open) keys.add(b);
    for (const s of Object.keys(tree[b].shelves)) if (tree[b].shelves[s].open) keys.add(shelfKey(b, s));
  }
  return keys;
}

export function applyOpen(tree: Tree, open: ReadonlySet<string>): Tree {
  const out: Tree = {};
  for (const b of Object.keys(tree)) {
    const shelves: Record<string, Shelf> = {};
    for (const s of Object.keys(tree[b].shelves))
      shelves[s] = { open: open.has(shelfKey(b, s)), books: tree[b].shelves[s].books };
    out[b] = { open: open.has(b), shelves };
  }
  return out;
}

export type FlatRow =
  | { kind: 'branch'; branch: string; open: boolean }
  | { kind: 'shelf'; branch: string; shelf: string; open: boolean; count: number }
  | { kind: 'book'; book: Book };

/** A virtualised list needs one flat array containing only what is expanded. */
export function flatten(tree: Tree, isOpen: (key: string) => boolean): FlatRow[] {
  const rows: FlatRow[] = [];
  for (const branch of Object.keys(tree)) {
    const open = isOpen(branch);
    rows.push({ kind: 'branch', branch, open });
    if (!open) continue;
    for (const shelf of Object.keys(tree[branch].shelves)) {
      const shelfOpen = isOpen(shelfKey(branch, shelf));
      const books = Object.values(tree[branch].shelves[shelf].books);
      rows.push({ kind: 'shelf', branch, shelf, open: shelfOpen, count: books.length });
      if (shelfOpen) for (const book of books) rows.push({ kind: 'book', book });
    }
  }
  return rows;
}

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
