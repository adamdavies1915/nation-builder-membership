const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,requireFn,globals={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:requireFn,process:{env:{WALLETWALLET_API_KEY:'test'}},URL,AbortSignal,Error,...globals});return exports}
test('sync handles cancellation, renewal, unchanged cards, and lookup outages',async()=>{
 const records=new Map([['wallet:pass:a',{state:'ready',serial:'serial',url:'https://pass.walletwallet.dev/p/serial',bodyHash:'initial',email:'member@example.com'}]]);
 class WalletStore{set(k,v,opts){if(opts?.nx&&records.has(k))return null;records.set(k,v);return 'OK'}expire(){}del(k){records.delete(k)}passes(){return [...records].filter(([k])=>k.startsWith('wallet:pass:')).map(([key,value])=>({key,value}))}}
 const wallet=load('app/lib/wallet.ts',n=>n==='./wallet-store'?{WalletStore}:require(n));
 const calls=[];const {syncWallets}=load('app/lib/wallet-sync.ts',n=>n==='./wallet-store'?{WalletStore}:n==='./wallet'?wallet:require(n),{fetch:async(url,options)=>{calls.push(JSON.parse(options.body));return{ok:true}}});
 const inactive=async()=>({found:true,isMember:false,name:'Member'});
 assert.equal((await syncWallets(inactive)).updated,1);assert.equal(calls[0].expirationDate,'2000-01-01T00:00:00Z');
 assert.equal((await syncWallets(inactive)).unchanged,1);
 const active=async()=>({found:true,isMember:true,name:'Member',membershipType:'Sustaining Membership',membershipStarted:'2020-01-01',membershipExpires:null});
 assert.equal((await syncWallets(active)).updated,1);assert.equal(calls[1].expirationDate,undefined);
 assert.equal((await syncWallets(active)).unchanged,1);
 assert.equal((await syncWallets(async()=>({error:'Unavailable'}))).failed,1);assert.equal(calls.length,2);
});
