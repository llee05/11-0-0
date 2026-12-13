// Bundle exactly the SQL API catalogue for the optional Worker; no account I/O.
import {mkdir,writeFile} from 'node:fs/promises';
import {openDatabase} from '../server/sqlite.mjs';
import {readCatalogue} from '../server/catalog.mjs';
const db=openDatabase(':memory:');
try{
  const catalogue=await readCatalogue(db),dir=new URL('../cloudflare/leaderboard/.generated/',import.meta.url);
  await mkdir(dir,{recursive:true});await writeFile(new URL('catalogue.json',dir),JSON.stringify(catalogue));
  console.log(`Leaderboard catalogue: ${catalogue.metadata.release}`);
}finally{db.close();}
