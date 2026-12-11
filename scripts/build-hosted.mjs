import { readFileSync, writeFileSync, cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {openDatabase} from '../server/sqlite.mjs';
import {createOfflineWorker} from './offline-worker.mjs';
import { readCatalogue } from '../server/catalog.mjs';
import { loadCatalogueSource } from '../server/catalog-source.mjs';

// Keep maintained dist/*.js and artwork intact. Framework output is built in
// backend/dist and copied only into the generated dist/server and dist/client.
const root=new URL('../',import.meta.url),backend=new URL('backend/',root);
const {release,createSeed}=loadCatalogueSource();
writeFileSync(new URL('catalogue-seed.json',backend),JSON.stringify({release,data:createSeed()}));
const manifest=JSON.parse(readFileSync(new URL('.openai/hosting.json',root),'utf8'));
delete manifest.static;manifest.d1='DB';manifest.r2=null;
writeFileSync(new URL('.openai/hosting.json',backend),JSON.stringify(manifest,null,2)+'\n');
rmSync(new URL('public/',backend),{recursive:true,force:true});
mkdirSync(new URL('public/',backend),{recursive:true});
for(const entry of readdirSync(new URL('dist/',root),{withFileTypes:true})){
  if(['server','client','.openai','index.html'].includes(entry.name))continue;
  cpSync(new URL(`dist/${entry.name}`,root),new URL(`public/${entry.name}`,backend),{recursive:true});
}
const offlineDB=openDatabase(':memory:');
try{writeFileSync(new URL('public/sw.js',backend),createOfflineWorker({directory:new URL('dist/',root),html:readFileSync(new URL('dist/index.html',root),'utf8'),catalogueURL:'/api/catalog',catalogueText:JSON.stringify(await readCatalogue(offlineDB))}));}finally{offlineDB.close();}
const result=spawnSync(process.execPath,['scripts/run-framework.mjs','build'],{cwd:backend,stdio:'inherit'});
if(result.status!==0)process.exit(result.status??1);
for(const name of ['server','client','.openai']){
  rmSync(new URL(`dist/${name}`,root),{recursive:true,force:true});
  cpSync(new URL(`dist/${name}`,backend),new URL(`dist/${name}`,root),{recursive:true});
}
cpSync(new URL('drizzle/',root),new URL('dist/.openai/drizzle/',root),{recursive:true});
console.log('Hosted build complete. Maintained browser source preserved.');
