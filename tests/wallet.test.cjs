const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const source = ts.transpileModule(fs.readFileSync('app/lib/wallet.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
function setup(fetchImpl) {
  const store = new Map()
  class WalletStore {
    async get(k) { return store.get(k) || null }
    async set(k,v,opts) { if(opts?.nx && store.has(k)) return null; store.set(k,v); return 'OK' }
    async del(k) { store.delete(k) }
    async expire() {}
    async incr(k) { const n=(store.get(k)||0)+1;store.set(k,n);return n }
  }
  const exports = {}
  vm.runInNewContext(source, { exports, require: name => name === './wallet-store' ? {WalletStore} : require(name), process:{env:{WALLETWALLET_API_KEY:'test-key',WALLET_TEST_EMAILS:'member@example.com'}}, fetch:fetchImpl, AbortSignal, URL, console })
  return { ...exports, store }
}
const member = {found:true,isMember:true,name:'Test Member',membershipExpires:'2090-06-30'}
const success = () => ({ok:true,json:async()=>({serialNumber:'sample',shareUrl:'https://pass.walletwallet.dev/p/sample'})})
test('unsupported email never calls membership or provider', async()=>{
  const s=setup(()=>assert.fail('provider called'))
  assert.ok((await s.getWalletPass('other@example.com',()=>assert.fail('lookup called'))).error)
})
test('inactive and expired members cannot issue',async()=>{
  const s=setup(()=>assert.fail('provider called'))
  for(const m of [{...member,isMember:false},{...member,membershipExpires:'2000-01-01'}]) assert.ok((await s.getWalletPass('member@example.com',async()=>m)).error)
})
test('repeated requests reuse pass; changed expiry updates same serial',async()=>{
  const calls=[];const s=setup(async(url,options)=>{calls.push({url,...options});return success()})
  for(let i=0;i<2;i++) assert.ok((await s.getWalletPass('member@example.com',async()=>member)).url)
  assert.equal(calls.length,1)
  await s.getWalletPass('member@example.com',async()=>({...member,membershipExpires:'2091-06-30'}))
  assert.equal(calls.length,2);assert.equal(calls[1].method,'PUT');assert.ok(calls[1].url.endsWith('/sample'))
  const body=JSON.parse(calls[0].body);assert.equal(body.logoURL,undefined);assert.equal(body.primaryFields[0].value,'Test Member')
})
test('concurrent issuance creates only one pass',async()=>{
  let calls=0;const s=setup(async()=>{calls++;await new Promise(r=>setTimeout(r,10));return success()})
  await Promise.all([s.getWalletPass('member@example.com',async()=>member),s.getWalletPass('member@example.com',async()=>member)])
  assert.equal(calls,1)
})
test('ambiguous timeout remains pending and prevents duplicate issuance',async()=>{
  let calls=0;const s=setup(async()=>{calls++;throw Error('timeout')})
  await assert.rejects(s.getWalletPass('member@example.com',async()=>member))
  assert.ok((await s.getWalletPass('member@example.com',async()=>member)).error);assert.equal(calls,1)
})
test('definitive quota rejection releases reservation for a later retry',async()=>{
  const s=setup(async()=>({ok:false,status:429}))
  assert.ok((await s.getWalletPass('member@example.com',async()=>member)).error)
  assert.equal([...s.store.keys()].filter(k=>k.startsWith('wallet:pass:')).length,0)
})
test('invalid provider URLs are not returned',async()=>{
  const s=setup(async()=>({ok:true,json:async()=>({serialNumber:'sample',shareUrl:'https://evil.example/p/sample'})}))
  await assert.rejects(s.getWalletPass('member@example.com',async()=>member),/Invalid wallet link/)
})
test('Chicago expiration preserves the calendar date across DST and validates dates',()=>{
  const s=setup()
  assert.equal(s.passBody({membershipExpires:'2090-06-30'}).expirationDate,'2090-07-01T04:59:59.000Z')
  assert.equal(s.passBody({membershipExpires:'2090-01-30'}).expirationDate,'2090-01-31T05:59:59.000Z')
  assert.throws(()=>s.passBody({membershipExpires:'2090-02-30'}))
  assert.equal(s.passBody({}).expirationDate,undefined)
})
test('too many attempts stop issuance',async()=>{
  const s=setup(()=>assert.fail('provider called'))
  for(let i=0;i<10;i++) await s.getWalletPass('member@example.com',async()=>({...member,isMember:false}))
  assert.match((await s.getWalletPass('member@example.com',async()=>member)).error,/Too many/)
})
test('sustaining cards preserve earliest member-since and omit annual expiration',()=>{
 const s=setup();const body=s.passBody({name:'Member',membershipType:'Sustaining Membership',membershipStarted:'2021-01-15T00:00:00Z',membershipExpires:null});
 assert.equal(body.expirationDate,undefined);assert.equal(body.secondaryFields[0].value,'Sustaining Membership');assert.equal(body.secondaryFields[1].value,'Jan 2021');
});
test('direct install URLs are returned on creation and reuse without extra provider calls',async()=>{
  let calls=0;const s=setup(async()=>{calls++;return success()});
  for(let i=0;i<2;i++) {
    const result=await s.getWalletPass('member@example.com',async()=>member);
    assert.equal(result.appleUrl,'https://api.walletwallet.dev/p/sample/apple.pkpass');
    assert.equal(result.googleUrl,'https://api.walletwallet.dev/api/passes/sample/google');
  }
  assert.equal(calls,1);
  assert.equal(s.passBody(member).colorPreset,undefined);
  assert.equal(s.passBody(member).color,'#714fa0');
  assert.equal(s.passBody(member).wideLogoURL,'https://membership.cargobay.dev/brand/bike-easy-purple-reversed.png');
  assert.equal(s.passBody(member).logoURL,undefined);
});
