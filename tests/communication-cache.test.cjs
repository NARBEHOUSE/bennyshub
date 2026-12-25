'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('the shell update retires old app caches while keeping downloaded model caches',async()=>{
 const current=82,previous=Array.from({length:current-50},(_,i)=>'benny-web-experiment-v'+(50+i));
 const events={},removed=[],names=[...previous,'benny-web-experiment-v'+current,'benny-offline-library-v1','benny-offline-meta-v1','narbe-pocket-v1','benny-communication-fast-model-v1','transformers-cache','kokoro-voices','other-app'];
 const context={URL,Set,self:{registration:{scope:'https://example.test/bennyshub/'},addEventListener:(name,handler)=>{events[name]=handler;},clients:{claim:async()=>{}},skipWaiting:async()=>{}},caches:{keys:async()=>names,delete:async name=>{removed.push(name);}},Response};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../service-worker.js'),'utf8'),context);
 let completion;events.activate({waitUntil:promise=>{completion=promise;}});await completion;
 assert.deepEqual(removed,previous);
});
