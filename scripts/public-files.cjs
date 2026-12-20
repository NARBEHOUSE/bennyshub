'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const extensions=new Set(['.html','.js','.mjs','.css','.json','.webmanifest','.svg','.png','.jpg','.jpeg','.gif','.webp','.ico','.wav','.mp3','.mp4','.webm','.ogg','.wasm','.gz','.csv','.txt','.woff','.woff2','.ttf','.glb','.gltf','.bin','.obj','.mtl']);
// One publication rule is shared by the hub build and the offline inventory. `root` is this repo (or dist/), whose
// files are served at /bennyshub/.
async function isPublicFile(root,source){
    const rel=path.relative(root,source).replaceAll('\\','/');const name=path.basename(source);
    const stat=await fs.lstat(source);
    if(stat.isSymbolicLink())throw Error('Symlink in public files');
    // This repo's source, tooling and records: the Companion, its store submission, the Cloudflare workers, build
    // and test scripts, docs, and local or generated folders. The build adds the one public Companion ZIP itself.
    if(/^(?:extension|submission|workers|scripts|tests|docs|downloads|dist|releases|artifacts|output|backups|tmp)(?:\/|$)/.test(rel)||/^(?:README|AGENTS|CLAUDE|CHANGELOG)\.md$/.test(rel))return false;
    if(name.startsWith('.')||/(?:^|\/)(node_modules|__pycache__|chrome_profile|tests|artifacts|playwright-report|test-results)(?:\/|$)/.test(rel)||/test-player\.(html|js)$|^rt-convo|^package(?:-lock)?\.json$|^playwright\.config\.|^DESKTOP_PROMPT\.txt$/.test(name))return false;
    // Games live in their own repos now; should a game folder ever sit here again, its tools and source art stay local.
    if(/^apps\/games\/[^/]+\/(?:tools|art)(?:\/|$)/.test(rel))return false;
    // Retired prediction experiment stays in the source tree, not the public app.
    if(/^apps\/tools\/keyboard\/kenlm(?:\/|-(?:client|worker)\.js$)/.test(rel))return false;
    // Private publishing records never enter a build, regardless of file type.
    if (/(?:^|\/)rights and publishing[^/]*(?:\/|$)/i.test(rel)) return false;
    // The Faster voice phonemizer needs this pinned public data package.
    if(rel === 'shared/communication-fast-vendor/piper_phonemize.data')return true;
    return (await fs.stat(source)).isDirectory()||/(?:^|[-_.])(?:LICENSE|COPYING|NOTICE|CREDITS)(?:\.(?:md|txt))?$/i.test(name)||extensions.has(path.extname(name).toLowerCase());
}
module.exports={isPublicFile};
