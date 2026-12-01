/* Practice. Routes: practice (the list, one subject at a time, folded by
   difficulty, with a search across every subject: js/search.js);
   practice/<subject>/<level> (the same, opened at that difficulty);
   problem/<id> (one question); problem/<id>/review (a Refill of a solved one,
   from its stub); interview (three questions against a 20-minute clock).

   A question has no teaching and no starter. Run tries the example; Submit
   runs the hidden tests (judgeCode in js/practice/problems.js, judged in the
   worker). The questions themselves live in js/practice/. */

import { $, inline, escapeHTML, folio, tally, buzz, countUp, confetti, outputBlocks, daxOutput, anotherWay, showResult, sheetPreview, showTarget, frameGrid, matrixTable, dataRows, briefBlock, daxTables } from '../ui.js';
import { crumbs, stepArrows, pager, jumpMenu, wireGetAbout } from '../nav.js';
import { layoutSwitch, wireLayoutSwitch } from '../display.js';
import { wireEditor } from '../editor.js';
import { attachIntellisense } from '../intellisense.js';
import { attachHighlight } from '../highlight.js';
import { store, INTERVIEW_MS, INTERVIEW_XP, INTERVIEW_BEST_XP } from '../store.js';
import { sessionHere, sessionBar, nextInSession, lastStep } from '../session.js';
import { after as gameAfter, missed as gameMissed, noteLines, achDrops, stampSounds, dueRefills, refillRoute, practiceRankLine } from '../game.js';
import { python } from '../python.js';
import { searches, wordsOf, findProblems, problemHit, hitCount, searchBox, wireSearch } from '../search.js';
import { play as playSound } from '../sound.js';
import { guideIfDue, tipIfDue } from '../guide.js';
import {
  PROBLEMS, DIFFICULTY, XP, LANG_NAMES, problemById, problemTitle, judgeCode, previewCode, preludeFor, needsFor,
} from '../practice/problems.js';
import { twinsOf } from '../practice/families.js';

const LEVELS = ['easy', 'medium', 'hard'];
// Topics that cut across the subjects, each a search for its tag (the tagged
// questions come first, and tests.html checks the search finds only those).
const TOPICS = [{ tag: 'cleaning', name: 'Data cleaning' }];
// Sets inside one subject, shown only on that subject's list. Like a topic,
// each is a search for its tag. Insurance support is interview prep (insurance.js).
const SETS = [{ tag: 'insurance', name: 'Insurance support', subject: 'sql',
  about: 'Interview prep for insurance roles: failed messages, quotes, a rates release, the Motor Insurance Database' }];
const LANGS = { all: 'All', ...LANG_NAMES };
const ARIA = { python: 'Python code', sql: 'SQL query', dax: 'DAX measures', excel: 'Excel formula', r: 'R code' };

/* Generous for anything these problems need, short enough that an endless
   loop gets called out before you wonder whether the app has frozen. */
const TIME_LIMIT_MS = 12000;

const SNIPS = {
  python: [
    { label: 'df', insert: 'df' },
    { label: 'return', insert: 'return ' },
    { label: '["…"]', insert: '[""]', back: 2 },
    { label: 'groupby', insert: '.groupby("")', back: 2 },
    { label: 'reset_index', insert: '.reset_index()' },
    { label: 'sort_values', insert: '.sort_values("")', back: 2 },
    { label: '.copy()', insert: '.copy()' },
    { label: '()', insert: '()', back: 1 },
    { label: ', ', insert: ', ' },
  ],
  dax: [
    { label: '[ ]', insert: '[]', back: 1 },
    { label: 'CALCULATE', insert: 'CALCULATE()', back: 1 },
    { label: 'SUMX', insert: 'SUMX()', back: 1 },
    { label: 'DIVIDE', insert: 'DIVIDE()', back: 1 },
    { label: 'FILTER', insert: 'FILTER()', back: 1 },
    { label: 'ALL', insert: 'ALL()', back: 1 },
    { label: 'RELATED', insert: 'RELATED()', back: 1 },
    { label: '"…"', insert: '""', back: 1 },
    { label: ', ', insert: ', ' },
  ],
  sql: [
    { label: 'SELECT', insert: 'SELECT ' },
    { label: 'FROM', insert: '\nFROM ' },
    { label: 'WHERE', insert: '\nWHERE ' },
    { label: 'GROUP BY', insert: '\nGROUP BY ' },
    { label: 'ORDER BY', insert: '\nORDER BY ' },
    { label: 'COUNT(*)', insert: 'COUNT(*)' },
    { label: 'AS', insert: ' AS ' },
    { label: "'…'", insert: "''", back: 1 },
    { label: '()', insert: '()', back: 1 },
    { label: ', ', insert: ', ' },
  ],
  excel: [
    { label: '=', insert: '=' },
    { label: '( )', insert: '()', back: 1 },
    { label: ', ', insert: ',' },
    { label: ':', insert: ':' },
    { label: '$', insert: '$' },
    { label: '"…"', insert: '""', back: 1 },
    { label: '&', insert: '&' },
    { label: '>', insert: '>' },
    { label: '<>', insert: '<>' },
  ],
  r: [
    { label: 'df', insert: 'df' },
    { label: '|>', insert: ' |> ' },
    { label: '<-', insert: ' <- ' },
    { label: '$', insert: '$' },
    { label: 'filter', insert: 'filter()', back: 1 },
    { label: 'mutate', insert: 'mutate()', back: 1 },
    { label: 'group_by', insert: 'group_by()', back: 1 },
    { label: 'summarise', insert: 'summarise()', back: 1 },
    { label: 'arrange', insert: 'arrange()', back: 1 },
    { label: '()', insert: '()', back: 1 },
    { label: '"…"', insert: '""', back: 1 },
  ],
  // Algorithm problems are plain Python: no df to reach for.
  algo: [
    { label: 'return', insert: 'return ' },
    { label: 'for', insert: 'for ' },
    { label: 'while', insert: 'while ' },
    { label: 'if', insert: 'if ' },
    { label: ':', insert: ':' },
    { label: 'indent', insert: '    ' },
    { label: '[ ]', insert: '[]', back: 1 },
    { label: '{ }', insert: '{}', back: 1 },
    { label: '()', insert: '()', back: 1 },
    { label: '==', insert: ' == ' },
  ],
};

/* The list shows one subject at a time, its problems folded by difficulty,
   so there's never a wall of problems to scroll. Algorithms are their own subject:
   plain Python, but nothing like the DataFrame problems. */
const SUBJECTS = {
  python: { name: 'Python', how: 'Write <code>def solution(...)</code> and return the answer.' },
  sql: { name: 'SQL', how: 'Write one query that returns the answer.' },
  excel: { name: 'Excel', how: 'Write one formula, in the cell the problem names. The hidden tests change the data, so it has to work the answer out.' },
  dax: { name: 'DAX', how: 'Write a measure that returns the answer.' },
  r: { name: 'R', how: 'Write <code>solution &lt;- function(df)</code>: its last line is the answer. dplyr is loaded.' },
  algo: { name: 'Algorithms', how: 'Plain Python with no DataFrames, and it has to run fast enough.' },
};

const langOf = (p) => p.lang || 'python';
const isAlgo = (p) => p.tags.includes('algorithms');
const subjectOf = (p) => (isAlgo(p) ? 'algo' : langOf(p));
const solved = (p) => store.isDone(p.id);

// The subject in view, and the difficulty folds opened in each. Both last
// until the app closes, so coming back from a problem finds the list as it was.
let subject = null;
const opened = new Set();

// Where you left off: the subject of your latest practice finish.
function lastSubject() {
  const { log } = store.state;
  for (let i = log.length - 1; i >= 0; i--) {
    const p = problemById(log[i][1]);
    if (p) return subjectOf(p);
  }
  return 'python';
}

/* The easiest level that still has something open, then random within it —
   a gentle ramp rather than a lottery, and no list to agonise over. */
function pickOne() {
  const pool = PROBLEMS.filter((p) => subjectOf(p) === subject);
  const open = pool.filter((p) => !solved(p));
  const from = open.length ? open : pool;
  const level = LEVELS.find((d) => from.some((p) => p.difficulty === d));
  const candidates = from.filter((p) => p.difficulty === level);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/* The next unsolved problem, preferring the language you're already in,
   and algorithms after algorithms. */
function nextAfter(problem) {
  const start = PROBLEMS.indexOf(problem);
  const around = Array.from({ length: PROBLEMS.length - 1 }, (_, i) => PROBLEMS[(start + i + 1) % PROBLEMS.length]);
  return around.find((p) => !solved(p) && langOf(p) === langOf(problem) && isAlgo(p) === isAlgo(problem))
    || around.find((p) => !solved(p) && langOf(p) === langOf(problem))
    || around.find((p) => !solved(p))
    || around[0];
}

/* ── The list ─────────────────────────────────────────────── */

export function renderPractice(mount, ctx) {
  ctx.setTitle('Practice');
  mount.className = 'screen';

  // Opened from a question's links (practice/excel/medium): that subject,
  // with that difficulty open and in view, and no search left over to
  // stand in front of it (going Back to one of these links lands here too).
  if (SUBJECTS[ctx.params.id]) {
    subject = ctx.params.id;
    searches.practice = '';
  }
  const level = LEVELS.includes(ctx.params.mode) ? ctx.params.mode : null;
  if (level) opened.add(`${subject}:${level}`);
  if (!subject) subject = lastSubject();
  const mine = PROBLEMS.filter((p) => subjectOf(p) === subject);
  const tags = (p) => p.tags.filter((t) => t !== 'algorithms').map(escapeHTML).join(' &middot; ');
  const { rank, html: rankHtml } = practiceRankLine();

  mount.innerHTML = `
    <div class="stack practice-list">
      <div>
        <p class="label">Hidden tests decide</p>
        <h1 class="display-xl">Practice</h1>
        <p class="note" style="margin:12px 0 0">No teaching and no starter code. Your answer runs
        against inputs you haven't seen, edge cases included.
        ${PROBLEMS.filter(solved).length} of ${PROBLEMS.length} solved.</p>
      </div>

      <div class="p-rank">
        <p class="label" style="margin:0 0 8px">Practice rank</p>
        ${tally(rank.next ? Math.floor(((rank.points - rank.from) / (rank.next.at - rank.from)) * 10) : 10, 10)}
        <p class="note" style="margin:8px 0 0">${rankHtml}</p>
      </div>

      ${searchBox('Find a question: COUNTIF, join, window', 'Find a practice question', searches.practice)}

      <div class="stack" id="practice-browse">
      <div>
        <div class="filters seg seg-wrap" role="group" aria-label="Subject">
          ${Object.entries(SUBJECTS).map(([k, s]) => `
            <button class="filter ${subject === k ? 'is-on' : ''}" data-subject="${k}"
                    aria-pressed="${subject === k}">${s.name}</button>`).join('')}
        </div>
        <p class="note" style="margin:12px 0 0">${SUBJECTS[subject].how}
        ${mine.filter(solved).length} of ${mine.length} solved.</p>
      </div>

      <div class="p-topics">
        <span class="label">In every language</span>
        ${TOPICS.map((t) => {
          const list = findProblems(t.tag).map((hit) => hit.p);      // what the button's search will show
          return `<button class="topic-link" data-topic="${t.tag}">
            <span class="topic-name">${t.name}</span>
            <span class="topic-count">${list.filter(solved).length} of ${list.length}</span>
          </button>`;
        }).join('')}
      </div>

      ${SETS.filter((s) => s.subject === subject).map((s) => {
        const list = findProblems(s.tag).map((hit) => hit.p);
        return `<div class="p-topics p-sets">
          <span class="label">In ${SUBJECTS[subject].name} only</span>
          <button class="topic-link" data-topic="${s.tag}">
            <span><span class="topic-name">${s.name}</span><span class="set-about">${s.about}</span></span>
            <span class="topic-count">${list.filter(solved).length} of ${list.length}</span>
          </button>
        </div>`;
      }).join('')}

      <button class="btn btn-accent btn-block" id="pick">Pick one for me</button>

      <div class="levels">
        ${LEVELS.map((d) => {
          const list = mine.filter((p) => p.difficulty === d);
          if (!list.length) return '';
          return `
            <details class="reveal diff-fold d-${d}" data-level="${d}"${opened.has(`${subject}:${d}`) ? ' open' : ''}>
              <summary>
                <span class="level-name">${DIFFICULTY[d].label}</span>
                <span class="level-dots" aria-hidden="true"></span>
                <span class="level-count">${list.filter(solved).length} of ${list.length}</span>
              </summary>
              <div class="problems">
                ${list.map((p) => {
                  const done = solved(p);
                  return `
                    <button class="lesson-row problem-row d-${p.difficulty} ${done ? 'is-done' : ''}"
                            data-go="problem/${p.id}">
                      <span class="lesson-n">${done ? '&check;' : folio(PROBLEMS.indexOf(p) + 1)}</span>
                      <span class="problem-main">
                        <span class="lesson-name">${escapeHTML(problemTitle(p))}</span>
                        <span class="problem-tags">${tags(p)}</span>
                      </span>
                    </button>`;
                }).join('')}
              </div>
            </details>`;
        }).join('')}
      </div>
      </div>

      <div class="quick-row">
        <button class="btn btn-quiet" data-go="interview">${interviewRunning() ? 'Back to interview' : 'Interview set'}</button>
        <button class="btn btn-quiet t-pbi" data-go="exam">PL-300 prep</button>
      </div>
    </div>
  `;
  guideIfDue('practice');

  mount.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-subject]');
    if (chip) {
      subject = chip.dataset.subject;
      ctx.go('practice');          // re-render through the router, on a fresh node
      return;
    }
    const topic = event.target.closest('[data-topic]');
    if (topic) {
      searches.practice = topic.dataset.topic;   // found like a tapped tag, in every subject
      ctx.go('practice');
      return;
    }
    const target = event.target.closest('[data-go]');
    if (target) ctx.go(target.dataset.go);
  });

  // Remember which difficulties are open, per subject.
  mount.querySelectorAll('details.diff-fold').forEach((fold) => {
    fold.addEventListener('toggle', () => {
      const key = `${subject}:${fold.dataset.level}`;
      if (fold.open) opened.add(key);
      else opened.delete(key);
    });
  });

  $('#pick', mount).addEventListener('click', () => {
    const p = pickOne();
    if (p) ctx.go(`problem/${p.id}`);
  });

  // Find a question, in every subject (js/search.js): the results stand in
  // for the subject's list while there's a search. A tag tapped on a
  // question lands here with that tag typed in.
  wireSearch(mount, ctx, {
    list: $('#practice-browse', mount),
    keep: (text) => { searches.practice = text; },
    results: (text) => {
      const hits = findProblems(text);
      const shown = hits.slice(0, 40);
      return hits.length
        ? `<p class="search-count">${hitCount(hits.length, shown.length, 'question')}</p>
          <div class="search-hits">${shown.map((hit) => problemHit(hit, wordsOf(text))).join('')}</div>`
        : `<p class="search-count">No question mentions &ldquo;${escapeHTML(text)}&rdquo;. Try one word, like
          <b>join</b>, <b>COUNTIF</b> or <b>average</b>.</p>`;
    },
  });

  const here = level && mount.querySelector(`details.diff-fold[data-level="${level}"]`);
  if (here) {
    here.classList.add('is-here');
    requestAnimationFrame(() => here.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }
}

/* ── Interview set ────────────────────────────────────────── */
/* One SQL, one Python and one DAX problem, medium or harder, against a
   20-minute clock, the shape of a real technical screen. The clock is a
   start time in the store, so it keeps running if you leave the screen. */

const clockText = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function interviewRunning() {
  const iv = store.currentInterview();
  if (!iv || iv.ended || Date.now() - iv.started >= INTERVIEW_MS) return false;
  return !iv.ids.every((id) => iv.solved[id] !== undefined);
}

/* Which three, shaped like the screens real jobs give: an analyst's SQL,
   Excel and Python, a BI analyst's SQL, DAX and Excel, a data scientist's
   SQL, Python and R, or the original mix. The choice is kept per device. */
const INTERVIEW_SETS = [
  { id: 'analyst', name: 'Data analyst', langs: ['sql', 'excel', 'python'] },
  { id: 'bi', name: 'BI analyst', langs: ['sql', 'dax', 'excel'] },
  { id: 'scientist', name: 'Data scientist', langs: ['sql', 'python', 'r'] },
  { id: 'mixed', name: 'Mixed', langs: ['sql', 'python', 'dax'] },
];
const SET_KEY = 'databites.interview.set';
function interviewSet() {
  let id = null;
  try { id = localStorage.getItem(SET_KEY); } catch { /* storage blocked: the first set */ }
  return INTERVIEW_SETS.find((s) => s.id === id) || INTERVIEW_SETS[0];
}
const langList = (langs) => {
  const names = langs.map((l) => LANGS[l]);
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
};

function interviewPicks(langs) {
  return langs.map((lang) => {
    const pool = PROBLEMS.filter((p) => langOf(p) === lang && p.difficulty !== 'easy');
    const open = pool.filter((p) => !solved(p));
    const from = open.length ? open : pool;
    return from[Math.floor(Math.random() * from.length)];
  }).filter(Boolean).map((p) => p.id);
}

export function renderInterview(mount, ctx) {
  ctx.setTitle('Interview set');
  ctx.showBack(true);
  mount.className = 'screen';
  // A finished set from hours ago is history: offer a fresh one instead.
  const stale = store.currentInterview();
  if (stale && !interviewRunning() && Date.now() - stale.started > 6 * 60 * 60 * 1000) store.endInterview();
  const iv = store.currentInterview();

  if (!iv) {
    let set = interviewSet();
    const about = () => `Three problems, one each in ${langList(set.langs)}, medium or harder, and
          twenty minutes: the shape of a real technical screen. Hidden tests decide, as usual. The clock
          keeps running if you leave, so come back here to check it. All three in time earns
          ${INTERVIEW_XP} bonus points, and ${INTERVIEW_BEST_XP} more for beating your best time${
          store.state.interviewBest ? ` (${clockText(store.state.interviewBest)})` : ''}.`;
    mount.innerHTML = `
      <div class="stack">
        <div>
          <p class="label">Practice against a clock</p>
          <h1 class="display-xl">Interview set</h1>
          <p class="note" id="iv-about" style="margin:12px 0 0">${about()}</p>
        </div>
        <div>
          <p class="label" style="margin:0 0 10px">For which job?</p>
          <div class="iv-sets" role="radiogroup" aria-label="Which interview">
            ${INTERVIEW_SETS.map((s) => `
              <button class="iv-set${s === set ? ' is-on' : ''}" role="radio" aria-checked="${s === set}" data-set="${s.id}">
                <span class="iv-set-name">${escapeHTML(s.name)}</span>
                <span class="iv-set-langs">${s.langs.map((l) => LANGS[l]).join(' &middot; ')}</span>
              </button>`).join('')}
          </div>
        </div>
        <button class="btn btn-accent btn-block" id="iv-start">Start the clock</button>
      </div>`;
    mount.querySelector('.iv-sets').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-set]');
      if (!chip) return;
      set = INTERVIEW_SETS.find((s) => s.id === chip.dataset.set);
      try { localStorage.setItem(SET_KEY, set.id); } catch { /* kept for this visit only */ }
      mount.querySelectorAll('.iv-set').forEach((b) => {
        const on = b === chip;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(on));
      });
      $('#iv-about', mount).textContent = about().replace(/\s+/g, ' ');
      buzz(8);
    });
    $('#iv-start', mount).addEventListener('click', () => {
      store.startInterview(interviewPicks(set.langs));
      ctx.go('interview');
    });
    return;
  }

  const problems = iv.ids.map(problemById).filter(Boolean);
  const took = (p) => iv.solved[p.id];
  const count = problems.filter((p) => took(p) !== undefined).length;
  const running = interviewRunning();
  const left = INTERVIEW_MS - (Date.now() - iv.started);
  const best = store.state.interviewBest;
  const summary = count === problems.length
    ? `All ${problems.length}, the last one at ${clockText(Math.max(...problems.map(took)))}.${best ? ` Your best: ${clockText(best)}.` : ''}`
    : `${count} of ${problems.length} in time. The open ones still count if you finish them now, just not on the clock.`;

  mount.innerHTML = `
    <div class="stack">
      <div>
        <p class="label">${running ? 'Interview set · the clock is running' : 'Interview set · finished'}</p>
        <p class="clock" id="iv-clock">${running ? clockText(left) : `${count}/${problems.length}`}</p>
        <p class="note" style="margin:6px 0 0">${running ? 'left of twenty minutes' : escapeHTML(summary)}</p>
      </div>
      <div class="problems">
        ${problems.map((p, i) => {
          const t = took(p);
          return `
            <button class="lesson-row problem-row d-${p.difficulty} ${t !== undefined ? 'is-done' : ''}" data-go="problem/${p.id}">
              <span class="lesson-n">${t !== undefined ? '&check;' : folio(i + 1)}</span>
              <span class="problem-main">
                <span class="lesson-name">${escapeHTML(problemTitle(p))}</span>
                <span class="problem-tags">${LANGS[langOf(p)]} &middot; ${DIFFICULTY[p.difficulty].label}</span>
              </span>
              <span class="diff-tag">${t !== undefined ? clockText(t) : running ? 'open' : 'missed'}</span>
            </button>`;
        }).join('')}
      </div>
      ${running
        ? '<button class="btn btn-quiet btn-block" id="iv-stop">Stop the clock</button>'
        : '<button class="btn btn-accent btn-block" id="iv-again">Another set</button>'}
    </div>`;

  if (running) guideIfDue('interview');

  mount.addEventListener('click', (event) => {
    const target = event.target.closest('[data-go]');
    if (target) ctx.go(target.dataset.go);
  });
  const stop = $('#iv-stop', mount);
  if (stop) {
    stop.addEventListener('click', () => {
      store.stopInterview();
      ctx.go('interview');
    });
  }
  const again = $('#iv-again', mount);
  if (again) {
    again.addEventListener('click', () => {
      store.endInterview();
      ctx.go('interview');
    });
  }

  if (running) {
    const clock = $('#iv-clock', mount);
    const tick = setInterval(() => {
      if (!clock.isConnected) return clearInterval(tick);
      const now = INTERVIEW_MS - (Date.now() - iv.started);
      if (now <= 0) {
        clearInterval(tick);
        ctx.go('interview');
      } else {
        clock.textContent = clockText(now);
      }
    }, 1000);
  }
}

/* ── One problem ──────────────────────────────────────────── */

/* Values come from the worker as views: a grid (a DataFrame or an SQL
   table), a DAX matrix, or text for anything else. */
const viewHTML = (v) => (v.grid ? frameGrid(v.grid) : v.dax ? matrixTable(v.dax) : `<pre>${escapeHTML(v.text)}</pre>`);
const viewBox = (v) => (v.grid || v.dax ? `<div class="out">${viewHTML(v)}</div>` : viewHTML(v));
const foldName = (name, mono) => (mono ? `<span class="io-fold-name">${escapeHTML(name)}</span>` : escapeHTML(name));
const fold = (name, body, mono = false, open = false) => `<details class="reveal io-fold"${open ? ' open' : ''}>
    <summary>${foldName(name, mono)}</summary>
    <div class="reveal-body">${body}</div>
  </details>`;
// A number or a word needs no fold: it sits on its row.
const isShort = (v) => !v.grid && !v.dax && typeof v.text === 'string' && !v.text.includes('\n') && v.text.length <= 40;
const entry = (name, v, mono = false) => (isShort(v)
  ? `<div class="io-row">${foldName(name, mono)}<code class="io-val">${escapeHTML(v.text)}</code></div>`
  : fold(name, viewBox(v), mono));

/* The example, folded like Nudge me: each table under its own name, and
   what the answer gives under Expected output. An Excel sheet starts open:
   the formula is written against it, rows and all. */
function exampleFolds(j) {
  const rows = [];
  let note = '';
  if (j.grids) {                         // Excel: each sheet, and the cells the answer fills
    j.grids.forEach((b) => rows.push(fold(b.tab || 'The sheet',
      `<div class="out">${sheetPreview([{ ...b, tab: null }], { framed: false })}</div>`, true, true)));
    rows.push(fold('Expected output', `<div class="out">${sheetPreview([j.expected_grid], { framed: false })}</div>`));
  } else {
    if (j.inputView) j.inputView.forEach((v) => rows.push(entry(v.label || 'Input', v, true)));
    else if (j.input) {                  // DAX: the model it runs on, as a sentence
      const said = j.input.replace(/\n/g, ', ');
      note = `<p class="io-note">${escapeHTML(said[0].toUpperCase() + said.slice(1))}.</p>`;
    }
    if (j.tables) rows.push(daxTables(j.tables));   // DAX: the tables it works on, like a sheet
    rows.push(entry('Expected output', (j.expectedView || [])[0] || { text: j.expected }));
  }
  return `${note}<div class="io-folds">${rows.join('')}</div>`;
}

/* After a run: only what your code gave back. */
function yourOutput(c, bad) {
  const views = c.gotView && c.gotView.length ? c.gotView : [{ text: c.got }];
  return `<div class="io"><div class="io-block${bad ? ' is-bad' : ''}">
    <span class="io-l">Your output</span>
    ${views.map((v) => `${v.label ? `<span class="io-name">${escapeHTML(v.label)}</span>` : ''}${viewHTML(v)}`).join('')}
  </div></div>`;
}

/* A hidden test that failed isn't the example, so its data and what it
   expected come folded under your output. */
function testFolds(c) {
  const data = c.inputView && c.inputView.length
    ? c.inputView.map((v) => `${v.label ? `<p class="io-fold-label">${escapeHTML(v.label)}</p>` : ''}${viewBox(v)}`).join('')
    : viewBox({ text: c.input });
  const want = viewBox((c.expectedView || [])[0] || { text: c.expected });
  return `<div class="io-folds">${fold('The data in this test', data)}${fold('What this test expected', want)}</div>`;
}

function verdict(heading, body) {
  return `<div class="verdict verdict-no">
    <span class="label">${escapeHTML(heading)}</span>
    <p>${inline(body)}</p>
  </div>`;
}

/* A question as a brief (practice/briefs.js, drawn by ui.js briefBlock). */
const briefHTML = (problem) => briefBlock(problem.brief, problem.story);

export function renderProblem(mount, ctx) {
  const problem = problemById(ctx.params.id);
  if (!problem) return ctx.go('practice');

  const level = DIFFICULTY[problem.difficulty].label;
  const number = PROBLEMS.indexOf(problem) + 1;
  const isSql = langOf(problem) === 'sql';
  const isDax = langOf(problem) === 'dax';
  const isXl = langOf(problem) === 'excel';
  const isR = langOf(problem) === 'r';
  let rReady = !isR;          // R comes in on demand (js/r.js): Run and Submit wait for it
  const snips = isAlgo(problem) ? SNIPS.algo : SNIPS[langOf(problem)];
  const prelude = preludeFor(problem);
  const needs = needsFor(problem);
  // A Refill (problem/x09/review): a solved question back to solve cold, from
  // its stub, in a draft of its own so the solved code doesn't give it away.
  const review = ctx.params.mode === 'review' && solved(problem);
  const draftId = review ? `${problem.id}~review` : problem.id;
  let peeked = false;          // a Refill's solution opened: it comes back tomorrow
  const route = review ? `problem/${problem.id}/review` : `problem/${problem.id}`;
  const inSession = sessionHere(route);
  const inInterview = interviewRunning() && store.currentInterview().ids.includes(problem.id);

  // Browsing: links back up to Practice, this subject and this difficulty,
  // and the questions either side in the list's order (easy to hard). Not
  // during an interview set, which keeps you on its clock, or a Refill.
  const browse = !inInterview && !review;
  const subj = subjectOf(problem);
  const mine = LEVELS.flatMap((d) => PROBLEMS.filter((p) => subjectOf(p) === subj && p.difficulty === d));
  const at = mine.indexOf(problem);
  const near = (i) => (browse && mine[i]
    ? { go: `problem/${mine[i].id}`, title: mine[i].title, n: PROBLEMS.indexOf(mine[i]) + 1 } : null);
  const prev = near(at - 1);
  const next = near(at + 1);
  const whereFrom = browse ? crumbs([['practice', 'Practice'], [`practice/${subj}`, SUBJECTS[subj].name],
    [`practice/${subj}/${problem.difficulty}`, level]]) : '';
  // The same question in other languages (js/practice/families.js), each
  // with its own progress. Browsing only, like the links above.
  const twins = browse ? twinsOf(problem.id).map(problemById).filter(Boolean) : [];
  // "9 of 16" opens every question in the subject, by difficulty.
  const everyQuestion = LEVELS.map((d) => ({
    name: DIFFICULTY[d].label,
    items: mine.filter((p) => p.difficulty === d)
      .map((p) => ({ go: `problem/${p.id}`, title: problemTitle(p), n: PROBLEMS.indexOf(p) + 1, done: solved(p) })),
  })).filter((g) => g.items.length);

  ctx.setTitle(review ? `Refill · Practice` : `Practice · ${level}`);
  ctx.showBack(true);
  mount.className = `screen lesson-screen d-${problem.difficulty}`;

  mount.innerHTML = `
    <div class="stack">
      ${inSession ? sessionBar(inSession) : ''}
      ${inInterview ? `<div class="session-bar">
        <span class="label">Interview set &middot; <span id="iv-left">${clockText(INTERVIEW_MS - (Date.now() - store.currentInterview().started))}</span> left</span>
        <button class="btn-text" data-go-set>Back to the set</button>
      </div>` : ''}
      <div class="l-intro">
        ${whereFrom}
        <div class="lesson-head">
          <div class="lesson-kick">
            ${browse ? jumpMenu(`${at + 1} of ${mine.length}`, everyQuestion, route, `every ${SUBJECTS[subj].name} question`) : ''}
            ${browse ? stepArrows(prev, next, 'question') : ''}
            <p class="label lesson-kicker" style="margin:0">
              ${browse ? '' : `${review ? 'Refill &middot; ' : ''}${level}${langOf(problem) !== 'python' ? ' &middot; ' + LANGS[langOf(problem)] : ''} &middot; `}${problem.tags.map((t) => (browse
                ? `<button class="tag-link" data-tag="${escapeHTML(t)}" aria-label="Every question tagged ${escapeHTML(t)}">${escapeHTML(t)}</button>`
                : escapeHTML(t))).join(' &middot; ')}
            </p>
          </div>
          <span class="folio" aria-hidden="true">${folio(number)}</span>
        </div>
        <h1 class="display lesson-title">${escapeHTML(problemTitle(problem))}</h1>
        ${twins.length ? `<p class="also-in"><span class="label">Also in</span>
          ${twins.map((t) => `<button class="also-link${solved(t) ? ' is-done' : ''}" data-step="problem/${t.id}"
            aria-label="The same question in ${LANGS[langOf(t)]}${solved(t) ? ', solved' : ''}">${solved(t) ? '&check; ' : ''}${LANGS[langOf(t)]}</button>`).join('')}
        </p>` : ''}
        ${problem.brief ? briefHTML(problem) : `
        ${problem.story ? `<div class="story"><span class="label">The situation</span><p>${inline(problem.story)}</p></div>` : ''}
        <div class="prompt">${problem.prompt.map((para) => `<p>${inline(para)}</p>`).join('')}</div>
        ${problem.notes && problem.notes.length
          ? `<ul class="concept">${problem.notes.map((n) => `<li>${inline(n)}</li>`).join('')}</ul>`
          : ''}`}
      </div>

      <div class="p-example">
        <span class="label">Example</span>
        <div id="example"><p class="needs-note">Working out the example&hellip;</p></div>
      </div>

      <div class="l-work stack">
        <div class="l-code stack">
        <div class="editor-wrap">
          <div class="editor-bar">
            <span class="label">${LANGS[langOf(problem)]}${isXl ? ` &middot; cell ${escapeHTML(problem.xl.cell)}${problem.xl.fill ? ', filled down' : ''}<span id="xl-rows"></span>` : ''}</span>
            <span class="editor-actions">${layoutSwitch()}<button class="btn-text" id="reset-code" style="font-size:12px">Reset</button></span>
          </div>
          <textarea class="editor" id="code" spellcheck="false" autocapitalize="off"
            autocorrect="off" autocomplete="off" aria-label="${ARIA[langOf(problem)]}"></textarea>
          <div class="snips" id="snips">
            ${snips.map((s, i) => `<button class="snip" data-snip="${i}">${escapeHTML(s.label)}</button>`).join('')}
          </div>
        </div>

        <div class="run-row">
          <button class="btn btn-quiet" id="run">Run</button>
          <button class="btn btn-accent" id="submit">Submit</button>
        </div>
        </div>

        <div id="result" aria-live="polite"></div>
      </div>

      <div class="l-help">
        <details class="reveal">
          <summary>Nudge me</summary>
          <div class="reveal-body">${inline(problem.hint)}</div>
        </details>
        ${inInterview ? '' : `<details class="reveal" id="sol-box">
          <summary>Show a solution</summary>
          <div class="reveal-body">
            <pre>${escapeHTML(problem.solution)}</pre>
            <p style="margin:12px 0 0">Solving it after looking still counts. It just won't be
            marked as a clean solve.</p>
          </div>
        </details>`}

        ${pager(prev, next, `Other ${SUBJECTS[subj].name} questions`)}
      </div>
    </div>
  `;

  const editor = $('#code', mount);
  wireLayoutSwitch(mount);
  if (!inInterview) guideIfDue('problem');
  const result = $('#result', mount);
  const example = $('#example', mount);
  const runBtn = $('#run', mount);
  const submitBtn = $('#submit', mount);

  const sessionSkip = $('#session-skip', mount);
  if (sessionSkip) sessionSkip.addEventListener('click', () => nextInSession(ctx, route));
  const backToSet = $('[data-go-set]', mount);
  if (backToSet) backToSet.addEventListener('click', () => ctx.go('interview'));
  const ivLeft = $('#iv-left', mount);
  if (ivLeft) {
    const tick = setInterval(() => {
      if (!ivLeft.isConnected) return clearInterval(tick);
      const iv = store.currentInterview();
      const left = iv ? INTERVIEW_MS - (Date.now() - iv.started) : 0;
      ivLeft.textContent = clockText(left);
      if (left <= 0 || !iv || iv.ended) clearInterval(tick);
    }, 1000);
  }

  editor.value = store.draft(draftId) ?? problem.stub;

  let saveTimer = 0;
  const flush = () => {
    saveTimer = 0;
    store.saveDraft(draftId, editor.value);
  };
  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 400);
  };

  // Leaving by the arrows, the list, the pager, a link up or a tag (js/nav.js):
  // anything typed in the last moment is saved first.
  wireGetAbout(mount, ctx, () => {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    flush();
  });

  wireEditor(editor, { onChange: save, onRun: () => go(false), snipBar: $('#snips', mount), snippets: snips });
  // bind: the example's arguments (or, for SQL, its tables), so df. completes inside
  // solution(df) and FROM offers the problem's real tables.
  attachIntellisense(editor, {
    key: `p-${problem.id}`, prelude, bind: problem.setup ? prelude + '\n' + problem.setup : '', lang: langOf(problem),
  });
  attachHighlight(editor, langOf(problem));

  $('#reset-code', mount).addEventListener('click', () => {
    editor.value = problem.stub;
    store.clearDraft(draftId);
    result.innerHTML = '';
  });

  // Not there during an interview set: the clock is for solving, not reading answers.
  const solBox = $('#sol-box', mount);
  if (solBox) {
    solBox.addEventListener('toggle', (event) => {
      if (!event.target.open) return;
      if (review) peeked = true;           // a Refill's look brings it back tomorrow, and leaves the clean solve alone
      else store.markRevealed(problem.id);
    });
  }

  /* The example is computed from the reference answer, never hand-typed. */
  python.whenReady(async () => {
    const out = await python.run({
      // DAX previews need the shop tables and the engine; the others build their own inputs
      code: '', key: `px-${problem.id}`, prelude: isDax || isXl ? prelude : '', lang: isDax ? 'dax' : isXl ? 'excel' : isR ? 'r' : 'python',
      check: previewCode(problem), needs, timeoutMs: TIME_LIMIT_MS,
    });
    if (!example.isConnected) return;
    const j = out.judge;
    example.innerHTML = j && j.mode === 'preview'
      ? exampleFolds(j)
      : `<pre class="out-body is-err">${escapeHTML(out.error || (out.check && out.check.msg) || 'Could not build the example.')}</pre>`;
    // Excel: where the sheet's data runs, by the editor too, so no row needs counting.
    const span = j && j.grids && j.grids[0] && j.grids[0].span;
    if (span && span.rows) $('#xl-rows', mount).textContent = ` · data in ${dataRows(span)}`;
    showTarget(example);
  });
  // A sheet scrolls to the cell the formula goes in once its fold opens (toggle doesn't bubble).
  example.addEventListener('toggle', (event) => { if (event.target.open) showTarget(event.target); }, true);

  let busy = false;

  async function go(submit) {
    if (busy || !python.isReady || !rReady) return;
    busy = true;
    const button = submit ? submitBtn : runBtn;
    const label = button.textContent;
    runBtn.disabled = submitBtn.disabled = true;
    button.textContent = submit ? 'Judging…' : 'Running…';
    store.saveDraft(draftId, editor.value);

    const out = await python.run({
      code: editor.value,
      key: `p-${problem.id}`,
      prelude,
      lang: langOf(problem),
      needs,
      check: judgeCode(problem, submit),
      timeoutMs: TIME_LIMIT_MS,
    });

    busy = false;
    runBtn.disabled = submitBtn.disabled = false;
    button.textContent = label;
    paint(out);
  }

  runBtn.addEventListener('click', () => go(false));
  submitBtn.addEventListener('click', () => go(true));

  if (needs.length) python.whenReady(() => python.ensure(needs));   // SQLite before the first Run

  if (!python.isReady) {
    runBtn.disabled = submitBtn.disabled = true;
    submitBtn.textContent = isSql ? 'Getting the database ready…' : isDax ? 'Getting DAX ready…' : isXl ? 'Getting Excel ready…' : isR ? 'Getting R ready…' : 'Warming up Python…';
    python.whenReady(() => {
      if (!submitBtn.isConnected || !rReady) return;
      runBtn.disabled = submitBtn.disabled = false;
      submitBtn.textContent = 'Submit';
    });
  }

  // An R problem starts R loading as it opens, and Submit says how far it's got.
  if (isR) {
    import('../r.js').then(({ rEngine }) => {
      if (rEngine.isReady) { rReady = true; return; }
      runBtn.disabled = submitBtn.disabled = true;
      submitBtn.textContent = 'Getting R ready…';
      const off = rEngine.onStatus((text) => {
        if (submitBtn.isConnected && text && !busy) submitBtn.textContent = text;
      });
      rEngine.warm().then(() => {
        off();
        rReady = true;
        if (!submitBtn.isConnected || !python.isReady) return;
        runBtn.disabled = submitBtn.disabled = false;
        submitBtn.textContent = 'Submit';
      });
    });
  }

  function paint(out) {
    // Anything they printed, charts, errors. An Excel formula shows as the sheet, with the cells it filled.
    const parts = isXl && out.ok && out.blocks && out.blocks.length ? [daxOutput(out.blocks)]
      : outputBlocks(out, { sql: isSql, fail: isXl ? "Excel won't take that formula" : isR ? 'R stopped here' : '' });
    const j = out.judge;

    if (out.downloadFailed) {
      parts.push(verdict('Nothing wrong with your code',
        'Something this problem needs didn\'t download. Run it again once you\'re online; after that it\'s kept.'));
    } else if (!out.ok) {
      parts.push(out.timedOut
        ? verdict('Time limit exceeded', isSql
          ? 'Usually a recursive query with nothing to stop it. Check the WHERE inside your WITH RECURSIVE.'
          : isDax
            ? 'Usually an iterator inside an iterator over a big table. Iterate over fewer rows, like VALUES of one column.'
            : isAlgo(problem)
              ? 'Usually a loop that never ends, or work that grows too fast: a loop inside a loop over big inputs. A set or a dict often turns that inner loop into one lookup.'
              : isR
                ? 'Usually a loop that never ends. dplyr can almost always work on the whole column at once instead of row by row.'
                : 'Usually a loop that never ends. Pandas can almost always do the whole column at once instead of row by row.')
        : isXl
          ? verdict("Excel won't take that formula", "Check the brackets, commas and quotation marks. The message above says what it couldn't read.")
          : verdict("Your code didn't run", isR ? 'Read the first line of the error. The Tip, when there is one, says what to try.'
            : 'Read the last line of the error first. It usually names the problem.'));
    } else if (j && j.mode === 'run') {
      parts.push(`<div class="judge ${j.ok ? 'is-ok' : ''}">
        <span class="label">${j.ok ? 'Example passes' : 'Example fails'}</span>
        <p>${escapeHTML(j.summary)}</p>
        ${j.case ? yourOutput(j.case, !j.ok) : ''}
        <p class="judge-note">Run only tries the example. Submit runs the hidden tests.</p>
      </div>`);
    } else if (j && j.ok) {
      const clean = review ? !peeked : !store.wasRevealed(problem.id);
      // First try: no wrong submit of this problem before, and no look at the solution.
      const firstTry = !review && clean && !(store.state.misses[problem.id] > 0);
      const xpBefore = store.state.xp;
      // A clean first solve (no wrong submit, no hint, no peek) earns half again.
      const cleanBonus = firstTry && !store.isDone(problem.id) ? Math.round(XP[problem.difficulty] / 2) : 0;
      const reward = store.complete(problem.id, XP[problem.difficulty] + cleanBonus);
      if (clean && !review) store.clearMisses(problem.id);
      // A Refill counts once, while it's due (store.isDue): submitting it
      // again after it passed is a replay, and moves nothing on. Any pass of
      // it clears its draft (each Submit saves it first), so next time it
      // starts from the stub again.
      const recalled = review && (peeked
        ? store.retryReview(problem.id, { problem: true })
        : store.reviewed(problem.id, { problem: true }));
      if (review) {
        clearTimeout(saveTimer);
        saveTimer = 0;
        store.clearDraft(draftId);
      } else if (!review && reward.isFirst) store.scheduleReview(problem.id, { problem: true });
      const ivBonus = store.interviewSolved(problem.id);
      const notes = gameAfter({
        kind: recalled ? 'recall' : 'problem', isFirst: reward.isFirst, clean: firstTry, difficulty: problem.difficulty,
        usedSpares: reward.usedSpares, xpBefore,
      });
      if (cleanBonus) notes.unshift({ text: `Clean solve, first try: +${cleanBonus} bonus points` });
      if (ivBonus) {
        notes.unshift({ big: true, text: ivBonus.beat
          ? `Interview set done in ${clockText(ivBonus.time)}, your best yet: +${ivBonus.points} points`
          : `Interview set done in time, in ${clockText(ivBonus.time)}: +${ivBonus.points} points` });
      }
      const more = review && dueRefills().length > 0;
      buzz(30);
      parts.push(`
        <div class="won" data-level="${problem.difficulty}"${notes.some((n) => n.big) ? ' data-big' : ''}>
          <div class="won-text">
            <div class="won-label">${review ? (peeked ? 'Done, with a look' : 'Remembered') : 'Accepted'}</div>
            <p class="won-note">${review
              ? (peeked ? 'You looked this time, so it comes back tomorrow.' : 'Still in there. It comes back later, further apart.')
              : `${escapeHTML(j.summary)}${clean ? ' And you did it without peeking.' : ''}`}</p>
            ${noteLines(notes)}
          </div>
          ${reward.xp ? `<p class="won-xp">+<span id="xp-count" data-to="${reward.xp}">0</span><small> point${reward.xp === 1 ? '' : 's'}</small></p>` : ''}
        </div>
        ${achDrops(notes)}
        <button class="btn btn-primary btn-block" id="next-problem" style="margin-top:14px">${inSession
          ? (lastStep(inSession) ? 'Done for today' : 'Next step')
          : inInterview ? 'Back to the set' : review ? (more ? 'Next refill' : 'Back to the café') : 'Next problem'}</button>
        ${anotherWay(editor.value, problem.solution)}`);
    } else if (j) {
      if (!solved(problem)) gameMissed();      // a wrong submit on something new ends the first-try run
      store.miss(problem.id);
      // A DAX script that doesn't parse has no case to show, only the message.
      const heading = / raised a DAX error/.test(j.summary) ? 'DAX error'
        : /Excel won't take/.test(j.summary) ? 'Formula error'
        : !j.case ? 'Nothing to test'
        : / raised an SQL error/.test(j.summary) ? 'SQL error'
        : / raised /.test(j.summary) ? 'Runtime error' : 'Wrong answer';
      parts.push(`<div class="judge">
        <span class="label">${heading}</span>
        ${j.total ? tally(j.passed, j.total, '', 12) : ''}
        <p>${escapeHTML(j.summary)}${j.passed ? ` Passed ${j.passed} of ${j.total} before that.` : ''}</p>
        ${j.case ? yourOutput(j.case, true) + testFolds(j.case) : ''}
      </div>`);
    } else if (out.check && !out.check.passed) {
      parts.push(verdict('Could not judge that', out.check.msg));
    }

    result.innerHTML = parts.join('');
    ctx.refreshChrome();
    if (!inInterview) tipIfDue('problem');

    const xpNode = $('#xp-count', result);
    if (xpNode) countUp(xpNode, Number(xpNode.dataset.to));
    // Harder problems earn a bigger burst.
    const won = $('.won', result);
    if (won) confetti(won, { count: won.hasAttribute('data-big') ? 150 : { easy: 60, medium: 85, hard: 130 }[won.dataset.level] || 70 });
    if (won) playSound(won.hasAttribute('data-big') ? 'hiss' : 'clink');   // only if sounds are on
    stampSounds(result.querySelectorAll('.ach-drop'), 1.08, 0.25);   // a new achievement's stamp landing
    const next = $('#next-problem', result);
    if (next) {
      next.addEventListener('click', () => {
        if (nextInSession(ctx, route)) return;
        if (inInterview) return ctx.go('interview');
        if (review) {
          const [id] = dueRefills();
          return ctx.go(id ? refillRoute(id) : 'home');
        }
        ctx.go(`problem/${nextAfter(problem).id}`);
      });
    }

    showResult(mount, result);
  }

  if (review) {
    result.innerHTML = `<p class="needs-note">A Refill: you've solved this one before. Solve it again from the start, without
      looking if you can, and it comes back later, further apart.</p>`;
  } else if (solved(problem)) {
    result.innerHTML = `<p class="needs-note">Solved before${store.wasRevealed(problem.id) ? '' : ', cleanly'}. Submit again any time.</p>`;
  }
}
