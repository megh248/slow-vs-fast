import { memo, useMemo } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { flatten, shelfKey, type Book, type FlatRow, type Tree } from './catalogue';

/** Lab instrument: counts book rows rendered since the last click. Not something to do in a real app. */
export const probe = { rows: 0 };

export type Toggle = (branch: string, shelf?: string) => void;
type ListProps = { tree: Tree; isOpen: (key: string) => boolean; onToggle: Toggle };

function Head({ level, name, note, open, onClick }: { level: 'branch' | 'shelf'; name: string; note: string; open: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`head ${level}`} aria-expanded={open} onClick={onClick}>
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" /></svg>
      <span>{name}</span><small>{note}</small>
    </button>
  );
}

function BookRow({ book }: { book: Book }) {
  probe.rows++;
  return (
    <div className="book" data-book>
      <b>{book.title}</b><span>{book.author}</span><span>{book.year}</span>
      <i className={book.onLoan ? 'loan' : ''}>{book.onLoan ? 'On loan' : 'In'}</i>
    </div>
  );
}

type ShelfProps = { branch: string; name: string; books: Record<string, Book>; open: boolean; onToggle: Toggle };
function ShelfBlock({ branch, name, books, open, onToggle }: ShelfProps) {
  const ids = Object.keys(books);
  return (
    <div>
      <Head level="shelf" name={name} note={`${ids.length} books`} open={open} onClick={() => onToggle(branch, name)} />
      {open && ids.map((id) => <BookRow key={id} book={books[id]} />)}
    </div>
  );
}
/** Skips a shelf when its books, open flag and handler are the same references as last time. */
const MemoShelf = memo(ShelfBlock);

/** Every expanded row becomes a real DOM node. */
export function FullList({ tree, isOpen, onToggle, memoised }: ListProps & { memoised: boolean }) {
  const ShelfComponent = memoised ? MemoShelf : ShelfBlock;
  return (
    <div className="scroller">
      {Object.keys(tree).map((branch) => (
        <div key={branch}>
          <Head level="branch" name={branch} note="10 shelves" open={isOpen(branch)} onClick={() => onToggle(branch)} />
          {isOpen(branch) && Object.keys(tree[branch].shelves).map((s) => (
            <ShelfComponent key={s} branch={branch} name={s} books={tree[branch].shelves[s].books}
              open={isOpen(shelfKey(branch, s))} onToggle={onToggle} />
          ))}
        </div>
      ))}
    </div>
  );
}

type RowProps = { rows: FlatRow[]; onToggle: Toggle };
const HEIGHT = { branch: 48, shelf: 44, book: 40 };
const rowHeight = (index: number, { rows }: RowProps) => HEIGHT[rows[index].kind];

function Row({ index, style, ariaAttributes, rows, onToggle }: RowComponentProps<RowProps>) {
  const row = rows[index];
  return (
    <div style={style} {...ariaAttributes}>
      {row.kind === 'book' ? <BookRow book={row.book} />
        : row.kind === 'shelf' ? <Head level="shelf" name={row.shelf} note={`${row.count} books`} open={row.open} onClick={() => onToggle(row.branch, row.shelf)} />
        : <Head level="branch" name={row.branch} note="10 shelves" open={row.open} onClick={() => onToggle(row.branch)} />}
    </div>
  );
}

/** Only the rows you can see, plus a few either side, become DOM nodes. */
export function WindowedList({ tree, isOpen, onToggle }: ListProps) {
  const rows = useMemo(() => flatten(tree, isOpen), [tree, isOpen]);
  return <List className="scroller" rowComponent={Row} rowCount={rows.length} rowHeight={rowHeight}
    rowProps={{ rows, onToggle }} overscanCount={4} />;
}
