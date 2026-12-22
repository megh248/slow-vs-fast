import { useCallback, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { applyOpen, BRANCHES, buildTree, median, openKeys, shelfKey, SHELVES, toggleInSet, toggleInTree } from './catalogue';
import { FullList, probe, WindowedList, type Toggle } from './lists';

type Config = { set: boolean; memo: boolean; windowed: boolean };
type Result = { ms: number; rendered: number; dom: number };
const SLOW: Config = { set: false, memo: false, windowed: false };
const FAST: Config = { set: true, memo: true, windowed: true };
const same = (a: Config, b: Config) => a.set === b.set && a.memo === b.memo && a.windowed === b.windowed;

const SIZES = [25, 100, 250].map((perShelf) => ({ perShelf, total: perShelf * BRANCHES.length * SHELVES.length }));
const START = new Set(BRANCHES.slice(0, 4).flatMap((b) => [b, ...SHELVES.map((s) => shelfKey(b, s))]));
const EVERYTHING = new Set(BRANCHES.flatMap((b) => [b, ...SHELVES.map((s) => shelfKey(b, s))]));

const FIXES: { key: keyof Config; name: string; off: string; on: string }[] = [
  { key: 'set', name: 'Keep open state in a Set', off: 'Each click copies every book to flip one flag.', on: 'Each click copies a short list of open keys.' },
  { key: 'memo', name: 'Memoise the shelves', off: 'Every open shelf renders again on each click.', on: 'Shelves with unchanged props are skipped.' },
  { key: 'windowed', name: 'Virtualise with React Window', off: 'Every open row is in the page.', on: 'Only the rows near the visible area exist.' },
];

/** Resolves just after the browser has painted the next frame. */
const painted = () => new Promise<number>((resolve) => requestAnimationFrame(() => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => resolve(performance.now());
  channel.port2.postMessage(0);
}));
const ms = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : n < 10 ? `${n.toFixed(1)} ms` : `${Math.round(n)} ms`);

export function App() {
  const [perShelf, setPerShelf] = useState(250);
  const [config, setConfig] = useState<Config>(SLOW);
  const [tree, setTree] = useState(() => buildTree(250, START));
  const [open, setOpen] = useState<ReadonlySet<string>>(START);
  const [last, setLast] = useState<Result | null>(null);
  const [race, setRace] = useState<{ slow: number; fast: number } | null>(null);
  const [racing, setRacing] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  const live = useRef({ tree, config });
  live.current = { tree, config };

  // Both models answer the same question: "is this key open?"
  const keysInTree = useMemo(() => openKeys(tree), [tree]);
  const keys = config.set ? open : keysInTree;
  const isOpen = useCallback((k: string) => keys.has(k), [keys]);

  const measure = useCallback(async (update: () => void): Promise<Result> => {
    probe.rows = 0;
    const start = performance.now();
    flushSync(update);
    const end = await painted();
    return { ms: end - start, rendered: probe.rows, dom: box.current?.querySelectorAll('[data-book]').length ?? 0 };
  }, []);

  const flip = useCallback((branch: string, shelf?: string) => {
    if (live.current.config.set) setOpen((o) => toggleInSet(o, shelf ? shelfKey(branch, shelf) : branch));
    else setTree(toggleInTree(live.current.tree, branch, shelf));
  }, []);

  const onToggle = useCallback<Toggle>((b, s) => { void measure(() => flip(b, s)).then(setLast); }, [measure, flip]);

  /** Puts both models in the same state, so switching versions never changes what you see. */
  const show = (nextOpen: ReadonlySet<string>, nextConfig = config, size = perShelf) => {
    setTree(size === perShelf ? applyOpen(tree, nextOpen) : buildTree(size, nextOpen));
    setOpen(nextOpen);
    setConfig(nextConfig);
    setPerShelf(size);
  };
  const choose = (next: Config) => { show(keys, next); setLast(null); };

  const runRace = async () => {
    setRacing(true); setRace(null); setLast(null);
    const before = { keys, config };
    const time = async (c: Config) => {
      flushSync(() => show(START, c));
      await painted();
      const times: number[] = [];
      for (let i = 0; i < 6; i++) times.push((await measure(() => flip(BRANCHES[0], SHELVES[0]))).ms);
      return median(times);
    };
    const slow = await time(SLOW);
    const fast = await time(FAST);
    show(before.keys, before.config);
    setRace({ slow, fast });
    setRacing(false);
  };

  const total = perShelf * BRANCHES.length * SHELVES.length;
  const tooMany = !config.windowed && total > 20000;
  const listProps = { tree, isOpen, onToggle };
  const verdict = !last ? 'Open or close any shelf to time it.'
    : last.ms < 100 ? 'Feels instant.' : last.ms < 300 ? 'Noticeable delay.' : 'Feels slow.';

  return (
    <>
      <header className="band">
        <h1>One click, two very different waits</h1>
        <p>The same library catalogue, with slow code or fast code. Open a shelf and compare.</p>
      </header>

      <main className="band lab">
        <section className="panel" aria-label="Controls">
          <div className="seg" role="group" aria-label="Version">
            <button type="button" aria-pressed={same(config, SLOW)} disabled={racing} onClick={() => choose(SLOW)}>Slow</button>
            <button type="button" aria-pressed={same(config, FAST)} disabled={racing} onClick={() => choose(FAST)}>Fast</button>
          </div>

          <div className="readout" aria-live="polite">
            <strong>{racing ? 'Racing…' : last ? ms(last.ms) : '– ms'}</strong>
            <p>{racing ? 'Six clicks on each version.' : verdict}</p>
            <dl>
              <div><dt>Books rendered by that click</dt><dd>{last ? last.rendered.toLocaleString() : '–'}</dd></div>
              <div><dt>Books in the page</dt><dd>{last ? last.dom.toLocaleString() : '–'}</dd></div>
            </dl>
          </div>

          <fieldset disabled={racing}>
            <legend>Switch on one fix at a time</legend>
            {FIXES.map((f) => (
              <label key={f.key} className="fix">
                <input type="checkbox" id={`fix-${f.key}`} checked={config[f.key]} onChange={(e) => choose({ ...config, [f.key]: e.target.checked })} />
                <span><b>{f.name}</b><small>{config[f.key] ? f.on : f.off}</small></span>
              </label>
            ))}
          </fieldset>
        </section>

        <section className="catalogue" aria-label="Library catalogue">
          <div className="tools">
            <label htmlFor="size">Catalogue size</label>
            <select id="size" value={perShelf} disabled={racing} onChange={(e) => { show(START, config, Number(e.target.value)); setLast(null); setRace(null); }}>
              {SIZES.map((s) => <option key={s.perShelf} value={s.perShelf}>{s.total.toLocaleString()} books</option>)}
            </select>
            <button type="button" disabled={racing || tooMany} onClick={() => { void measure(() => show(EVERYTHING)).then(setLast); }}>Open all</button>
            <button type="button" disabled={racing} onClick={() => { void measure(() => show(new Set())).then(setLast); }}>Close all</button>
          </div>
          {tooMany && <p className="note">Open all is off: 50,000 rows in one page can crash a phone tab. Virtualise first.</p>}
          <div className="frame" ref={box} inert={racing}>
            {config.windowed ? <WindowedList {...listProps} /> : <FullList {...listProps} memoised={config.memo} />}
          </div>
          <p className="note">Sample data. Every book is made up.</p>
        </section>
      </main>

      <section className="band race" aria-labelledby="race-title">
        <div>
          <h2 id="race-title">Race them on your device</h2>
          <p>Opens and closes the same shelf six times in each version, then takes the middle time. No delays are added.</p>
          <button type="button" className="go" disabled={racing} onClick={() => void runRace()}>{racing ? 'Racing…' : race ? 'Race again' : 'Start the race'}</button>
        </div>
        <div className="bars" aria-live="polite">
          {(['slow', 'fast'] as const).map((k) => (
            <div key={k} className={k}>
              <span>{k === 'slow' ? 'Slow' : 'Fast'}</span>
              <div><i style={{ width: race ? `${Math.max(1, (race[k] / Math.max(race.slow, race.fast)) * 100)}%` : 0 }} /></div>
              <b>{race ? ms(race[k]) : '–'}</b>
            </div>
          ))}
          <p>{race ? (race.slow > race.fast ? `${(race.slow / race.fast).toFixed(1)} times faster with ${total.toLocaleString()} books.` : 'No gain at this size. Try a larger catalogue.') : 'Your result will appear here.'}</p>
        </div>
      </section>

      <section className="band why" aria-labelledby="why-title">
        <h2 id="why-title">Why the slow version is slow</h2>
        <div className="code">
          <figure>
            <figcaption>Slow: the flag lives inside the data</figcaption>
            <pre><code>{`const next = structuredClone(tree);
next[branch].shelves[shelf].open = true;
setTree(next);`}</code></pre>
            <p>One changed flag creates a new copy of every book. React sees new objects everywhere, so memoising alone can’t help.</p>
          </figure>
          <figure>
            <figcaption>Fast: the flag lives beside the data</figcaption>
            <pre><code>{`const next = new Set(open);
next.add(\`\${branch}/\${shelf}\`);
setOpen(next);`}</code></pre>
            <p>The books never change, so React can skip untouched shelves. Virtualising then limits how many rows exist at all.</p>
          </figure>
        </div>
        <p className="try"><b>Try this:</b> start from Slow and switch on only “Memoise the shelves”. The number of books rendered doesn’t drop. Now add the Set.</p>
      </section>

      <footer className="band site-foot">
        <p>
          Built by <a href="https://www.meghbuch.in">Megh Buch</a>, from a real fix that took a section from 3–4&nbsp;s to about 1&nbsp;s.
        </p>
        <nav aria-label="More from this project">
          <a href="https://www.meghbuch.in/blog/accordion-3-4s-to-1s/">Read the write-up</a>
          <a href="https://github.com/megh248/slow-vs-fast">Source on GitHub</a>
          <a href="https://react-compiler-lab.vercel.app/">Next: React Compiler Lab</a>
        </nav>
      </footer>
    </>
  );
}
