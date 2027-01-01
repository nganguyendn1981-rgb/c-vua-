/* Perft kiểm thử độ đúng của engine */
const { Chess } = require('./public/js/chess-logic.js');

function perft(game, depth) {
  if (depth === 0) return 1;
  const moves = game.moves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    game.move({ from: m.from, to: m.to, promotion: m.promotion });
    nodes += perft(game, depth - 1);
    game.undoMove();
  }
  return nodes;
}

const g = new Chess();
const t0 = Date.now();
console.log('startpos d1 =', perft(g, 1), '(kỳ vọng 20)');
console.log('startpos d2 =', perft(g, 2), '(kỳ vọng 400)');
console.log('startpos d3 =', perft(g, 3), '(kỳ vọng 8902)');
console.log('elapsed', Date.now() - t0, 'ms');

// Vị trí Kiwipete – test nhập thành, en passant, phong cấp
const kp = new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
console.log('kiwipete d1 =', perft(kp, 1), '(kỳ vọng 48)');
console.log('kiwipete d2 =', perft(kp, 2), '(kỳ vọng 2039)');

// Vị trí promo/en passant
const p2 = new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
console.log('pos2 d1 =', perft(p2, 1), '(kỳ vọng 14)');
console.log('pos2 d2 =', perft(p2, 2), '(kỳ vọng 191)');
console.log('pos2 d3 =', perft(p2, 3), '(kỳ vọng 2812)');

// SAN test
const s = new Chess();
['e4','c5','Nf3','d6','d4','cxd4','Nxd4','Nf6','Nc3','a6','Be2','e5','Nb3','Be7','O-O','O-O'].forEach(mv=>{
  const r = s.move(mv);
  if(!r) { console.error('SAN fail at', mv); process.exit(1);}
});
console.log('Italian/Sicilian SAN sequence OK ->', s.historySAN().join(' '));

// Checkmate test: Fool's mate
const fm = new Chess();
fm.move('f3'); fm.move('e5'); fm.move('g4'); const last = fm.move('Qh4#');
console.log("Fool's mate:", last ? last.san : 'FAIL', '| checkmate =', fm.isCheckmate());

// Stalemate
const st = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
console.log('Stalemate detect:', st.isStalemate(), '(kỳ vọng true)');

// Insufficient material
const im = new Chess('8/8/4k3/8/8/2K5/5B2/8 w - - 0 1');
console.log('KB vs K draw:', im.isInsufficientMaterial(), '(kỳ vọng true)');

// Threefold
const tf = new Chess();
for (let i=0;i<2;i++){ tf.move('Nf3'); tf.move('Nf6'); tf.move('Ng1'); tf.move('Ng8'); }
tf.move('Nf3'); tf.move('Nf6'); tf.move('Ng1'); tf.move('Ng8');
console.log('Threefold repetition:', tf.threefoldRepetition(), '(kỳ vọng true)');
