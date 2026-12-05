const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),os=require('node:os'),path=require('node:path');
test('SQLite persistence, atomic reservations, counters, expiry, and OAuth table isolation',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wallet-store-'));
 try {
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/lib/wallet-store.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{exports,require,process:{env:{DATABASE_PATH:path.join(dir,'tokens.db')}}});
 const {WalletStore}=exports,a=new WalletStore(),b=new WalletStore();
 assert.equal(a.set('wallet:pass:test',{state:'pending'},{nx:true}),'OK');assert.equal(b.set('wallet:pass:test',{}, {nx:true}),null);
 assert.equal(b.get('wallet:pass:test').state,'pending');assert.equal(a.incr('attempts'),1);assert.equal(b.incr('attempts'),2);assert.equal(a.passes().length,1);
 a.expire('attempts',-1);assert.equal(b.get('attempts'),null);a.del('wallet:pass:test');assert.equal(b.get('wallet:pass:test'),null);
 const D=require('better-sqlite3'),db=new D(path.join(dir,'tokens.db'));db.exec('CREATE TABLE tokens (id INTEGER PRIMARY KEY, access_token TEXT)');db.prepare('INSERT INTO tokens VALUES (1,?)').run('synthetic');db.close();
 a.set('wallet:pass:test',{state:'ready'});const db2=new D(path.join(dir,'tokens.db'));assert.equal(db2.prepare('SELECT access_token FROM tokens').get().access_token,'synthetic');db2.close();
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
