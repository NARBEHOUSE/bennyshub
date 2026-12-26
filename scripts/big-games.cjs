// Games whose website copy is its own GitHub Pages repo (https://narbehouse.github.io/<repo>/), kept locally in
// ../GAMES/<repo> beside this repo. The local preview (serve.cjs) serves every folder there by itself; the link
// checks use BIG_GAMES; the local copy script uses GAMES to copy a game from Ben's PC Hub (the Electron app, the
// source of truth) into its repo with the website-only changes. Listing a game here does not put it in any catalog.
//
// A game's repo holds what the game loads, with its README, licence and credits. publish: when given, the only PC
// paths that are copied (everything else stays on the PC). exclude: PC paths never copied. keep: website-owned files
// the copy never overwrites or removes.
const WEB_OFFLINE_FILES=['.github/','.gitattributes','sw.js','offline.json','_site/'];
const GAMES={
  'narbe-holiday-lights-tour':{
    source:'NARBEHOLIDAYLIGHTSTOUR',
    // README.md, LICENSE.md (its own license: free to play, source-available) and CREDITS.md come from the PC copy, which
    // is the same. Plans, tools and tests stay on the PC.
    publish:['index.html','css/','js/','assets/','vendor/','README.md','LICENSE.md','CREDITS.md'],
    keep:['.github/','.gitignore','.gitattributes','.nojekyll','sw.js','offline.json'],
    cacheTag:true,
  },
  'bennys-museum-of-discovery':{
    source:'ACCESSIBLESMITHSONIANTOUR',
    publish:['index.html','museum*.js','museum.css','galleries.css','collection/','data/','exhibit/','sounds/','vendor/'],
    runtimeFile:rel=>rel.endsWith('/') || /^(?:index\.html|museum(?:-[a-z-]+)?\.js|(?:galleries|museum)\.css|collection\/(?:[a-f0-9-]{36}|alignment|collection)\.js|exhibit\/(?:mammoth\.js|CREDITS\.md)|data\/(?:[a-z-]+\.js|photos\/(?:places|space|voyager)\/(?:[a-z0-9.-]+\.jpg|CREDITS\.md))|sounds\/(?:step[1-8]|arrival)\.wav|vendor\/(?:fonts\/[^/]+\.(?:css|ttf)|three\.min\.js|three-LICENSE\.txt|atkinsonhyperlegible-OFL\.txt))$/.test(rel),
    keep:['README.md','LICENSE','CREDITS.md','collection/CREDITS.md','data/CREDITS.md','collection/28984fdd-fc16-4536-8ca5-395fe364ebdc.js','.github/','.gitignore','.gitattributes','.nojekyll','sw.js','offline.json'],
    cacheTag:true,
  },
  'winter-builder':{
    source:'WINTERBUILDER',
    publish:['index.html','css/','js/','LICENSE'],
    keep:['README.md','.github/','.gitignore','.gitattributes','.nojekyll','sw.js','offline.json'],
    cacheTag:true,
  },
  'bennys-fish-mystery':{
    source:'BENNYSFISHMYSTERY',
    publish:['index.html','lake.css','js/','images/','audio/','THIRD-PARTY-LICENSES.txt'],
    // Only ship assets the current game uses. Keep legacy sprites, recording notes and authoring files on PC.
    exclude:['js/surveys.js','images/bait/deep_rig-icon.png','images/tools/*-icon.png',
      'images/fish/bluegill.png','images/fish/largemouth_dingus.png','images/items/anchor.png','images/npc/walt_full.png',
      ...['boat.png','crown.png','debt.png','grub.png','title.png','spoon.svg','stinkbait.svg'].map(f=>'images/icons/'+f)],
    runtimeFile:rel=>rel.endsWith('/') || /^(?:index\.html|lake\.css|THIRD-PARTY-LICENSES\.txt|js\/[^/]+\.js|images\/.+\.(?:png|svg)|audio\/vo\/(?:index\.json|[^/]+\.mp3))$/.test(rel),
    keep:['README.md','LICENSE','.gitignore','.nojekyll',...WEB_OFFLINE_FILES],
    cacheTag:true,
  },
  'switch-stories':{
    source:'NARBESWITCHSTORIES',             // bennyshub/apps/games/<source> in Ben's PC Hub
    // PC files that never go to the website: production references the game does not load.
    // ARTWORK.json/CHARACTERS.json: per-book image-generation prompts and art-continuity notes.
    exclude:['**/source/','**/incoming/','**/reference/','**/prototype/','**/*.pdf','stories/*/images/','**/*-PROMPTS.json',
      'stories/*/ARTWORK.json','stories/*/CHARACTERS.json','ASSET-OPTIMIZATION.md','SWITCH-STORIES-BIBLE.md'],
    // Website-owned files: made or changed for the website only. The copy never overwrites or removes them.
    // js/descriptions.js: the web copy reads descriptions through the parent page's offline cache.
    // DEVELOPMENT.md and tests/: kept in the local copy only; the repo's .gitignore leaves them out.
    keep:['README.md','DEVELOPMENT.md','LICENSE','CREDITS.md','.gitignore','.nojekyll','tests/','js/descriptions.js',...WEB_OFFLINE_FILES],
    cacheTag:true,                           // ?v=<date> on the game's own scripts and styles in index.html
  },
  'bens-food-court':{
    source:'BENSFOODCOURT',
    publish:['index.html','css/','js/','packs/'],
    // LICENSE.md: the Ben's Food Court Community License, the same in the PC copy and the repo.
    // .github/: the Pages workflow, in the repo only.
    keep:['README.md','LICENSE.md','.gitignore','.nojekyll',...WEB_OFFLINE_FILES],
    cacheTag:false,
  },
  'a-maze-in-stories':{
    source:'NARBEAMAZEINSTORIES',
    // README.md, LICENSE.md (its community license) and CREDITS.md come from the PC copy, which is the same.
    publish:['index.html','css/','js/','data/','assets/','vendor/','README.md','LICENSE.md','CREDITS.md'],
    keep:['.gitignore','.nojekyll',...WEB_OFFLINE_FILES],
    cacheTag:false,
  },
  'color-splash':{
    source:'NARBECOLORSPLASH',
    // art-source/: line art, area labels and art jobs that build library/; tools/: the Node build and review
    // scripts that read them; tests/: Node and jsdom tests run on the PC. The game loads none of them.
    exclude:['art-source/','tools/','tests/'],
    keep:['README.md','LICENSE','.gitignore','.nojekyll',...WEB_OFFLINE_FILES],
    cacheTag:true,
  },
};
// Moved out of the hub in the 2026-12 repo migration (see MIGRATION.MD): repo name -> hub folder. fromWeb: the first
// copy comes from the website's copy of the game, not the PC (Ben's PC version was out of scope for the move).
// Every file is copied, local-only ones too (tools, tests, notes); each repo's .gitignore keeps those off GitHub.
// keep: files made for the repo (README where the game had none, AGENTS.md, .gitignore, .gitattributes).
const MOVED={
  'bennys-sphere-splash':'BENNYSSPHERESPLASH','chasing-rainbows':'CHASINGRAINBOWS','narbe-racer':'NARBEKART',
  'bennys-ballista':'BENNYSBALLISTA','benny-says':'BENNYSAYS','bennys-baseball':'BENNYSBASEBALL2',
  'bennys-basketball':'BENNYSBASKETBALLSHOOTER','bennys-football':'BENNYSFOOTBALL','robot-football':'ROBOTFOOTBALL',
  'robot-baseball':'ROBOTBASEBALL','bennys-battle-boats':'BENNYSBATTLEBOATS','bennys-bowling':'BENNYSBOWLING',
  'bennys-bug-blaster':'BENNYSBUGBLASTER','bennys-chess':'BENNYSCHESS','bennys-checkers':'BENNYSCHECKERS',
  'bennys-connect-four':'BENNYSCONNECTFOUR','bennys-matchy-match':'BENNYSMATCHYMATCH','bennys-p3gl':'BENNYSPEGGLE',
  'bennys-tic-tac-toe':'BENNYSTICTACTOE','bennys-dice':'BENNYSDICE','bennys-word-jumble':'BENNYSWORDJUMBLE',
  'elouises-word-search':'ELOUISESWORDSEARCH','trivia-master':'TRIVIAMASTER','bennys-mega-slot':'BENNYSSLOTMACHINE',
  'robot-pickleball':'NARBEPICKLEBALL','bennys-show-n-sound':'BENNYSSHOWNSOUND','bennys-race-tracks':'BENNYSRACETRACKS',
  'animal-friends':'NARBEANIMALFRIENDS','mini-golf':'NARBEMINIGOLF','pet-pals':'NARBEPETPALS',
  'magic-button':'NARBEMAGICBUTTON','glow-pop':'NARBEGLOWPOP','narbe-loops':'NARBELOOPS','switch-songs':'NARBESWITCHSONGS',
  'build-n-bash':'NARBEBUILDNBASH','build-n-ride':'NARBEBUILDNRIDE','space-explorer':'NARBESPACEEXPLORER',
};
for(const [repo,source] of Object.entries(MOVED))
  GAMES[repo]={source,fromWeb:true,keep:['README.md','AGENTS.md','.gitignore','.gitattributes','.nojekyll','sw.js','offline.json','LICENSE','tests/','.github/'],cacheTag:true};
// The original Pickleball Rally lives inside Robot Pickleball, which links to it from its credits.
GAMES['robot-pickleball/original']={source:'PICKLEBALLRALLY',fromWeb:true,keep:[],cacheTag:false,nested:true};
// BIG_GAMES: the repos served at /<repo>/ (a nested folder is part of its parent repo).
module.exports={GAMES,MOVED,WEB_OFFLINE_FILES,BIG_GAMES:Object.keys(GAMES).filter(r=>!GAMES[r].nested)};
