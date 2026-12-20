const fs=require('node:fs/promises'),path=require('node:path');
// Builds dist/: exactly what GitHub Pages serves at https://narbehouse.github.io/bennyshub/.
const root=path.resolve(__dirname,'..'),dest=path.join(root,'dist');
function companionCandidate(html,version){
  if(!/^\d+\.\d+\.\d+(?:\.\d+)?$/.test(version))throw Error('Invalid Companion manifest version');
  const links=[...html.matchAll(/\bhref\s*=\s*["']downloads\/(bennys-hub-companion-[^"']+\.zip)["']/g)];
  if(links.length!==1)throw Error('Expected one local Companion ZIP link in extension-setup.html');
  const name=links[0][1],prefix='bennys-hub-companion-'+version;
  if(!name.startsWith(prefix))throw Error('Companion download version does not match the manifest');
  const suffix=name.slice(prefix.length,-4);
  if(suffix&&(!/^-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(suffix)||suffix.length>49))throw Error('Invalid Companion download revision');
  return {name,artifactVersion:version+suffix,args:suffix?['--revision='+suffix.slice(1)]:[]};
}
async function build(){
  // The setup download is the single active candidate reference. Validate its
  // immutable package before replacing the generated site directory.
  const candidate=companionCandidate(await fs.readFile(path.join(root,'extension-setup.html'),'utf8'),require('../extension/manifest.json').version);
  const packageArgs=[path.join(root,'scripts/package-companion.cjs'),...candidate.args];
  const runPackage=extra=>require('node:child_process').execFileSync(process.execPath,[...packageArgs,...extra],{cwd:root,windowsHide:true,stdio:'inherit'});
  runPackage(['--check']);
  const existing=await fs.lstat(dest).catch(()=>null);if(existing){if(existing.isSymbolicLink()||(await fs.realpath(dest))!==dest)throw Error('Refusing unsafe build destination');await fs.rm(dest,{recursive:true});}
  await fs.mkdir(dest);
  const {isPublicFile}=require('./public-files.cjs');
  for(const entry of await fs.readdir(root,{withFileTypes:true})){
    const source=path.join(root,entry.name);
    if(entry.name==='dist'||!await isPublicFile(root,source))continue;
    await fs.cp(source,path.join(dest,entry.name),{recursive:true,filter:file=>isPublicFile(root,file)});
  }
  // Inventory the actual public output so newly added tools are ready for offline download. Games in their own
  // repos list their files in /<repo>/offline.json, which the Hub's worker reads at download time.
  await require('./offline-manifest.cjs').writeOfflineManifest(dest);
  // Only the production-scoped ZIP linked by the setup page is public.
  runPackage([]);
  await fs.mkdir(path.join(dest,'downloads'),{recursive:true});
  await fs.copyFile(path.join(root,'releases',candidate.artifactVersion,candidate.name),path.join(dest,'downloads',candidate.name));
  await fs.writeFile(path.join(dest,'.nojekyll'),'');
  console.log('Reviewed public hub files copied to dist/. The Companion source, workers, scripts, tests and docs are excluded.');
}
module.exports={companionCandidate};
if(require.main===module)build().catch(e=>{console.error(e.message);process.exitCode=1;});
