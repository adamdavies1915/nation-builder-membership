const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('app/lib/membership-history.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function load(fetch){const exports={};vm.runInNewContext(code,{exports,fetch,URL,AbortSignal});return exports}
const rec=(status,started_at)=>({attributes:{status,started_at}});
test('member since includes previous annual memberships, regardless of ordering or current status',()=>{
const {earliestMembershipStart}=load();assert.equal(earliestMembershipStart([rec('active','2025-09-24'),rec('expired','2021-01-15'),rec('expired','2023-01-15'),rec('active',null),rec('expired','invalid'),rec('pending','2099-01-01')]),'2021-01-15');assert.equal(earliestMembershipStart([]),null)
});
test('history follows pages until empty, even when next link is always present',async()=>{
const urls=[];const {loadMembershipHistory,earliestMembershipStart}=load(async url=>{urls.push(url);return{ok:true,json:async()=>({data:urls.length===1?[rec('active','2025-09-24')]:urls.length===2?[rec('expired','2021-01-15')]:[],links:{next:'/always-present'}})}});
const rows=await loadMembershipHistory('42','token');assert.equal(urls.length,3);assert.equal(urls[1].searchParams.get('page[number]'),'2');assert.equal(earliestMembershipStart(rows),'2021-01-15')
});
test('partial history failure is not presented as a complete member-since date',async()=>{
let count=0;const {loadMembershipHistory}=load(async()=>++count===1?{ok:true,json:async()=>({data:[rec('active','2025-09-24')]})}:{ok:false,status:503});await assert.rejects(loadMembershipHistory('42','token'),/503/)
});
