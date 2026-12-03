const CAP = 4;
const topColor = tube => tube[tube.length - 1];
const whole = tube => tube.length > 0 && tube.every(color => color === tube[0]);
const sealed = tube => tube.length === CAP && whole(tube);
const won = board => board.every(tube => !tube.length || sealed(tube));
const format = n => String(n).padStart(2, '0');
const clone = board => board.map(tube => [...tube]);

function pourAmount(board, from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return 0;
  const a = board[from], b = board[to];
  if (!a?.length || !b || b.length === CAP) return 0;
  const color = topColor(a);
  if (b.length && topColor(b) !== color) return 0;
  let run = 1;
  while (run < a.length && a[a.length - run - 1] === color) run++;
  return Math.min(run, CAP - b.length);
}

function afterPour(board, from, to, quantity = pourAmount(board, from, to)) {
  if (!quantity) return board;
  const next = board.slice();
  next[from] = board[from].slice(0, -quantity);
  next[to] = [...board[to], ...board[from].slice(-quantity)];
  return next;
}

function candidateMoves(board) {
  const shapes = board.map(tube => tube.join(''));
  const donors = new Set(), choices = [];
  for (let from = 0; from < board.length; from++) {
    const a = board[from];
    if (!a.length || sealed(a) || donors.has(shapes[from])) continue;
    donors.add(shapes[from]);
    const receivers = new Set();
    for (let to = 0; to < board.length; to++) {
      if (receivers.has(shapes[to]) || (!board[to].length && whole(a))) continue;
      const n = pourAmount(board, from, to);
      if (n) {
        receivers.add(shapes[to]);
        choices.push([from, to, n]);
      }
    }
  }
  return choices;
}

function solve(board, limit = 60000) {
  const keyOf = state => state.map(tube => tube.join('')).sort().join('|');
  const colors = new Set(board.flat()).size;
  const lowerBound = state => state.reduce((sum, tube) => sum + tube.reduce((runs, color, i) =>
    runs + Number(i === 0 || color !== tube[i-1]), 0), 0) - colors;
  const root = {board, g:0, key:keyOf(board), f:lowerBound(board)};
  const heap = [root], seen = new Map([[root.key, 0]]);
  const precedes = (a, b) => a.f < b.f || (a.f === b.f && a.g > b.g);
  function push(node) {
    let i = heap.length;
    heap.push(node);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!precedes(node, heap[p])) break;
      heap[i] = heap[p]; i = p;
    }
    heap[i] = node;
  }
  function pop() {
    const first = heap[0], tail = heap.pop();
    if (!heap.length) return first;
    let i = 0;
    while (i * 2 + 1 < heap.length) {
      let k = i * 2 + 1;
      if (k + 1 < heap.length && precedes(heap[k + 1], heap[k])) k++;
      if (!precedes(heap[k], tail)) break;
      heap[i] = heap[k]; i = k;
    }
    heap[i] = tail;
    return first;
  }
  let explored = 0;
  while (heap.length) {
    const node = pop();
    if (node.g !== seen.get(node.key)) continue;
    if (won(node.board)) {
      const moves = [];
      for (let n = node; n.parent; n = n.parent) moves.push(n.move);
      return {status:'solved', moves:moves.reverse(), explored};
    }
    if (++explored > limit) return {status:'limit', explored};
    for (const move of candidateMoves(node.board)) {
      const state = afterPour(node.board, ...move);
      const key = keyOf(state), g = node.g + 1;
      if (seen.has(key) && seen.get(key) <= g) continue;
      seen.set(key, g);
      push({board:state, key, g, f:g + lowerBound(state), move, parent:node});
    }
  }
  return {status:'dead', explored};
}
