/* ---------------- Config ---------------- */
const ENGINE_URLS = [
  'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
  'https://unpkg.com/stockfish.js@10.0.2/stockfish.js',
  'stockfish.js'
];
const GLYPH = {p:'\u265F', n:'\u265E', b:'\u265D', r:'\u265C', q:'\u265B', k:'\u265A'};
const VAL   = {p:100, n:320, b:330, r:500, q:900, k:0};

/* ---------------- Estado ---------------- */
let game = new Chess();
let humanColor = 'w';
let elo = 800;
let selected = null;
let legalForSel = [];
let lastMove = null;
let thinking = false;
let engine = null;
let pendingPromo = null;

const boardEl = document.getElementById('board');
const squares = {};
['a','b','c','d','e','f','g','h'].forEach(f=>{
  for(let r=1;r<=8;r++){ squares[f+r] = null; }
});

/* ---------------- Tablero ---------------- */
function buildBoard(){
  boardEl.innerHTML = '';
  const files = ['a','b','c','d','e','f','g','h'];
  const ranks = [8,7,6,5,4,3,2,1];
  const fOrder = humanColor === 'w' ? files : files.slice().reverse();
  const rOrder = humanColor === 'w' ? ranks : ranks.slice().reverse();

  rOrder.forEach((r, row)=>{
    fOrder.forEach((f, col)=>{
      const sq = f + r;
      const d = document.createElement('div');
      const isLight = (files.indexOf(f) + r) % 2 === 0;
      d.className = 'sq ' + (isLight ? 'light' : 'dark');
      d.dataset.sq = sq;
      d.style.left = (col * 12.5) + '%';
      d.style.top  = (row * 12.5) + '%';
      d.addEventListener('click', ()=>onSquare(sq));
      squares[sq] = d;
      boardEl.appendChild(d);
    });
  });
}

function render(){
  const b = game.board();
  for(const sq in squares){ squares[sq].innerHTML = ''; }

  b.forEach((row, ri)=>{
    row.forEach((pc, fi)=>{
      if(!pc) return;
      const file = 'abcdefgh'[fi];
      const rank = 8 - ri;
      const el = squares[file + rank];
      if(!el) return;
      const span = document.createElement('span');
      span.textContent = GLYPH[pc.type];
      span.className = pc.color === 'w' ? 'p-w' : 'p-b';
      el.appendChild(span);
    });
  });

  for(const sq in squares){
    squares[sq].classList.remove('sel','last','check');
  }

  if(lastMove){
    if(squares[lastMove.from]) squares[lastMove.from].classList.add('last');
    if(squares[lastMove.to])   squares[lastMove.to].classList.add('last');
  }
  if(selected && squares[selected]) squares[selected].classList.add('sel');

  legalForSel.forEach(m=>{
    const el = squares[m.to];
    if(!el) return;
    const mark = document.createElement('div');
    mark.className = (m.captured || m.flags.indexOf('e') >= 0) ? 'ring' : 'dot';
    el.appendChild(mark);
  });

  if(game.in_check()){
    const turn = game.turn();
    for(const sq in squares){
      const pc = game.get(sq);
      if(pc && pc.type === 'k' && pc.color === turn) squares[sq].classList.add('check');
    }
  }

  const files = ['a','b','c','d','e','f','g','h'];
  const ranks = [8,7,6,5,4,3,2,1];
  const fOrder = humanColor === 'w' ? files : files.slice().reverse();
  const rOrder = humanColor === 'w' ? ranks : ranks.slice().reverse();

  fOrder.forEach(f=>{
    const el = squares[f + rOrder[rOrder.length - 1]];
    if(!el) return;
    const s = document.createElement('span');
    s.className = 'coord f'; s.textContent = f; el.appendChild(s);
  });
  rOrder.forEach(r=>{
    const el = squares[fOrder[0] + r];
    if(!el) return;
    const s = document.createElement('span');
    s.className = 'coord r'; s.textContent = r; el.appendChild(s);
  });

  renderMoves();
}

function renderMoves(){
  const h = game.history();
  const box = document.getElementById('moves');
  if(!h.length){ box.textContent = 'Sin jugadas todavía.'; return; }
  let out = '';
  for(let i=0;i<h.length;i+=2){
    out += (i/2+1) + '. ' + h[i] + (h[i+1] ? ' ' + h[i+1] : '') + '  ';
  }
  box.textContent = out.trim();
  box.scrollTop = box.scrollHeight;
}

/* ---------------- Estado ---------------- */
function updateStatus(){
  const st = document.getElementById('status');

  if(game.in_checkmate()){
    const winner = game.turn() === 'w' ? 'negras' : 'blancas';
    const mine = humanColor === 'w' ? 'blancas' : 'negras';
    st.innerHTML = winner === mine
      ? '<b>Jaque mate. Ganaste.</b>'
      : '<b>Jaque mate. Perdiste.</b>';
    return;
  }
  if(game.in_draw()){
    let why = 'tablas';
    if(game.in_stalemate()) why = 'tablas por ahogado';
    else if(game.insufficient_material()) why = 'tablas por material insuficiente';
    else if(game.in_threefold_repetition()) why = 'tablas por repetición';
    st.innerHTML = '<b>Tablas</b> (' + why + ').';
    return;
  }
  if(thinking){ st.textContent = 'Pensando…'; return; }
  if(game.turn() === humanColor){
    st.innerHTML = game.in_check() ? '<b>Jaque.</b> Tu turno.' : 'Tu turno.';
  } else {
    st.textContent = 'Turno del bot.';
  }
}

/* ---------------- Interacción ---------------- */
function onSquare(sq){
  if(thinking) return;
  if(game.game_over()) return;
  if(game.turn() !== humanColor) return;

  if(selected){
    const target = legalForSel.find(m => m.to === sq);
    if(target){
      if(target.flags.indexOf('p') >= 0){
        askPromotion(selected, sq);
      } else {
        playHuman(selected, sq, 'q');
      }
      return;
    }
    if(sq === selected){ selected = null; legalForSel = []; render(); return; }
  }

  const pc = game.get(sq);
  if(pc && pc.color === humanColor){
    selected = sq;
    legalForSel = game.moves({square: sq, verbose: true});
  } else {
    selected = null; legalForSel = [];
  }
  render();
}

function askPromotion(from, to){
  pendingPromo = {from, to};
  document.getElementById('promo').classList.add('on');
}

document.getElementById('promo').addEventListener('click', e=>{
  const p = e.target.dataset.p;
  if(!p || !pendingPromo) return;
  document.getElementById('promo').classList.remove('on');
  const from = pendingPromo.from;
  const to = pendingPromo.to;
  pendingPromo = null;
  playHuman(from, to, p);
});

function playHuman(from, to, promo){
  const mv = game.move({from: from, to: to, promotion: promo});
  if(!mv) return;
  selected = null; legalForSel = [];
  lastMove = {from: mv.from, to: mv.to};
  render(); updateStatus();
  if(!game.game_over()) setTimeout(botTurn, 120);
}

/* ---------------- Motor ---------------- */
function setEngineTag(txt){ document.getElementById('engineTag').textContent = txt; }

function makeWorker(url){
  const blob = new Blob(["importScripts('" + url + "');"], {type:'application/javascript'});
  return new Worker(URL.createObjectURL(blob));
}

function loadEngine(){
  return new Promise(resolve=>{
    let i = 0;

    const tryNext = ()=>{
      if(i >= ENGINE_URLS.length) return resolve(null);
      const url = ENGINE_URLS[i++];

      let w;
      try { w = makeWorker(url); } catch(e){ return tryNext(); }

      let done = false;
      const fail = ()=>{
        if(done) return;
        done = true; clearTimeout(timer);
        try { w.terminate(); } catch(e){}
        tryNext();
      };

      const timer = setTimeout(fail, 15000);
      w.onerror = fail;
      w.onmessage = ev=>{
        const line = typeof ev.data === 'string' ? ev.data : '';
        if(!done && line.indexOf('uciok') >= 0){
          done = true; clearTimeout(timer);
          w.onmessage = null;
          resolve(w);
        }
      };
      w.postMessage('uci');
    };

    tryNext();
  });
}

function skillFor(e){
  if(e <= 400) return 0;
  if(e <= 700) return 2;
  if(e <= 1000) return 5;
  if(e <= 1300) return 8;
  if(e <= 1600) return 12;
  if(e <= 1900) return 16;
  return 20;
}

function engineMove(fen, e){
  return new Promise(resolve=>{
    if(!engine) return resolve(null);

    const capped = Math.max(1320, Math.min(3190, e));
    let settled = false;

    const finish = bm=>{
      if(settled) return;
      settled = true;
      engine.removeEventListener('message', handler);
      clearTimeout(timer);
      resolve(bm);
    };

    const handler = ev=>{
      const line = typeof ev.data === 'string' ? ev.data : '';
      if(line.indexOf('bestmove') === 0){
        const bm = line.split(/\s+/)[1];
        finish(bm && bm !== '(none)' && bm !== '0000' ? bm : null);
      }
    };

    const timer = setTimeout(()=>finish(null), 12000);

    engine.addEventListener('message', handler);
    engine.postMessage('setoption name UCI_LimitStrength value true');
    engine.postMessage('setoption name UCI_Elo value ' + capped);
    engine.postMessage('setoption name Skill Level value ' + skillFor(e));
    engine.postMessage('position fen ' + fen);
    engine.postMessage('go movetime ' + (e < 1000 ? 250 : 700));
  });
}

function fallbackMove(g, e){
  const moves = g.moves({verbose: true});
  if(!moves.length) return null;
  const noise = e < 600 ? 420 : e < 1100 ? 240 : e < 1600 ? 110 : 40;
  const scored = moves.map(m=>{
    let sc = 0;
    if(m.captured) sc += VAL[m.captured];
    if(m.promotion) sc += VAL[m.promotion];
    if(m.flags.indexOf('e') >= 0) sc += 100;
    if(m.san.indexOf('#') >= 0) sc += 10000;
    if(m.san.indexOf('+') >= 0) sc += 60;
    return {m: m, sc: sc + Math.random() * noise};
  }).sort((a,b)=>b.sc - a.sc);
  return scored[0].m;
}

function botTurn(){
  if(game.game_over() || game.turn() === humanColor) return;
  thinking = true; updateStatus();

  const fen = game.fen();
  const ask = engine ? engineMove(fen, elo) : Promise.resolve(null);

  ask.then(bm=>{
    let mv = null;

    if(bm && elo < 1320){
      const blunder = ((1320 - elo) / 1320) * 0.55;
      if(Math.random() < blunder){
        const ms = game.moves({verbose: true});
        if(ms.length) mv = ms[Math.floor(Math.random() * ms.length)];
      }
    }

    if(!mv && bm){
      mv = game.move({
        from: bm.slice(0,2),
        to: bm.slice(2,4),
        promotion: bm[4] || 'q'
      });
    }

    if(!mv){
      const fb = fallbackMove(game, elo);
      if(fb) mv = game.move({from: fb.from, to: fb.to, promotion: fb.promotion || 'q'});
    }

    thinking = false;
    if(mv) lastMove = {from: mv.from, to: mv.to};
    render(); updateStatus();
  });
}

/* ---------------- Controles ---------------- */
const eloSel = document.getElementById('eloSel');
for(let e = 100; e <= 2000; e += 100){
  const o = document.createElement('option');
  o.value = e;
  o.textContent = 'ELO ' + e;
  if(e === 800) o.selected = true;
  eloSel.appendChild(o);
}
eloSel.addEventListener('change', ()=>{
  elo = parseInt(eloSel.value, 10);
  updateStatus();
});

document.getElementById('sideSel').addEventListener('change', e=>{
  humanColor = e.target.value;
  newGame();
});

document.getElementById('newGame').addEventListener('click', newGame);

document.getElementById('undoBtn').addEventListener('click', ()=>{
  if(thinking) return;
  game.undo();
  if(game.turn() !== humanColor) game.undo();
  selected = null; legalForSel = []; lastMove = null;
  render(); updateStatus();
});

function newGame(){
  game = new Chess();
  selected = null; legalForSel = []; lastMove = null; thinking = false;
  buildBoard(); render(); updateStatus();
  if(humanColor === 'b') setTimeout(botTurn, 300);
}

/* ---------------- Arranque ---------------- */
buildBoard();
render();
updateStatus();
setEngineTag('Conectando con Stockfish…');

loadEngine().then(w=>{
  if(w){
    engine = w;
    setEngineTag('Stockfish activo · niveles de 100 a 2000');
  } else {
    setEngineTag('Stockfish no cargó · usando motor de respaldo (ELO aproximado)');
  }
  updateStatus();
  if(humanColor === 'b' && !game.history().length) setTimeout(botTurn, 300);
});
