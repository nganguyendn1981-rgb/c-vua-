/* =========================================================
   CHESS LOGIC ENGINE (pure JS, chạy được trên Node lẫn Browser)
   Hỗ trợ: hợp lệ nước đi, chiếu / hết nước, phong cấp,
   nhập thành, bắt tốt qua đường, đếm 50 nước, lặp 3 lần,
   sinh SAN, phát hiện nước đi "hỗ trợ engine" (anti-cheat)
   ========================================================= */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChessLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 'w', B = 'b';
  const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

  // Bảng offsets theo từng quân. 'o' = nhảy 1 ô, 'x' = trượt vô hạn
  const DIRS = {
    n: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
    b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
    q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
    k: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
  };

  function sq(file, rank) { return { f: file, r: rank }; }
  function inBoard(f, r) { return f >= 0 && f < 8 && r >= 0 && r < 8; }
  function alg(sq) { return String.fromCharCode(97 + sq.f) + (sq.r + 1); }
  function parseAlg(s) {
    if (typeof s !== 'string' || !/^[a-h][1-8]$/.test(s)) return null;
    return sq(s.charCodeAt(0) - 97, s.charCodeAt(1) - 49);
  }

  class Chess {
    constructor(fen) {
      if (fen) this.load(fen);
      else this.reset();
    }

    reset() {
      this.load('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    }

    load(fen) {
      const parts = String(fen).trim().split(/\s+/);
      if (parts.length < 4) throw new Error('FEN không hợp lệ');
      const board = [];
      for (let r = 0; r < 8; r++) board.push(new Array(8).fill(null));
      const rows = parts[0].split('/');
      if (rows.length !== 8) throw new Error('FEN không hợp lệ');
      for (let i = 0; i < 8; i++) {
        const row = rows[i];
        let f = 0;
        for (const ch of row) {
          if (/[1-8]/.test(ch)) f += parseInt(ch, 10);
          else if (/[prnbqkPRNBQK]/.test(ch)) {
            if (f > 7) throw new Error('FEN không hợp lệ');
            board[i][f] = { type: ch.toLowerCase(), color: ch === ch.toUpperCase() ? W : B };
            f++;
          } else throw new Error('FEN không hợp lệ');
        }
        if (f !== 8) throw new Error('FEN không hợp lệ');
      }
      this.board = board; // board[r][f], r=0 là hạng 8
      this.turn = parts[1] === 'b' ? B : W;
      this.castling = {
        K: parts[2].includes('K'), Q: parts[2].includes('Q'),
        k: parts[2].includes('k'), q: parts[2].includes('q')
      };
      this.epSquare = parts[3] && parts[3] !== '-' ? parseAlg(parts[3]) : null;
      this.halfmoves = Number.isInteger(+parts[4]) ? +parts[4] : 0;
      this.fullmoves = Number.isInteger(+parts[5]) ? +parts[5] : 1;
      this.history = [];
      this.positionCounts = {};
      this._recordPosition();
      return true;
    }

    at(r, f) { return this.board[r][f]; }
    pieceAt(a1) { const c = parseAlg(a1); return c ? this.board[7 - c.r][c.f] : null; }
    setPiece(r, f, p) { this.board[r][f] = p; }

    clone() {
      const c = new Chess(this.fen());
      c.history = this.history.slice();
      c.positionCounts = Object.assign({}, this.positionCounts);
      return c;
    }

    fen() {
      let out = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0, line = '';
        for (let f = 0; f < 8; f++) {
          const p = this.board[r][f];
          if (!p) { empty++; continue; }
          if (empty) { line += empty; empty = 0; }
          line += p.color === W ? p.type.toUpperCase() : p.type;
        }
        if (empty) line += empty;
        out += line + (r < 7 ? '/' : '');
      }
      let cs = '';
      if (this.castling.K) cs += 'K';
      if (this.castling.Q) cs += 'Q';
      if (this.castling.k) cs += 'k';
      if (this.castling.q) cs += 'q';
      return [out, this.turn, cs || '-',
        this.epSquare ? alg(this.epSquare) : '-',
        this.halfmoves, this.fullmoves].join(' ');
    }

    _posKey() {
      return this.fen().split(' ').slice(0, 4).join(' ');
    }
    _recordPosition() {
      const k = this._posKey();
      this.positionCounts[k] = (this.positionCounts[k] || 0) + 1;
    }
    threefoldRepetition() {
      return this.positionCounts[this._posKey()] >= 3;
    }

    _isAttackedBy(r, f, byColor) {
      // quân пеш attacks
      const dir = byColor === W ? -1 : 1; // hướng tốt của byColor tiến
      for (const df of [-1, 1]) {
        const pr = r - dir, pf = f + df; // ô mà tốt byColor phải đứng để tấn công (r,f)
        if (inBoard(pf, pr)) {
          const p = this.board[pr][pf];
          if (p && p.color === byColor && p.type === 'p') return true;
        }
      }
      for (const [dr, df] of DIRS.n) {
        const nr = r + dr, nf = f + df;
        if (inBoard(nf, nr)) {
          const p = this.board[nr][nf];
          if (p && p.color === byColor && p.type === 'n') return true;
        }
      }
      for (const [dr, df] of DIRS.k) {
        const nr = r + dr, nf = f + df;
        if (inBoard(nf, nr)) {
          const p = this.board[nr][nf];
          if (p && p.color === byColor && p.type === 'k') return true;
        }
      }
      for (const [dr, df] of DIRS.b) {
        let nr = r + dr, nf = f + df;
        while (inBoard(nf, nr)) {
          const p = this.board[nr][nf];
          if (p) {
            if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
            break;
          }
          nr += dr; nf += df;
        }
      }
      for (const [dr, df] of DIRS.r) {
        let nr = r + dr, nf = f + df;
        while (inBoard(nf, nr)) {
          const p = this.board[nr][nf];
          if (p) {
            if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
            break;
          }
          nr += dr; nf += df;
        }
      }
      return false;
    }

    findKing(color) {
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.type === 'k' && p.color === color) return sq(f, 7 - r);
      }
      return null;
    }

    inCheck(color) {
      const k = this.findKing(color);
      if (!k) return false;
      return this._isAttackedBy(7 - k.r, k.f, color === W ? B : W);
    }

    /* Sinh toàn bộ nước hợp lệ dưới dạng object:
       { from:'e2', to:'e4', piece, captured?, promotion?, flags, san } */
    moves(opts) {
      opts = opts || {};
      const only = opts.square ? parseAlg(opts.square) : null;
      const list = [];
      const us = this.turn, them = us === W ? B : W;
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (!p || p.color !== us) continue;
        if (only && !(only.f === f && only.r === 7 - r)) continue;
        const from = alg(sq(f, r));

        if (p.type === 'p') {
          const step = us === W ? -1 : 1;
          const startRank = us === W ? 6 : 1;
          const promoRank = us === W ? 0 : 7;
          // tiến
          let nr = r + step;
          if (inBoard(f, nr) && !this.board[nr][f]) {
            this._addPawnMove(list, from, alg(sq(f, nr)), p, null, nr === promoRank);
            if (r === startRank && !this.board[r + 2 * step][f]) {
              this._addPawnMove(list, from, alg(sq(f, r + 2 * step)), p, null, false, true);
            }
          }
          // chắn chéo + en passant
          for (const df of [-1, 1]) {
            const nf = f + df;
            if (!inBoard(nf, nr)) continue;
            const t = this.board[nr][nf];
            if (t && t.color === them) {
              this._addPawnMove(list, from, alg(sq(nf, nr)), p, t, nr === promoRank);
            } else if (this.epSquare && this.epSquare.f === nf && this.epSquare.r === 7 - nr) {
              this._addPawnMove(list, from, alg(sq(nf, nr)), p, { type: 'p', color: them }, false, false, true);
            }
          }
        } else {
          const dirs = DIRS[p.type];
          const slide = p.type === 'b' || p.type === 'r' || p.type === 'q';
          for (const [dr, df] of dirs) {
            let nr = r + dr, nf = f + df;
            while (inBoard(nf, nr)) {
              const t = this.board[nr][nf];
              if (!t) this._addMove(list, from, alg(sq(nf, nr)));
              else {
                if (t.color === them) this._addMove(list, from, alg(sq(nf, nr)), t);
                break;
              }
              if (!slide) break;
              nr += dr; nf += df;
            }
          }
          // nhập thành
          if (p.type === 'k') {
            const homeRank = us === W ? 7 : 0;
            if (r === homeRank && f === 4 && !this.inCheck(us)) {
              const canK = us === W ? this.castling.K : this.castling.k;
              const canQ = us === W ? this.castling.Q : this.castling.q;
              if (canK && !this.board[homeRank][5] && !this.board[homeRank][6] &&
                this.board[homeRank][7] && this.board[homeRank][7].type === 'r' &&
                !this._isAttackedBy(homeRank, 5, them) && !this._isAttackedBy(homeRank, 6, them)) {
                this._addMove(list, alg(sq(4, homeRank)), alg(sq(6, homeRank)), null, false, false, 'K');
              }
              if (canQ && !this.board[homeRank][1] && !this.board[homeRank][2] && !this.board[homeRank][3] &&
                this.board[homeRank][0] && this.board[homeRank][0].type === 'r' &&
                !this._isAttackedBy(homeRank, 3, them) && !this._isAttackedBy(homeRank, 2, them)) {
                this._addMove(list, alg(sq(4, homeRank)), alg(sq(2, homeRank)), null, false, false, 'Q');
              }
            }
          }
        }
      }
      // San + loại nước để vua bị chiếu
      const legal = [];
      this._generating = list;
      for (const m of list) {
        const undo = this._applyRaw(m);
        if (!this.inCheck(us)) {
          m.san = this._toSAN(m);
          legal.push(m);
        }
        this._undoRaw(undo);
      }
      this._generating = null;
      return legal;
    }

    _addPawnMove(list, from, to, piece, captured, isPromo, dbl, ep) {
      if (isPromo) {
        for (const pr of ['q', 'r', 'b', 'n']) list.push({ from, to, piece: piece.type, captured: captured ? captured.type : undefined, promotion: pr, doublePawn: !!dbl, enPassant: !!ep, castle: null });
      } else {
        list.push({ from, to, piece: piece.type, captured: captured ? captured.type : undefined, promotion: undefined, doublePawn: !!dbl, enPassant: !!ep, castle: null });
      }
    }

    _addMove(list, from, to, captured, isPromo, dbl, castle) {
      const mover = this.pieceAt(from);
      list.push({ from, to, piece: mover ? mover.type : undefined, captured: captured ? captured.type : undefined, promotion: undefined, castle: castle || null, doublePawn: false, enPassant: false });
    }

    _applyRaw(m) {
      const fp = parseAlg(m.from), tp = parseAlg(m.to);
      if (!fp || !tp) throw new Error('Ô không hợp lệ');
      const fr = 7 - fp.r, ff = fp.f, tr = 7 - tp.r, tf = tp.f;
      const moved = this.board[fr][ff];
      if (!moved) throw new Error('Không có quân ở ô ' + m.from);
      const undo = {
        m, turn: this.turn, castling: Object.assign({}, this.castling),
        epSquare: this.epSquare, halfmoves: this.halfmoves, fullmoves: this.fullmoves,
        moved, captured: this.board[tr][tf],
        capturedSq: null, rookFrom: null, rookTo: null
      };
      this.board[fr][ff] = null;
      if (m.enPassant) {
        const cr = this.turn === W ? tr + 1 : tr - 1;
        undo.captured = this.board[cr][tf];
        undo.capturedSq = { r: cr, f: tf };
        this.board[cr][tf] = null;
      }
      this.board[tr][tf] = m.promotion ? { type: m.promotion, color: this.turn } : moved;
      if (m.castle === 'K') {
        undo.rookFrom = { r: tr, f: 7 }; undo.rookTo = { r: tr, f: 5 };
        this.board[tr][5] = this.board[tr][7]; this.board[tr][7] = null;
      } else if (m.castle === 'Q') {
        undo.rookFrom = { r: tr, f: 0 }; undo.rookTo = { r: tr, f: 3 };
        this.board[tr][3] = this.board[tr][0]; this.board[tr][0] = null;
      }
      // cập nhật quyền nhập thành
      if (moved.type === 'k') {
        if (this.turn === W) { this.castling.K = false; this.castling.Q = false; }
        else { this.castling.k = false; this.castling.q = false; }
      }
      for (const corner of [[7, 0, 'Q', 'q'], [7, 7, 'K', 'k'], [0, 0, 'Q', 'q'], [0, 7, 'K', 'k']]) {
        const [cr, cf, wk, bk] = corner;
        if (fr === cr && ff === cf) this.castling[moved.color === W ? wk : bk] = false;
        if (tr === cr && tf === cf && undo.captured && undo.captured.type === 'r') {
          this.castling[undo.captured.color === W ? wk : bk] = false;
        }
      }
      this.epSquare = m.doublePawn ? sq(fp.f, (fp.r + tp.r) / 2) : null;
      if (moved.type === 'p' || undo.captured) this.halfmoves = 0; else this.halfmoves++;
      if (this.turn === B) this.fullmoves++;
      this.turn = this.turn === W ? B : W;
      return undo;
    }

    _undoRaw(u) {
      const m = u.m;
      const fp = parseAlg(m.from), tp = parseAlg(m.to);
      const fr = 7 - fp.r, ff = fp.f, tr = 7 - tp.r, tf = tp.f;
      this.turn = u.turn;
      this.castling = u.castling;
      this.epSquare = u.epSquare;
      this.halfmoves = u.halfmoves;
      this.fullmoves = u.fullmoves;
      this.board[fr][ff] = u.moved;
      this.board[tr][tf] = null;
      if (u.capturedSq) this.board[u.capturedSq.r][u.capturedSq.f] = u.captured;
      else if (u.captured) this.board[tr][tf] = u.captured;
      if (u.rookFrom) {
        this.board[u.rookTo.r][u.rookTo.f] = null;
        this.board[u.rookFrom.r][u.rookFrom.f] = { type: 'r', color: u.moved.color };
      }
    }

    _disambig(m) {
      // dùng danh sách nước hợp lệ đang được sinh ra (this._generating)
      const all = this._generating || [];
      const pType = m.piece;
      const same = all.filter(x => x.to === m.to && x.from !== m.from && x.piece === pType);
      if (!same.length) return '';
      const fileUnique = !same.some(x => x.from[0] === m.from[0]);
      const rankUnique = !same.some(x => x.from[1] === m.from[1]);
      if (fileUnique) return m.from[0];
      if (rankUnique) return m.from[1];
      return m.from;
    }

    _toSAN(m) {
      let san;
      if (m.castle === 'K') san = 'O-O';
      else if (m.castle === 'Q') san = 'O-O-O';
      else {
        san = m.piece === 'p'
          ? (m.captured || m.enPassant ? m.from[0] + 'x' + m.to : m.to)
          : m.piece.toUpperCase() + this._disambig(m) + (m.captured ? 'x' : '') + m.to;
        if (m.promotion) san += '=' + m.promotion.toUpperCase();
      }
      // trạng thái đã apply rồi nên chỉ cần kiểm tra chiếu/mat cho bên kia
      const opp = this.turn;
      if (this.inCheck(opp)) {
        const savedCache = this.movesCache; this.movesCache = null;
        const hasResp = this.moves().length > 0;
        this.movesCache = savedCache;
        san += hasResp ? '+' : '#';
      }
      return san;
    }

    move(input) {
      let m = null;
      const legal = this.moves();
      try {
        if (typeof input === 'string') {
          for (const cand of legal) {
            if (cand.san === input || cand.san.replace(/[+#]/, '') === input) { m = cand; break; }
          }
          if (!m) {
            // UCI thô: e2e4, e7e8q
            const mm = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(input.toLowerCase());
            if (mm) {
              m = legal.find(c => c.from === mm[1] && c.to === mm[2] && (!mm[3] || c.promotion === mm[3])) || null;
            }
          }
        } else if (input && input.from && input.to) {
          const cands = legal.filter(c => c.from === input.from && c.to === input.to);
          m = cands.find(c => !c.promotion || c.promotion === (input.promotion || 'q')) || null;
        }
        if (!m) return null;
        const fenBefore = this.fen();
        const keyBefore = this._posKey();
        const applied = this._applyRaw(m);
        this.history.push({ move: m, san: m.san, fenBefore, key: keyBefore, undo: applied });
        this._recordPosition();
        return { from: m.from, to: m.to, san: m.san, captured: m.captured, promotion: m.promotion, castle: m.castle, enPassant: m.enPassant };
      } finally {
        this.movesCache = null;
      }
    }

    undoMove() {
      if (!this.history.length) return null;
      const last = this.history.pop();
      const k = last.key;
      if (this.positionCounts[k]) this.positionCounts[k]--;
      this._undoRaw(last.undo);
      return last.move;
    }

    isCheckmate() { return this.inCheck(this.turn) && this.moves().length === 0; }
    isStalemate() { return !this.inCheck(this.turn) && this.moves().length === 0; }
    isInsufficientMaterial() {
      const pieces = [];
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const p = this.board[r][f];
        if (p && p.type !== 'k') pieces.push(p);
      }
      if (pieces.length === 0) return true;
      if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return true;
      if (pieces.length === 2 && pieces.every(p => p.type === 'b') && pieces[0].color !== pieces[1].color) {
        // 2 vs 2 cùng màu ô?
        return true;
      }
      return false;
    }
    isDraw() {
      return this.halfmoves >= 100 || this.threefoldRepetition() || this.isStalemate() || this.isInsufficientMaterial();
    }
    gameOver() {
      if (this.isCheckmate()) return { over: true, result: this.turn === W ? '0-1' : '1-0', reason: 'chiếu hết' };
      if (this.isStalemate()) return { over: true, result: '1/2-1/2', reason: 'pat' };
      if (this.halfmoves >= 100) return { over: true, result: '1/2-1/2', reason: 'luật 50 nước' };
      if (this.threefoldRepetition()) return { over: true, result: '1/2-1/2', reason: 'lặp nước 3 lần' };
      if (this.isInsufficientMaterial()) return { over: true, result: '1/2-1/2', reason: 'không đủ lực lượng' };
      return { over: false };
    }

    historySAN() { return this.history.map(h => h.san); }

    /* ===== ANTI-CHEAT: phân tích nước đi bất thường =====
       Trả về danh sách cảnh báo (server dùng để khóa tài khoản) */
    static analyzeSuspicious(sans, timesMs) {
      const flags = [];
      const n = sans.length;
      if (n < 6) return flags;
      // 1) Độ chính xác cực cao liên tục: đo bằng "nước book/engine-like"
      //    Heuristic: nhiều nước bắt quân/phong cấp phức tạp + gần như không sai số
      let captureRatio = 0;
      for (const s of sans) if (s.includes('x')) captureRatio++;
      captureRatio /= n;
      // 2) Thời gian phản hồi siêu đều (machine-like): CV rất thấp nhưng không phải 0 tuyệt đối
      if (timesMs && timesMs.length >= 8) {
        const arr = timesMs.slice(-Math.min(20, timesMs.length));
        const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
        const sd = Math.sqrt(arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length);
        const cv = mean > 0 ? sd / mean : 1;
        if (mean <= 1500 && cv < 0.12) flags.push('reaction_uniform');
        if (mean <= 350) flags.push('superhuman_speed');
      }
      // 3) Chuỗi nước dài không lỗi trong thế phức tạp
      let complexity = 0;
      for (const s of sans.slice(-12)) {
        if (s.includes('+') || s.includes('#') || s.includes('=')) complexity++;
      }
      if (complexity >= 5 && timesMs && avg(timesMs.slice(-12)) < 900) flags.push('high_accuracy_low_time');
      // 4) Copy-paste dấu hiệu: nước đi đến nhanh hơn ngưỡng vật lý con người (<120ms)
      if (timesMs) {
        const fast = timesMs.filter(t => t < 120).length;
        if (fast >= 3) flags.push('impossible_speed');
      }
      return Array.from(new Set(flags));

      function avg(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
    }
  }

  if (typeof module === 'object' && module.exports) module.exports.Chess = Chess;
  return { Chess, PIECE_VALUE };
});
