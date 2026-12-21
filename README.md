# Slow vs Fast: a React performance lab

The same nested list, with the same data and design, running slow code or fast code. Every click shows its measured response time.

## Run it

```bash
npm install
npm run dev     # local development
npm test        # unit tests for the data functions
npm run build   # type-checks, then writes one self-contained dist/index.html
```

## The three fixes

| Fix | Slow version | Fast version |
| --- | --- | --- |
| Open state | An `open` flag inside the data. Each click copies every book with `structuredClone`. | A `Set` of open keys, separate from the data. |
| Rendering | Every open shelf renders again. | `React.memo` skips shelves whose props did not change. |
| DOM size | Every open row is in the page. | React Window renders only the rows near the visible area. |

Each fix has its own switch. `memo` does nothing until the open state leaves the data, because the copy gives every book a new reference.

## How timing works

The clock starts in the click handler, before the state update. It stops just after the next frame is painted (`requestAnimationFrame`, then a `MessageChannel` message). Nothing is artificially delayed, so results depend on your device. The race reports the median of six clicks per version.

## Trade-off

Virtualising means the browser's Find (Ctrl/Cmd+F) can only see rows currently in the page. A real app would need its own search box.

## Where things are

- `src/catalogue.ts`: sample data and pure functions (toggle, flatten, median)
- `src/lists.tsx`: the full list and the virtualised list
- `src/App.tsx`: controls, measuring and the race
