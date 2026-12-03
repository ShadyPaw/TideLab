(() => {
  'use strict';
  const levels = [
    [[0,0,1,1],[1,2,0,0],[2,2,2,1],[],[]],
    [[1,2,1,0],[0,0,1,2],[0,1,2,2],[],[]],
    [[2,1,0,2],[2,0,2,0],[1,1,0,1],[],[]],
    [[3,3,1,2],[0,0,2,3],[2,0,2,3],[1,1,0,1],[],[]],
    [[0,1,3,1],[3,1,0,0],[3,2,0,2],[1,3,2,2],[],[]],
    [[3,1,3,1],[0,2,0,3],[0,2,0,2],[3,1,1,2],[],[]],
    [[1,1,3,2],[3,2,0,0],[4,0,3,4],[2,4,3,1],[0,4,2,1],[],[]],
    [[0,4,2,1],[2,3,3,0],[0,3,1,2],[4,4,1,3],[2,1,0,4],[],[]],
    [[3,4,2,0],[2,0,3,2],[1,3,4,1],[1,0,0,4],[1,2,3,4],[],[]],
    [[1,1,2,5],[0,5,4,0],[3,1,0,4],[3,1,3,5],[0,2,3,2],[5,2,4,4],[],[]],
    [[4,5,0,3],[2,5,0,1],[1,3,0,4],[0,4,3,1],[4,2,1,5],[5,2,2,3],[],[]],
    [[0,3,2,3],[5,4,0,4],[1,2,1,2],[5,0,5,4],[3,2,0,4],[3,5,1,1],[],[]],
    [[1,1,6,4],[2,6,4,0],[1,3,3,5],[6,5,2,6],[0,4,2,1],[0,5,3,3],[0,4,2,5],[],[]],
    [[1,6,1,6],[6,3,5,0],[5,5,2,0],[2,3,4,6],[3,4,2,4],[1,3,1,2],[0,5,4,0],[],[]],
    [[0,1,2,6],[4,2,5,1],[3,0,3,5],[6,1,5,4],[2,1,6,4],[6,0,2,0],[3,5,3,4],[],[]],
    [[7,0,1,1],[6,2,5,1],[5,0,6,7],[5,1,3,2],[2,0,2,6],[4,6,3,3],[4,4,7,3],[5,0,4,7],[],[]],
    [[6,3,5,7],[2,5,3,2],[0,1,1,5],[6,0,1,7],[3,4,3,4],[4,5,7,2],[7,6,0,2],[4,0,6,1],[],[]],
    [[5,1,3,0],[2,7,3,4],[0,5,7,0],[4,1,4,3],[2,7,3,5],[6,6,2,0],[2,6,1,4],[7,6,1,5],[],[]]
  ];
  const chapters = ['Misty Shoals','Coral Channel','Deep Tide'];
  const palette = [
    ['Coral Orange','#f97a57','#ffb087','#db4b4d'],
    ['Bay Blue','#52a5f5','#a3e0ff','#2f73d7'],
    ['Lemon Yellow','#ffcb4a','#ffe898','#df931f'],
    ['Leaf Green','#79c567','#b7ed8d','#479c54'],
    ['Lavender','#af7af3','#d8b8ff','#8553cd'],
    ['Rose Pink','#f879ac','#ffc0dc','#cc5087'],
    ['Teal','#37c7ba','#a3f3db','#229b98'],
    ['Indigo','#6e71d5','#a5a7fb','#5149af']
  ];
  const rowsByCount = {5:[3,2],6:[3,3],7:[2,3,2],8:[3,2,3],9:[2,3,2,2],10:[2,3,2,3]};
  const liquid = createLiquidArt(palette);
  const $ = id => document.getElementById(id);
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const key = 'tidelab-water-sort-v1';
  const dialogs = ['map-dialog','settings-dialog','rules-dialog','win-dialog'].map($);
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { /* private storage */ }
  const best = levels.map((_,i) => Number.isInteger(prefs.best?.[i]) && prefs.best[i] > 0 ? prefs.best[i] : null);
  const unlocked = () => {
    const first = best.findIndex(n => !n);
    return first < 0 ? levels.length - 1 : first;
  };
  let level = Number.isInteger(prefs.level) && prefs.level >= 0 && prefs.level <= unlocked() ? prefs.level : 0;
  let board = clone(levels[level]), moves = [], selected = null, guide = null;
  let pendingBoard = null, queuedTarget = null;
  let computing = false, muted = prefs.muted !== false, patterns = prefs.patterns === true;
  let audioCtx, tubeButtons = [];
  if (level === prefs.level && Array.isArray(prefs.moves)) {
    for (const move of prefs.moves) {
      if (!Array.isArray(move) || move.length !== 2 || !pourAmount(board, ...move) || won(board)) break;
      board = afterPour(board, ...move);
      moves.push(move);
    }
  }

  function store() {
    try { localStorage.setItem(key, JSON.stringify({level, moves, best, muted, patterns})); }
    catch { /* keep the current session playable */ }
  }

  function setMessage(message, warning = false) {
    $('message').textContent = message;
    $('status').classList.toggle('warn', warning);
  }

  function defaultMessage() {
    if (won(board)) return 'All colors sorted.';
    if (!moves.length) return 'Tap a tube with water, then tap a tube to pour into.';
    if (!candidateMoves(board).length) return 'No useful moves left. Try Undo or Restart.';
    return 'Match the top color or pour into an empty tube.';
  }

  function drawTube(index) {
    const button = tubeButtons[index], tube = board[index];
    liquid.draw(button.querySelector('.tube-art'),tube,{patterned:patterns});
    button.querySelector('.tube-tag').innerHTML = sealed(tube) ? icon('check') : format(index+1);
    button.classList.toggle('complete', sealed(tube));
    const content = tube.length ? `bottom to top, ${tube.map(c => palette[c][0]).join(', ')}` : 'empty';
    button.setAttribute('aria-label', `Tube ${format(index+1)}, ${content}${sealed(tube) ? ', sorted' : ''}`);
  }

  function updateSelection() {
    tubeButtons.forEach((button,i) => {
      button.classList.toggle('picked', selected === i);
      button.classList.toggle('hint-source', guide?.[0] === i);
      button.classList.toggle('hint-target', guide?.[1] === i);
      button.classList.toggle('queued-target', queuedTarget === i);
      button.setAttribute('aria-pressed', selected === i ? 'true' : 'false');
    });
    const locked = pendingBoard !== null || computing;
    $('undo').disabled = locked || !moves.length;
    $('reset').disabled = locked;
    $('hint').disabled = locked;
    $('hint-label').textContent = computing ? 'Finding…' : won(board) ? 'Results' : 'Hint';
    $('map').disabled = locked;
    $('settings').disabled = locked;
    $('rules').disabled = locked;
  }

  function renderProgress() {
    $('progress-count').textContent = `${format(best.filter(Boolean).length)} / ${levels.length}`;
  }

  function renderLevel() {
    const group = Math.floor(level / 6);
    $('chapter-name').textContent = chapters[group];
    $('level-title').textContent = `Level ${format(level+1)}`;
    const rows = rowsByCount[board.length];
    $('board').dataset.rows = rows.length;
    $('tubes').replaceChildren();
    tubeButtons = [];
    for (const count of rows) {
      const row = document.createElement('div');
      row.className = 'tube-row';
      $('tubes').append(row);
      for (let position = 0; position < count; position++) {
        const index = tubeButtons.length;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tube';
        button.innerHTML = '<span class="tube-well"><canvas class="tube-art" width="168" height="264" aria-hidden="true"></canvas></span><span class="tube-tag number" aria-hidden="true"></span>';
        button.addEventListener('click', () => choose(index));
        row.append(button);
        tubeButtons.push(button);
        drawTube(index);
      }
    }
    $('moves').textContent = format(moves.length);
    updateSelection(); renderProgress(); setMessage(defaultMessage());
  }

  function start(index) {
    if (index > unlocked() || index < 0 || index >= levels.length || pendingBoard || computing) return;
    liquid.stopSettling();
    for (const dialog of dialogs) if (dialog.open) dialog.close();
    level = index; board = clone(levels[level]); moves = []; selected = null; guide = null;
    store(); renderLevel();
  }

  function undo() {
    if (pendingBoard || computing || !moves.length) return;
    liquid.stopSettling();
    const [from, to] = moves.pop();
    selected = null; guide = null;
    board = moves.reduce((state, move) => afterPour(state, ...move), clone(levels[level]));
    drawTube(from); drawTube(to);
    $('moves').textContent = format(moves.length);
    updateSelection(); store(); setMessage('Last pour undone.');
  }

  function synth(kind) {
    if (muted) return;
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audioCtx ??= new Context();
      if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => {});
      const data = {tap:[[650,460,.045,.04]],pour:[[425,220,.2,.07],[575,310,.16,.045]],win:[[480,510,.22,.08],[600,630,.22,.07],[720,750,.3,.07]]};
      data[kind].forEach(([from,to,duration,volume],i) => {
        const t = audioCtx.currentTime+i*(kind==='win' ? .095 : .07);
        const voice = audioCtx.createOscillator(), gain = audioCtx.createGain();
        voice.type = 'sine'; voice.frequency.setValueAtTime(from,t); voice.frequency.exponentialRampToValueAtTime(to,t+duration);
        gain.gain.setValueAtTime(.001,t); gain.gain.exponentialRampToValueAtTime(volume,t+.018); gain.gain.exponentialRampToValueAtTime(.001,t+duration);
        voice.connect(gain).connect(audioCtx.destination); voice.start(t); voice.stop(t+duration+.01);
      });
    } catch { /* no sound output is still playable */ }
  }

  function shake(i, message) {
    const target = tubeButtons[i];
    target.classList.remove('shake');
    void target.offsetWidth;
    target.classList.add('shake');
    setMessage(message, true);
  }

  function choose(i) {
    if (computing || dialogs.some(dialog => dialog.open)) return;
    if (pendingBoard && won(pendingBoard)) return;
    if (won(board)) { showWin(); return; }
    if (selected === i) {
      clearSelection();
      return;
    }
    if (queuedTarget !== null) return;
    const availableBoard = pendingBoard ?? board;
    if (selected === null) {
      if (!availableBoard[i].length) { shake(i, 'That tube is empty. Pick one with water.'); return; }
      selected = i;
      if (guide?.[0] !== i) {
        guide = null;
        setMessage(`Tube ${format(i+1)} selected. Tap a tube to pour into.`);
      }
      updateSelection(); synth('tap'); return;
    }
    const amount = pourAmount(availableBoard,selected,i);
    if (!amount) {
      selected = i;
      guide = null;
      updateSelection();
      const reason = availableBoard[i].length === CAP ? 'is full' : 'has a different top color';
      setMessage(`Tube ${format(i+1)} ${reason}. It's now selected.`);
      synth('tap');
      return;
    }
    if (pendingBoard) {
      queuedTarget = i;
      updateSelection();
      setMessage(`Next, pour tube ${format(selected+1)} into tube ${format(i+1)}.`);
      return;
    }
    void playPour(selected,i,amount);
  }

  function clearSelection() {
    selected = null;
    queuedTarget = null;
    guide = null;
    updateSelection();
    setMessage(pendingBoard ? 'Pouring…' : defaultMessage());
  }

  async function playPour(from,to,amount) {
    liquid.stopSettling();
    const next = afterPour(board,from,to,amount);
    pendingBoard = next;
    selected = null;
    queuedTarget = null;
    guide = null;
    updateSelection();
    setMessage(`Pouring into tube ${format(to+1)}…`);
    let animated = false;
    if (motion.matches || document.hidden) synth('pour');
    else {
      try {
        animated = await liquid.transfer({
          stage:$('stage'), overlay:$('fx'), sourceButton:tubeButtons[from], targetButton:tubeButtons[to],
          source:board[from], target:board[to], quantity:amount, patterned:patterns, sound:() => synth('pour')
        });
      } catch {
        liquid.cancel();
      }
    }
    board = next;
    pendingBoard = null;
    moves.push([from,to]);
    drawTube(from); drawTube(to); $('moves').textContent = format(moves.length);
    if (won(board)) {
      if (!best[level] || moves.length < best[level]) best[level] = moves.length;
      renderProgress(); store(); updateSelection();
      setMessage(defaultMessage()); synth('win'); showWin(); return;
    }
    store();
    if (queuedTarget !== null) {
      void playPour(selected,queuedTarget,pourAmount(board,selected,queuedTarget));
      return;
    }
    updateSelection();
    if (animated && !motion.matches) liquid.ripple(tubeButtons[to].querySelector('canvas'),board[to],patterns);
    if (selected !== null) {
      setMessage(`Tube ${format(selected+1)} selected. Tap a tube to pour into.`);
      return;
    }
    if (!candidateMoves(board).length) setMessage(defaultMessage(),true);
    else setMessage(sealed(board[to]) ? `${palette[topColor(board[to])][0]} sorted.` : `Poured ${amount} ${amount === 1 ? 'unit' : 'units'} into tube ${format(to+1)}.`);
  }

  function workerSolve(state) {
    return new Promise(resolve => {
      let worker, url, timer, settled = false;
      const finish = result => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker?.terminate();
        if (url) URL.revokeObjectURL(url);
        resolve(result);
      };
      const fallback = () => finish(solve(state, 14000));
      try {
        const body = $('model').textContent + '\nself.onmessage = e => self.postMessage(solve(e.data));';
        url = URL.createObjectURL(new Blob([body], {type:'application/javascript'}));
        worker = new Worker(url);
        worker.onmessage = e => finish(e.data);
        worker.onerror = fallback;
        timer = setTimeout(() => finish({status:'limit'}), 5000);
        worker.postMessage(state);
      } catch { setTimeout(fallback, 20); }
    });
  }

  async function hint() {
    if (pendingBoard || computing) return;
    if (won(board)) { showWin(); return; }
    computing = true; selected = null; guide = null; updateSelection();
    setMessage('Looking for a way to solve this level…');
    const result = await workerSolve(board);
    computing = false;
    guide = result.status === 'solved' ? result.moves[0] : null;
    updateSelection();
    if (guide) setMessage(`Try pouring tube ${format(guide[0]+1)} into tube ${format(guide[1]+1)}.`);
    else if (result.status === 'dead') setMessage('This position has no solution. Try undoing a few pours.',true);
    else setMessage('No hint found. Try undoing one pour.',true);
  }

  function showMap() {
    const max = unlocked();
    $('level-list').innerHTML = chapters.map((name,g) => `<section class="chapter"><h3>${name}</h3><div class="level-list">` +
      levels.slice(g*6,g*6+6).map((_,i) => {
        const index = g*6+i, record = best[index], locked = index>max;
        const bestLabel = record ? `${record} ${record === 1 ? 'move' : 'moves'}` : '';
        const state = locked ? ', locked' : record ? `, best ${bestLabel}` : '';
        return `<button type="button" class="level-button number" data-level="${index}" ${locked ? 'disabled' : ''} ${index === level ? 'aria-current="step"' : ''} aria-label="Level ${index+1}${state}">${format(index+1)}${locked ? icon('lock') : record ? `<small>${bestLabel}</small>` : ''}</button>`;
      }).join('') + '</div></section>').join('');
    $('map-dialog').showModal();
  }

  function showWin() {
    const last = level === levels.length-1;
    $('win-title').textContent = last ? 'All Levels Complete!' : 'Level Complete!';
    $('win-copy').textContent = last ? 'You solved all 18 puzzles.' : 'The next level is unlocked.';
    $('win-moves').textContent = format(moves.length);
    $('win-best').textContent = format(best[level] ?? moves.length);
    $('win-next').textContent = last ? 'Back to Levels' : 'Next Level';
    if (!$('win-dialog').open) $('win-dialog').showModal();
  }

  function syncSettings() {
    const sound = $('sound');
    sound.setAttribute('aria-pressed', String(!muted));
    $('sound-state').textContent = muted ? 'Off' : 'On';
    $('patterns').setAttribute('aria-pressed',String(patterns));
    $('pattern-state').textContent = patterns ? 'On' : 'Off';
  }

  $('map').addEventListener('click', showMap);
  $('level-list').addEventListener('click', e => {
    const button = e.target.closest('[data-level]');
    if (!button || button.disabled) return;
    if (Number(button.dataset.level) === level) $('map-dialog').close(); else start(Number(button.dataset.level));
  });
  $('settings').addEventListener('click', () => $('settings-dialog').showModal());
  $('rules').addEventListener('click', () => $('rules-dialog').showModal());
  $('sound').addEventListener('click', () => { muted = !muted; syncSettings(); store(); synth('tap'); });
  $('patterns').addEventListener('click', () => {
    liquid.stopSettling();
    patterns = !patterns;
    tubeButtons.forEach((_,index) => drawTube(index));
    syncSettings(); store();
  });
  $('undo').addEventListener('click', undo);
  $('reset').addEventListener('click', () => start(level));
  $('hint').addEventListener('click', () => { void hint(); });
  $('win-replay').addEventListener('click', () => start(level));
  $('win-next').addEventListener('click', () => {
    if (level < levels.length-1) start(level+1);
    else { $('win-dialog').close(); showMap(); }
  });
  for (const dialog of dialogs) dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.close();
  });
  function skipMotion() {
    liquid.cancel();
    liquid.stopSettling();
  }
  window.addEventListener('resize',skipMotion);
  motion.addEventListener('change',skipMotion);
  document.addEventListener('visibilitychange',() => { if (document.hidden) skipMotion(); });
  document.addEventListener('keydown', e => {
    if (dialogs.some(dialog => dialog.open) || e.repeat || e.altKey || e.metaKey) return;
    if (e.code === 'KeyZ') { e.preventDefault(); undo(); }
    else if (e.key === 'Escape' && !computing && (selected !== null || guide)) clearSelection();
  });
  syncSettings(); renderLevel();
})();
