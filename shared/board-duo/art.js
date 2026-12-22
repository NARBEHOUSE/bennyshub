// Original vector cutouts. The same silhouettes appear on the cover and flat board.
const symbols = {
    single:'M16 22h32v22H16z M32 22v-7 M29 13h6 M24 32v2 M40 32v2 M26 39h12 M10 29v8 M54 29v8 M23 45v5 M41 45v5',
    two:'M21 32a9 9 0 1 0 0-18 9 9 0 0 0 0 18 M5 50a16 13 0 0 1 32 0 M42 32a9 9 0 1 0 0-18 M41 37a16 13 0 0 1 18 13',
    how:'M32 54a22 22 0 1 0 0-44 22 22 0 0 0 0 44 M24 25c1-12 21-10 16 2-2 5-8 3-8 10 M32 44v1',
    settings:'M10 19h11m10 0h23 M10 43h24m10 0h10 M26 25a6 6 0 1 0 0-12 6 6 0 0 0 0 12 M39 49a6 6 0 1 0 0-12 6 6 0 0 0 0 12',
    pause:'M22 15v34 M42 15v34',
    exit:'M29 12H13v40h16 M26 32h28 M43 20l12 12-12 12',
    back:'M25 16 9 32l16 16 M9 32h44',
    home:'M8 30 32 10l24 20 M14 25v27h13V36h10v16h13V25',
    restart:'M15 22a20 20 0 1 1-2 18 M13 9v16h16',
    resume:'M21 11v42l32-21Z',
    help:'M14 32V18a4 4 0 0 1 8 0v11-17a4 4 0 0 1 8 0v17-19a4 4 0 0 1 8 0v19-12a4 4 0 0 1 8 0v20l5-7c4-5 10 0 7 5l-9 13C38 64 14 55 14 32Z'
};
function icon(id) {
    return '<svg aria-hidden="true" viewBox="0 0 64 64"><path d="'+(symbols[id] || symbols.resume)+'" fill="none" stroke="currentColor" stroke-width="'+(id === 'pause' ? 10:4.5)+'" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
const forms = {
    p:'<path d="M28 72C38 59 40 54 39 46a17 17 0 1 1 22 0c-1 8 1 13 11 26Z"/>',
    k:'<path d="M46 8h8v7h9v8h-9v11h-8V23h-9v-8h9Z"/><path d="M27 72 17 46C10 27 36 24 50 40 64 24 90 27 83 46L73 72Z"/><path d="M50 40v20M24 63Q50 56 76 63" fill="none"/>',
    q:'<path d="M27 72 12 28l20 16 1-22 17 21 17-21 1 22 20-16-15 44Z"/><path d="M25 62Q50 54 75 62" fill="none"/><circle cx="12" cy="27" r="5"/><circle cx="32" cy="20" r="5"/><circle cx="50" cy="14" r="5"/><path d="M50 19v20"/><circle cx="68" cy="20" r="5"/><circle cx="88" cy="27" r="5"/>',
    b:'<circle cx="50" cy="16" r="7"/><path d="M29 72 39 57C17 45 39 26 50 22 60 26 83 45 61 57L71 72Z"/><path d="M38 30l13 14M36 59h28" fill="none"/>',
    r:'<path d="M26 72 31 43 21 34V15h12v10h11V15h12v10h11V15h12v19L69 43l5 29Z"/><path d="M31 43h38M21 34h58" fill="none"/>',
    n:'<path d="M24 73C29 58 43 53 46 41L25 52 12 43 32 18l-2-9 13 6 9-6 1 8Q83 23 80 73Z"/><path d="M54 24Q71 34 71 59M31 31l5-3M21 43h1" fill="none"/>'
};
const foot = '<path d="M27 71h46Q79 71 78 78L84 83v6H16v-6l6-5Q21 71 27 71ZM22 78h56"/>';
const crownPath = 'M25 38l14 12 11-19 11 19 14-12-8 25H33ZM34 70h32';
function pieceSVG(kind,side) {
    const dark = side < 0;
    const inner = forms[kind] ? '<g fill="'+(dark?'#152136':'#fff7e0')+'" stroke="'+(dark?'#ecdfbf':'#1a2536')+'" stroke-width="3.7">'+forms[kind]+foot+'</g>' :
        '<g stroke="#0c1b29" stroke-width="4"><circle cx="50" cy="50" r="44" fill="var(--p'+(dark?2:1)+')"/>'+
        '<circle fill="none" cx="50" cy="50" r="37" stroke="white"/><circle fill="none" cx="50" cy="50" r="32" stroke-width="2"/>'+
        (kind==='crown' ? '<path d="'+crownPath+'" fill="#ffe580"/>' : '<path fill="#fff8df" d="'+(dark?'M50 35 65 50 50 65 35 50Z':'M50 38a12 12 0 1 0 0 24 12 12 0 1 0 0-24')+'"/>')+'</g>';
    return '<svg class="piece" viewBox="0 0 100 100" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+inner+'</svg>';
}
function heroPiece(kind,light,x,y,size) {
    const layers = Array.from({length:6},(_,i) => '<g transform="translate('+(5-i)+' '+(5-i)+')" fill="'+(i===5?'url(#'+(light?'ivory':'ebony')+')':'#0f1926')+'">'+forms[kind]+foot+'</g>').join('');
    return '<g stroke="'+(light?'#684225':'#a78453')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate('+x+' '+y+') scale('+size+')">'+layers+'</g>';
}
function heroDisc(x,y,size,angle,red,king) {
    const rings = Array.from({length:30},(_,i) => '<path transform="rotate('+12*i+')" d="M0 84v10"/>').join('');
    return '<g transform="translate('+x+' '+y+') scale('+size+') rotate('+angle+') scale(1 .65)"><circle r="100" cy="24" fill="'+(red?'#93221f':'#0d172d')+'" stroke="#0c1328" stroke-width="5"/>'+
        '<circle r="99" fill="url(#'+(red?'red':'ebony')+')" stroke="'+(red?'#ffb47d':'#88c7cb')+'" stroke-width="5"/>'+
        '<g stroke-width="5" stroke="'+(red?'#ffbd84':'#75b3bd')+'">'+rings+'<circle fill="none" r="74"/></g>'+
        '<circle r="66" fill="none" stroke="#16142d" stroke-width="5" opacity=".5"/>'+
        (king ? '<path transform="translate(-90 -92) scale(1.8)" d="'+crownPath+'" fill="#ffe391" stroke="#692521" stroke-width="4" stroke-linejoin="round"/>' : '')+'</g>';
}
function coverArt(royal) {
    const board = Array.from({length:4},(_,i) => {
        const w = 51+i*10, y = 278+i*31;
        return Array.from({length:10},(_,j) => {
            const x = (j-5)*w+300;
            return '<path d="M'+x+' '+y+'h'+w+'l'+((j-4)*10)+' 31h-'+(w+10)+'Z" fill="'+((i+j)%2?'#071826':royal?'#eac582':'#78d3cd')+'"/>';
        }).join('');
    }).join('');
    const rays = Array.from({length:24},(_,i) => '<path d="M300 20V54" transform="rotate('+15*i+' 300 222)"/>').join('');
    return '<svg class="art" viewBox="0 0 600 415" aria-hidden="true"><defs>'+
        '<linearGradient id="ivory"><stop stop-color="#bf9560"/><stop offset=".25" stop-color="#fffbea"/><stop offset=".68" stop-color="#fce5ac"/><stop offset="1" stop-color="#c28b46"/></linearGradient>'+
        '<linearGradient id="ebony"><stop stop-color="#142337"/><stop offset=".3" stop-color="#396579"/><stop offset=".65" stop-color="#152838"/><stop offset="1" stop-color="#070e1d"/></linearGradient>'+
        '<linearGradient id="red" x2=".6" y2=".85"><stop stop-color="#ff9165"/><stop offset=".55" stop-color="#fa4e37"/><stop offset="1" stop-color="#b7212a"/></linearGradient>'+
        '<clipPath id="floor"><path d="M44 278H556L600 402H0Z"/></clipPath>'+
        '<linearGradient id="fade" x2="0" y2="1"><stop stop-color="white" stop-opacity=".05"/><stop offset=".45" stop-color="white" stop-opacity=".7"/><stop offset="1" stop-color="white" stop-opacity=".04"/></linearGradient>'+
        '<mask id="m"><rect x="0" y="278" width="600" height="125" fill="url(#fade)"/></mask></defs>'+
        '<g fill="none" stroke="var(--accent)" opacity=".5"><circle cx="300" cy="222" r="196"/><circle cx="300" cy="222" r="203"/>'+rays+'</g>'+
        '<path fill="var(--accent)" d="M94 86l5 17 17 5-17 5-5 17-5-17-17-5 17-5ZM517 122l4 12 12 4-12 4-4 12-4-12-12-4 12-4Z"/>'+
        '<g mask="url(#m)" clip-path="url(#floor)">'+board+'</g><ellipse cx="300" cy="330" rx="202" ry="35" fill="#070d15" opacity=".7"/>'+
        (royal ? heroPiece('k',false,235,5,3.42)+heroPiece('n',true,83,86,2.9)+heroPiece('p',true,342,182,1.92) :
            heroDisc(385,270,1.25,5,false)+heroDisc(385,231,1.25,5,false)+heroDisc(385,192,1.25,5,false)+heroDisc(204,265,1.34,-10,true)+heroDisc(247,129,1.36,-18,true,true))+'</svg>';
}

// The rules and the 64 HTML targets never depend on WebGL. Request the local
// renderer only for Immersive and keep the flat pieces until a complete frame.
let boardRenderer, drawVersion = 0;
async function boardScene(frame,board,immersive,pieces,move) {
    const version = ++drawVersion;
    if (!immersive) return;
    try {
        boardRenderer ??= import('./scene.js').then(module => module.createScene(quality));
        const renderer = await boardRenderer;
        if (version !== drawVersion || !board.isConnected) return;
        renderer.draw(board,pieces,move);
    } catch (error) {
        if (version === drawVersion && board.isConnected) {
            frame.classList.remove('immersive');
            $('view').textContent = 'Classic 2D · 3D unavailable';
        }
    }
}
addEventListener('pagehide', e => {
    if (!e.persisted) boardRenderer?.then(renderer => renderer.dispose()).catch(() => {});
});
