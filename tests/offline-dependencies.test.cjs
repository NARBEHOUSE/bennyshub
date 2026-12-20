'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),vendor=path.join(root,'shared/offline-vendor');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).filter(e=>!e.name.startsWith('.')&&e.name!=='node_modules').flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
// Games live in their own repos at /<repo>/. Their pages are checked too when the repos sit beside this one
// (../GAMES/<repo>, as on the development computer); GitHub's build of this repo has only the Hub's own pages.
const games=path.resolve(root,'..','GAMES'),gameRoots=Object.keys(require('../scripts/big-games.cjs').MOVED).map(repo=>path.join(games,repo)).filter(dir=>fs.existsSync(dir));
// A page address as a file: /bennyshub/... is this repo; anything else is relative to the page.
const local=(page,href)=>href.startsWith('/bennyshub/')?path.join(root,href.slice('/bennyshub/'.length)):path.resolve(path.dirname(page),href);
test('offline engine and font files retain their recorded downloaded bytes',()=>{
 const sources=JSON.parse(fs.readFileSync(path.join(vendor,'SOURCES.json'),'utf8'));
 for(const item of sources.files){const data=fs.readFileSync(path.join(vendor,item.file));assert.equal(data.length,item.bytes,item.file);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),item.sha256,item.file);assert.ok(item.source.length,item.file+' has download provenance');}
});
test('all game page engines and styles are served locally',()=>{
 const pages=[path.join(root,'apps/games'),...gameRoots].flatMap(walk).filter(f=>/\.html$/.test(f)&&!/[\\/](?:tools|tests)[\\/]/.test(f));
 for(const file of pages){
  const html=fs.readFileSync(file,'utf8');
  assert.doesNotMatch(html,/<script[^>]+src=["']https?:/i,file);
  assert.doesNotMatch(html,/<link[^>]+(?:rel=["']stylesheet["'][^>]+href=["']https?:|href=["']https?:[^>]+rel=["']stylesheet)/i,file);
  for(const match of html.matchAll(/(?:src|href)=["']([^"']*shared\/offline-vendor\/[^"']+)["']/g)){assert.ok(fs.existsSync(local(file,match[1])),file+': '+match[1]);}
 }
 const dicePage=path.join(games,'bennys-dice/index.html');if(!fs.existsSync(dicePage))return;
 const dice=fs.readFileSync(dicePage,'utf8');
 const importMap=JSON.parse(dice.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
 for(const href of Object.values(importMap.imports)){assert.ok(!/^https?:/.test(href));assert.ok(fs.existsSync(local(dicePage,href)),href);}
});
test('offline stylesheets have complete local font dependencies',()=>{
 for(const file of walk(vendor).filter(f=>f.endsWith('.css'))){
  const css=fs.readFileSync(file,'utf8');
  for(const match of css.matchAll(/url\(["']?([^\s)'";]+)["']?\)/g)){assert.ok(!/^https?:/.test(match[1]),file);assert.ok(fs.existsSync(path.resolve(path.dirname(file),match[1])),file+': '+match[1]);}
 }
});
