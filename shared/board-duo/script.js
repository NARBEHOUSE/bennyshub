'use strict';
// Each entry page fixes the game before any settings are read. The old combined
// key is a read-only migration source. Never write it from either launcher.
const game = document.documentElement.dataset.game;
const chess = game === 'chess';
const title = chess ? 'Chess' : 'Checkers';
const storeName = 'bennys-' + game + '-settings-v1';
const vm = NarbeVoiceManager, sm = NarbeScanManager;
const quality = NarbeGraphics.openGame(game);
const $ = id => document.getElementById(id);
const host = $('main-content');
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
const themes = ['Default', 'Ocean', 'Midnight', 'Forest', 'Sunset', 'Lavender', 'Classic Wood'];
const highlightColors = [
    'Yellow', 'Cyan', 'Lime', 'Magenta', 'Red', 'Orange', 'Gold', 'DeepSkyBlue', 'SpringGreen', 'Violet'
];

const playerColors = [
    { name: 'Red', hex: '#d32f2f' },
    { name: 'Black', hex: '#212121' },
    { name: 'White', hex: '#f5f5f5' },
    { name: 'Blue', hex: '#1976d2' },
    { name: 'Green', hex: '#388e3c' },
    { name: 'Purple', hex: '#7b1fa2' },
    { name: 'Orange', hex: '#f57c00' }
];
const state = {
    gameType: game, mode: 'menu', gameMode: 'single', menuState: 'main',
    turn: 1, board: [], selectedPiece: null, availableMoves: [], humanSide: 1, computerSide: -1,
    moves: 0, lastMove: null, captures: [0,0], jumping: false
};
let chessGame = null, cpuTimer, settingsFrom = 'main', storageFailed = false;
const settings = {
    themeIndex: 0, sound: true, p1ColorIndex: 0, p2ColorIndex: 1,
    highlightColorIndex: 0, highlightStyle:'outline', locationTTS: true,
    experience:'immersive', motion: 'system', contrast: false, coordinates: true
};
function loadSettings() {
    try {
        const current = localStorage.getItem(storeName);
        const raw = JSON.parse(current ?? localStorage.getItem('bennys_checkers_settings') ?? '{}') || {};
        for (const key of ['sound','locationTTS','contrast','coordinates']) {
            if (typeof raw[key] === 'boolean') settings[key] = raw[key];
        }
        for (const [key, choices] of Object.entries({
            p1ColorIndex:playerColors, p2ColorIndex:playerColors, themeIndex:themes, highlightColorIndex:highlightColors
        })) {
            if (Number.isInteger(raw[key]) && choices[raw[key]]) settings[key] = raw[key];
        }
        if (settings.p1ColorIndex === settings.p2ColorIndex) settings.p2ColorIndex = (settings.p1ColorIndex + 1) % playerColors.length;
        if (raw.highlightStyle === 'full') settings.highlightStyle = 'full';
        // Missing preferences open in 3D. Respect a saved 2D choice on every launch.
        if (['classic','immersive'].includes(raw.experience)) settings.experience = raw.experience;
        if (current && ['on','off'].includes(raw.motion)) settings.motion = raw.motion;
        if (!current) saveSettings();
    } catch { storageFailed = true; }
}
function saveSettings() {
    try { localStorage.setItem(storeName, JSON.stringify(settings)); storageFailed = false; }
    catch { storageFailed = true; }
}
function reduceMotion() { return settings.motion === 'on' || (settings.motion === 'system' && systemMotion.matches); }
function applySettings() {
    const root = document.documentElement;
    root.dataset.theme = String(settings.themeIndex);
    root.classList.toggle('contrast', settings.contrast);
    root.classList.toggle('still', reduceMotion());
    root.classList.toggle('fill', settings.highlightStyle === 'full');
    root.style.setProperty('--scan', highlightColors[settings.highlightColorIndex]);
    root.style.setProperty('--p1', playerColors[settings.p1ColorIndex].hex);
    root.style.setProperty('--p2', playerColors[settings.p2ColorIndex].hex);
}
// --- Sounds ---
let audioCtx = null;
function getAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(()=>{});
    return audioCtx;
}

// Ensure unlock on first touch
window.addEventListener('touchstart', () => { getAudioCtx(); }, { once: true, passive: true });
window.addEventListener('click', () => { getAudioCtx(); }, { once: true });

// A short contact impulse excites both the board and the piece.
// All noise and take variation are local to the sound. They never advance the
// random sequence used for choosing an opponent or making the computer's move.
function woodImpact(samples, rate, chessPiece, capture, take) {
    let seed = (take + 1) * 11291 + (capture ? 907 : 0) + (chessPiece ? 17 : 0);
    function random() {
        seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
        return seed / 4294967296;
    }
    function tap(offset, power, pitch) {
        const start = Math.round(offset * rate);
        const end = Math.min(samples.length, start + Math.floor(.145 * rate));
        const force = new Float32Array(end - start);
        // Initial hard edge contact, a second contact as the base seats, then
        // a very light rebound. The grains in each contact are irregular.
        for (const [delay,level] of [[0,1],[.004+random()*.006,.48],[.014+random()*.011,.17]]) {
            const head = Math.round(delay * rate);
            let grain = 0;
            for (let n=0;n<rate*.008;n++) {
                const ms = 1000*n/rate;
                grain = .68*grain + random()-.5;
                const strike = ms < .17 ? Math.sin(ms*Math.PI/.17) : 0;
                force[head+n] += level*(strike + grain*Math.exp(-ms*.5)*1.05);
            }
        }
        // Inharmonic modes in Hz, decay time in milliseconds, relative level.
        // The board stays the same size. A flatter checker has brighter modes.
        const board = [[187,16,.52],[245,17,.55],[358,12,.66],[463,14,.76],[580,11,.58],[702,9,.55],[840,12,.64]];
        const piece = [[930,8,.57],[1243,9,.64],[1582,6,.72],[1849,7,.78],[2267,5,.9],[2842,6,.7],[3540,5,.8],[4280,5,.58],[5438,3,.66],[6393,2,.5]];
        for (const [hz,decay,level] of board.concat(piece)) {
            const ratio = hz < 900 ? .90 : pitch * (chessPiece ? .84 : 1.07);
            const a = Math.exp(-860 / (rate * decay));
            const step = 2*Math.PI*hz*ratio*(.95+.1*random()) / rate;
            const b = 2*a*Math.cos(step);
            const gain = power*level*(.6+.8*random())*Math.sin(step);
            let y1=0,y2=0;
            for (let n=0; n<force.length; n++) {
                const y = force[n]*gain + b*y1 - a*a*y2;
                samples[start+n] += y;
                y2=y1; y1=y;
            }
        }
    }
    if (capture) tap(0,.75,1.16);
    tap(capture ? .061 + .011*random() : 0,1,.96+.08*random());
    // A few quiet reflections from the table and nearby surfaces.
    for (const [delay,energy] of [[.007,.17],[.012,-.14],[.019,.105],[.029,.092],[.043,-.073],[.057,.052]]) {
        const gap = Math.floor(rate*(delay+.003*random()));
        let last = 0;
        for (let n=gap;n<samples.length;n++) {
            last = .56*last + .44*samples[n-gap];
            samples[n] += last*energy;
        }
    }
    let peak = 0, energy = 0;
    const fade = Math.round(.012*rate);
    for (let i=0;i<samples.length;i++) {
        samples[i] *= Math.min(1,i/(rate*.00028),(samples.length-1-i)/fade);
        peak = Math.max(peak,Math.abs(samples[i]));
        energy += samples[i]*samples[i];
    }
    // Keep each placement under the spoken turn cue, with ample headroom.
    const level = (capture ? .020 : .017) * (.96+.08*random());
    const gain = Math.min(.19/Math.max(.001,peak),level/Math.sqrt(energy/samples.length));
    for (let i=0;i<samples.length;i++) samples[i] *= gain;
}

const taps = new Map();
let tapIndex = 0;
function placePieceSound(ctx, capture) {
    const take = tapIndex++ % 5;
    const key = take + (capture ? 5 : 0);
    if (!taps.has(key)) {
        const rate = 48000;
        const buffer = ctx.createBuffer(1, Math.round(.22*rate), rate);
        woodImpact(buffer.getChannelData(0), rate, chess, capture, take);
        taps.set(key,buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = taps.get(key);
    source.connect(ctx.destination);
    source.onended = () => source.disconnect();
    source.start();
}

function playSound(type) {
    if (!settings.sound) return;

    const ctx = getAudioCtx();
    if (type === 'move' || type === 'capture') {
        placePieceSound(ctx,type === 'capture');
        return;
    }
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    if (type === 'scan') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.05);
    } else if (type === 'select') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gainNode.gain.setValueAtTime(0.063, ctx.currentTime); // under the TTS voice (2026-12-08): was 0.1
        osc.start();
        osc.stop(ctx.currentTime + 0.1);
    }
}


const scanner = boardScanner(item => item.action(), showFocus);
function speak(text) { return scanner.speak(text); }
function callForHelp() {
    const message = 'I need help, please! I need help, please!';
    const ticket = NarbeCommunicationSpeech.help(() => vm.speak(message,{force:true}), message);
    NarbeChoiceScanAdapter.holdForSpeech(ticket, message);
}
function exitGame() {
    clearTimeout(cpuTimer);
    speak('Exiting to Hub.');
    if (window.parent !== window) window.parent.postMessage({ action:'focusBackButton' }, '*');
    else location.assign('/bennyshub/');
}
const onOff = value => value ? 'On' : 'Off';
const modeName = () => settings.experience === 'classic' ? 'Classic 2D' : 'Immersive 3D';
function changeColor(key, other) {
    do { settings[key] = (settings[key] + 1) % playerColors.length; }
    while (settings[key] === settings[other]);
}
function settingsItems() {
    const setting = (id, name, value, update, swatch) => ({
        id, name, value, swatch, label: name + '. ' + value,
        action() {
            update(); saveSettings(); applySettings();
            renderSettings();
            speak(settingsItems().find(row => row.id === id).label);
        }
    });
    const toggle = (key, label) => setting(key, label, onOff(settings[key]), () => { settings[key] = !settings[key]; });
    return [
        setting('tts','Text to Speech',onOff(vm.getSettings().ttsEnabled), () => vm.toggleTTS()),
        setting('voice','Voice', vm.getVoiceDisplayName(vm.getCurrentVoice()) || 'Default', () => vm.cycleVoice()),
        setting('experience','Experience',modeName(), () => {
            settings.experience = settings.experience === 'classic' ? 'immersive' : 'classic';
        }),
        setting('motion','Reduce motion',settings.motion === 'system' ? 'Use device' : onOff(reduceMotion()), () => {
            settings.motion = {system:'on',on:'off',off:'system'}[settings.motion];
        }),
        toggle('contrast','High contrast'),
        setting('theme','Theme',themes[settings.themeIndex], () => settings.themeIndex = (settings.themeIndex+1)%themes.length),
        toggle('coordinates','Board coordinates'),
        toggle('locationTTS','Speak coordinates'),
        setting('highlight','Highlight',settings.highlightStyle === 'outline' ? 'Outline' : 'Full cell', () => {
            settings.highlightStyle = settings.highlightStyle === 'outline' ? 'full' : 'outline';
        }),
        setting('color','Highlight color', highlightColors[settings.highlightColorIndex], () => {
            settings.highlightColorIndex = (settings.highlightColorIndex + 1) % highlightColors.length;
        },highlightColors[settings.highlightColorIndex]),
        ...(chess ? [] : ['p1ColorIndex','p2ColorIndex'].map((key,i,keys) => setting(key, 'Player '+ (i+1)+' color',
            playerColors[settings[key]].name, () => changeColor(key, keys[1-i]),playerColors[settings[key]].hex))),
        setting('auto','Auto Scan',sm.getSettings().autoScan ? 'On · One switch' : 'Off · Two switches', () => sm.toggleAutoScan()),
        setting('speed','Scan speed',sm.getScanInterval()/1000+(sm.getScanInterval() === 1000 ? ' second' : ' seconds'), () => sm.cycleScanSpeed()),
        toggle('sound','Sound effects'),
        setting('quality','Graphics quality',quality.label().replace(/^Graphics quality: /,''), () => quality.cycle()),
        button('back','Back', () => showMenu(settingsFrom,'settings'))
    ];
}
function button(id, label, action) { return {id, label, action}; }
function buttons(container, choices, restore = null) {
    container.replaceChildren();
    for (const item of choices) {
        const el = document.createElement('button');
        el.type = 'button';
        el.dataset.id = item.id;
        el.className = 'menu-button';
        el.setAttribute('aria-label', item.label);
        if (item.name) {
            const label = document.createElement('span'), value = document.createElement('b');
            label.textContent = item.name;
            value.textContent = item.value;
            if (item.swatch) value.style.setProperty('--swatch',item.swatch);
            el.append(label, value);
        } else {
            el.innerHTML = icon(item.id);
            el.append(item.label);
        }
        item.element = el;
        el.addEventListener('click', () => scanner.click(item.id));
        const act = item.action;
        item.action = () => { if (item.id !== 'help') playSound('select'); act(); };
        container.appendChild(el);
    }
    scanner.sync('menu:'+state.menuState, choices, restore);
}
function renderSettings() {
    if (state.menuState !== 'settings' || !$('options')) return;
    buttons($('options'),settingsItems());
    $('note').textContent = storageFailed ? 'Settings apply during this session only.' : 'Choose a setting to change it.';
}
function showMenu(name = 'main', restore = null, result = '') {
    clearTimeout(cpuTimer);
    if (name === 'settings') settingsFrom = state.menuState;
    state.menuState = name;
    state.mode = name === 'pause' || name === 'settings' && settingsFrom === 'pause' ? 'pause' : name === 'result' ? 'gameover' : 'menu';
    if (name === 'main') {
        document.body.dataset.screen = 'home';
        host.innerHTML = '<section class="home"><div class="cover"><h1><small>Benny’s</small>' + title + '</h1>' +
            coverArt(chess) + '</div><div class="play-list" id="options"></div></section>';
        const choices = [
            button('single','Single Player', () => startGame('single')),
            button('two','Two Players', () => startGame('two')),
            button('how','How to Play', () => showMenu('how')),
            button('settings','Settings', () => showMenu('settings'))
        ];
        buttons($('options'), choices.concat(button('exit','Exit Game',exitGame)), restore);
        speak('Benny’s '+title+'.');
        return;
    }
    const heading = {settings:'Settings',pause:'Paused',how:'How to Play',result}[name];
    document.body.dataset.screen = name;
    host.innerHTML = '<section class="panel '+name+'"><small>Benny’s '+title+'</small><h1></h1><div id="note"></div><div id="options"></div></section>';
    host.querySelector('h1').textContent = heading;
    const say = [heading];
    if (name === 'settings') renderSettings();
    if (name === 'how') {
        const instructions = [
            chess ? 'Protect your king. Trap the other king to win. In single player, your side is chosen at random.' :
                'Move diagonally on dark squares. Jump when you can. Reach the far edge to become a king and move both ways.',
            sm.getSettings().autoScan ? 'Wait for the highlight. Press Enter to choose.' : 'Press Space to scan and Enter to choose.',
            'Choose a piece, then its destination. To go back, choose the same piece again. Pause follows your pieces.'
        ];
        for (const text of instructions) { const p = document.createElement('p'); p.textContent = text; $('note').append(p); }
        say.push(...instructions);
        buttons($('options'), [button('back','Back', () => showMenu('main','how'))]);
    }
    if (name === 'pause' || name === 'result') {
        const pause = name === 'pause';
        buttons($('options'), [
            ...(pause ? [button('resume','Continue', () => showBoard('Resuming game.'))] : []),
            button('restart',pause ? 'Restart' : 'Play Again', () => startGame(state.gameMode)),
            ...(pause ? [button('settings','Settings', () => showMenu('settings')), button('help','I Need Help',callForHelp)] : []),
            button('home','Main Menu', () => showMenu()),
            button('exit','Exit Game',exitGame)
        ], restore);
    }
    speak(say.join('. '));
}

// Board rules retain the original move generator, mandatory captures, kings,
// computer search depth and side assignments. Drawing never advances a turn.
function initBoard() {
    if (state.gameType === 'chess') {
        if (!chessGame) chessGame = new ChessGame();
        else chessGame.reset();
    } else {
        // Checkers Initialization
        state.board = Array(8).fill(null).map(() => Array(8).fill(0));
        for(let r=0; r<8; r++) {
            for(let c=0; c<8; c++) {
                if ((r+c)%2 !== 0) {
                    if (r < 3) state.board[r][c] = -1; // P2
                    else if (r > 4) state.board[r][c] = 1; // P1
                }
            }
        }
    }
}
function getChessPieceName(type) {
    const names = {k:'King', q:'Queen', r:'Rook', b:'Bishop', n:'Knight', p:'Pawn'};
    return names[type] || 'Piece';
}

function getPiecesWithMoves(playerSign) {
    // Checkers Only Helper
    const pieces = [];
    for(let r=0; r<8; r++) {
        for(let c=0; c<8; c++) {
            const val = state.board[r][c];
            if (val !== 0 && Math.sign(val) === Math.sign(playerSign)) {
                if (getMovesForPiece(r, c).length > 0) {
                    pieces.push({r, c});
                }
            }
        }
    }
    pieces.forEach(p => {
        const moves = getMovesForPiece(p.r, p.c);
        if (moves.some(m => m.isJump)) p.hasJump = true;
    });

    const hasAnyJump = pieces.some(p => p.hasJump);
    if (hasAnyJump) {
        return pieces.filter(p => p.hasJump);
    }
    return pieces;
}

function getMovesForPiece(r, c) {
    const moves = [];
    const piece = state.board[r][c];
    const isKing = Math.abs(piece) === 2;

    const directions = [];
    // Regular moves
    if (isKing || Math.sign(piece) === 1) { // Up
        directions.push([-1, -1], [-1, 1]);
    }
    if (isKing || Math.sign(piece) === -1) { // Down
        directions.push([1, -1], [1, 1]);
    }

    // Check simple slides
    directions.forEach(d => {
        const nr = r + d[0];
        const nc = c + d[1];
        if (isValidPos(nr, nc) && state.board[nr][nc] === 0) {
            moves.push({r: nr, c: nc, isJump: false});
        }
    });

    // Check jumps
    directions.forEach(d => {
        const nr = r + d[0];
        const nc = c + d[1];
        const nnr = r + d[0] * 2;
        const nnc = c + d[1] * 2;

        if (isValidPos(nr, nc) && isValidPos(nnr, nnc)) {
            const mid = state.board[nr][nc];
            // If mid piece is opponent
            if (mid !== 0 && Math.sign(mid) !== Math.sign(piece)) {
                if (state.board[nnr][nnc] === 0) {
                    moves.push({
                        r: nnr,
                        c: nnc,
                        isJump: true,
                        captured: {r: nr, c: nc}
                    });
                }
            }
        }
    });

    // Filter non-jumps if jumps exist for THIS piece (standard rule is per turn, but usually if a piece can jump it must... )
    // We handled global forced jumps in getPiecesWithMoves.
    // If this piece has jumps, it can ONLY jump.
    const hasJump = moves.some(m => m.isJump);
    if (hasJump) return moves.filter(m => m.isJump);

    return moves;
}

function isValidPos(r, c) {
    return r >= 0 && r < 8 && c >= 0 && c < 8;
}
function startGame(mode) {
    clearTimeout(cpuTimer);
    const humanSide = chess && mode === 'single' && Math.random() >= 0.5 ? -1 : 1;
    Object.assign(state, {
        gameMode:mode, turn:1, selectedPiece:null, availableMoves:[], humanSide, computerSide:-humanSide,
        moves:0, lastMove:null, captures:[0,0], jumping:false
    });
    initBoard();
    showBoard(chess && mode === 'single' ? 'You are '+sideName(humanSide)+'.' : 'Game started.');
}
function cpuTurn() { return state.gameMode === 'single' && state.turn === state.computerSide; }
function sideName(side) { return chess ? side === 1 ? 'White' : 'Black' : side === 1 ? 'Player 1' : 'Player 2'; }
function who(side) {
    return state.gameMode === 'single' ? (side === state.computerSide ? 'Computer' : 'You') : sideName(side);
}
function square({r,c}) { return 'ABCDEFGH'[c]+(8-r); }
function same(a,b) { return !!a && !!b && a.r === b.r && a.c === b.c; }
function pieceAt(r,c) {
    if (chess) {
        const p = chessGame.getPiece(r,c);
        return p && {kind:p.type, side:p.color === 'w' ? 1 : -1};
    }
    const p = state.board[r][c];
    return p && {kind:Math.abs(p) === 2 ? 'crown':'disc', side:Math.sign(p)};
}
function pieceName(p) { return chess ? getChessPieceName(p.kind) : p.kind === 'crown' ? 'King' : 'Checker'; }
function getMovers() {
    if (!chess) return getPiecesWithMoves(state.turn);
    const movers = new Map();
    for (const {from} of chessGame.getAllMoves(chessGame.turn)) movers.set(square(from),from);
    return [...movers.values()];
}
function movesAt(p) {
    return chess ? chessGame.getValidMoves(p.r,p.c).map(m => ({...m.to,moveData:m})) : getMovesForPiece(p.r,p.c);
}
function choose(p) {
    state.selectedPiece = {r:p.r,c:p.c};
    state.availableMoves = movesAt(p);
    playSound('select');
    paintBoard();
    const n = state.availableMoves.length;
    speak('Selected '+pieceName(pieceAt(p.r,p.c))+(settings.locationTTS ? ' at '+square(p) : '')+'. '+n+(n===1?' move.':' moves.'));
}
function cancelChoice() {
    const restore = 'piece:'+square(state.selectedPiece);
    state.selectedPiece = null;
    state.availableMoves = [];
    paintBoard({restore});
    speak('Selection cancelled.');
}
function chooseCell(p, movers) {
    if (state.mode !== 'game' || cpuTurn()) return;
    if (same(p,state.selectedPiece)) {
        if (!state.jumping) cancelChoice();
        return;
    }
    const move = state.availableMoves.find(m => same(m,p));
    if (move) return executeMove(move);
    if (state.jumping) return;
    // Preserve the existing castling shortcut of choosing the rook after the king.
    if (chess && state.selectedPiece && [0,7].includes(p.c)) {
        const castle = state.availableMoves.find(m => m.moveData.isCastle && p.r === m.r && m.c === (p.c ? 6 : 2));
        if (castle) return executeMove(castle);
    }
    if (movers.some(m => same(m,p))) choose(p);
    else if (!chess && movers.some(m => m.hasJump)) speak('Jump required.');
}
function scheduleComputer() {
    clearTimeout(cpuTimer);
    if (!cpuTurn()) return;
    cpuTimer = setTimeout(() => {
        if (state.mode !== 'game' || !cpuTurn()) return;
        if (chess) {
            const best = chessGame.getBestMove(state.turn === 1 ? 'w':'b',3);
            if (best) executeMove({...best.to,moveData:best});
        } else {
            const pick = list => list[Math.floor(Math.random()*list.length)];
            const from = state.jumping ? state.selectedPiece : pick(getMovers());
            if (!from) return;
            state.selectedPiece = from;
            executeMove(pick(movesAt(from)));
        }
    },state.jumping ? 500 : 1000);
}
function executeMove(move) {
    const data = move.moveData;
    const from = chess ? data.from : state.selectedPiece;
    const capture = !!(chess ? data.captured : move.isJump);
    let promotion = false;
    if (chess) {
        chessGame.makeMove(data);
        promotion = !!data.promotion;
    } else {
        const p = state.board[from.r][from.c];
        state.board[from.r][from.c] = 0;
        if (move.isJump) state.board[move.captured.r][move.captured.c] = 0;
        promotion = Math.abs(p) === 1 && move.r === (p === 1 ? 0 : 7);
        state.board[move.r][move.c] = promotion ? 2*p : p;
    }
    state.moves++;
    state.lastMove = {from, to:{r:move.r,c:move.c},capture};
    if (capture) state.captures[state.turn === 1 ? 0 : 1]++;
    // Taking a piece or adding a crown makes a second contact with the board.
    playSound(capture || promotion ? 'capture' : 'move');
    const action = data?.isCastle ? 'Castling.' : data?.isEnPassant ? 'En passant.' :
        promotion ? chess ? 'Promoted to '+getChessPieceName(data.promotion)+'.' : 'King me!' : capture ? 'Capture.' : '';
    const tell = action + (settings.locationTTS ? ' '+square(from)+' to '+square(move)+'. ' : ' ');
    state.jumping = !!(move.isJump && !promotion && movesAt(move).some(m => m.isJump));
    if (state.jumping) {
        state.selectedPiece = state.lastMove.to;
        state.availableMoves = movesAt(move);
    } else {
        state.selectedPiece = null;
        state.availableMoves = [];
        state.turn *= -1;
    }
    const result = outcome();
    paintBoard({animate:true});
    if (result) {
        scanner.sync(null);
        state.mode = 'ending';
        $('turn').textContent = result;
        $('pause-button-icon').disabled = true;
        cpuTimer = setTimeout(() => showMenu('result',null,result),500);
    } else {
        speak(tell+turnLabel());
        scheduleComputer();
    }
}
function outcome() {
    if (chess) {
        if (getMovers().length) return '';
        if (!chessGame.isInCheck(chessGame.turn)) return 'Stalemate · Draw';
    }
    const winner = chess ? -state.turn : !getPiecesWithMoves(1).length ? -1 : !getPiecesWithMoves(-1).length ? 1 : 0;
    if (!winner) return '';
    const player = who(winner);
    return player + (player === 'You' ? ' win' : ' wins') + (chess ? ' by checkmate!' : '!');
}
function turnLabel() {
    const turn = who(state.turn);
    const suffix = state.jumping ? 'Jump again.' : chess && chessGame.isInCheck(chessGame.turn) ? 'Check!' : '';
    return (turn === 'You' ? 'Your turn' : turn+'’s turn') + (suffix ? '. '+suffix : '');
}
function showBoard(message) {
    state.mode = 'game'; state.menuState = '';
    document.body.dataset.screen = 'game';
    host.innerHTML = '<section class="table"><div class="players"><h1><small>Benny’s</small>'+title+'</h1>'+
        '<div id="players"></div></div><div class="board-frame" id="game-board-container"><div id="checkers-board"></div></div>'+
        '<div class="info"><small id="view"></small><h2 id="turn"></h2><div id="focus"></div>'+
        '<div id="last"></div><button id="pause-button-icon">'+icon('pause')+'Pause</button></div></section>';
    $('pause-button-icon').onclick = () => showMenu('pause');
    paintBoard();
    speak(message+' '+turnLabel());
    scheduleComputer();
}
function showFocus(item) {
    const el = $('focus');
    if (!el) return;
    el.textContent = item?.hint || item?.label || (cpuTurn() ? 'Thinking…' : state.jumping ? 'Jump again' :
        state.selectedPiece ? 'Choose a move' : !chess && state.movers?.some(p => p.hasJump) ? 'Jump required' : 'Choose a piece');
}
function scanChoices(board, movers, restoreId) {
    const list = [];
    function cellItem(id,p,label,action,short) {
        list.push({id, element:$('cell-'+p.r+'-'+p.c),label:settings.locationTTS ? label : short,hint:label,action});
    }
    if (!cpuTurn()) {
        if (state.selectedPiece) {
            for (const move of state.availableMoves) {
                const data = move.moveData;
                const promote = data?.promotion ? ' · '+getChessPieceName(data.promotion) : '';
                const verb = data?.isCastle ? 'Castle' : data?.captured ? 'Capture' : move.isJump ? 'Jump to' : 'Move to';
                cellItem('move:'+square(move)+promote,move,verb+' '+square(move)+promote,() => executeMove(move),verb+promote);
            }
            if (!state.jumping) cellItem('cancel',state.selectedPiece,'Choose another piece',cancelChoice,'Choose another piece');
        } else {
            for (const p of movers) {
                const name = pieceName(pieceAt(p.r,p.c));
                cellItem('piece:'+square(p),p,name+' at '+square(p),() => choose(p),name);
            }
        }
    }
    if (!state.selectedPiece || state.jumping) {
        list.push({id:'pause',element:$('pause-button-icon'),label:'Pause',action:() => showMenu('pause')});
    }
    const context = 'turn:'+state.moves+':'+(state.selectedPiece ? square(state.selectedPiece):'pieces');
    scanner.sync(context,list,restoreId);
}
function paintBoard({restore=null,animate=false}={}) {
    const board = $('checkers-board');
    const immersive = settings.experience === 'immersive';
    const frame = $('game-board-container');
    frame.classList.toggle('immersive',immersive);
    $('view').textContent = modeName();
    $('turn').textContent = turnLabel();
    $('players').innerHTML = [-state.humanSide,state.humanSide].map(side => {
        const count = state.captures[side === 1 ? 0 : 1];
        return '<div class="player '+(side === state.turn ? 'active':'')+'">'+
            pieceSVG(chess?'k':'disc',side)+'<div><strong>'+who(side)+'</strong><span>'+
            (chess && state.gameMode === 'single' ? sideName(side)+' · ':'')+count+' captured</span></div></div>';
    }).join('');
    const last = state.lastMove;
    $('last').innerHTML = last ? '<small>Last move</small><strong>'+square(last.from)+(last.capture?' × ':' → ')+square(last.to)+'</strong>' : '';
    const movers = state.movers = getMovers();
    const flip = n => state.humanSide === -1 ? 7-n : n;
    const pieces = [];
    board.replaceChildren();
    board.className = settings.coordinates ? 'coordinates' : '';
    for (let y=0;y<8;y++) for (let x=0;x<8;x++) {
        const r = flip(y), c = flip(x), p = {r,c}, unit = pieceAt(r,c);
        const cell = document.createElement('button');
        cell.className = 'cell '+((x+y)%2 ? 'dark':'light');
        cell.id = 'cell-'+r+'-'+c;
        cell.tabIndex = -1;
        cell.setAttribute('aria-label',square(p)+(unit ? ', '+sideName(unit.side)+' '+pieceName(unit) : ', empty'));
        if (x === 0) cell.dataset.rank = 8-r;
        if (y === 7) cell.dataset.file = 'ABCDEFGH'[c];
        if (last && (same(last.from,p) || same(last.to,p))) cell.classList.add('recent');
        if (unit) {
            pieces.push({...unit,x,y});
            cell.innerHTML = pieceSVG(unit.kind,unit.side);
        }
        if (same(state.selectedPiece,p)) cell.classList.add('selected');
        if (state.availableMoves.some(m => same(m,p))) cell.classList.add(unit ? 'capture' : 'target');
        cell.onclick = () => chooseCell(p,movers);
        board.appendChild(cell);
    }
    scanChoices(board,movers,restore);
    boardScene(frame,board,immersive,pieces,animate && !reduceMotion() && last ? {
        x:flip(last.from.c),y:flip(last.from.r),toX:flip(last.to.c),toY:flip(last.to.r)
    } : null);
}
loadSettings();
applySettings();
systemMotion.addEventListener('change',applySettings);
Promise.all([sm.ready,quality?.ready]).then(() => {
    showMenu();
    sm.subscribe(renderSettings);
    vm.onSettingsChange(renderSettings);
    quality?.subscribe(renderSettings);
});
