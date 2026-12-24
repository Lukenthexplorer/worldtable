// Whose turn it is. Used by the page and by the server, so both count the same way.
// turns: {list: [{id: token, n: initiative or null}], at: place in the list, round, wait: still rolling initiative}
function nextTurn(t, can) {
  let at = t.at, round = t.round || 1;
  for (let i = 0; i < t.list.length; i++) { if (++at >= t.list.length) { at = 0; round++; } if (can(t.list[at].id)) return {...t, at, round}; }
  return t;
}
// player characters keep their turn at 0 Hit Points, because that is when they roll death saves
const canAct = (token, char) => !!token && (char?.kind == 'pc' || !(token.hp != null && token.hp <= 0));
// highest first; the order of the list settles a tie
const inOrder = l => l.map((x, i) => [x, i]).sort(([a, i], [b, j]) => (b.n ?? -99) - (a.n ?? -99) || i - j).map(([x]) => x);
if (typeof module == 'object') module.exports = {nextTurn, canAct, inOrder};
