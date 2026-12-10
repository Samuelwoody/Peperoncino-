import {createRequire} from 'node:module';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync as read, writeFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const here=dirname(fileURLToPath(import.meta.url)),source=resolve(process.argv[2]||join(here,'../..'));
const require=createRequire(join(source,'package.json'));
const {Miniflare}=require('miniflare');
const script=(await require('esbuild').build({entryPoints:[join(source,'src/sites.ts')],bundle:true,format:'esm',target:'es2022',write:false})).outputFiles[0].text;
const migrations=readdirSync(join(source,'migrations')).filter(n=>n.endsWith('.sql')).sort();assert.ok(migrations.length>=4);
const stmts=JSON.parse(execFileSync('python',['-c',`import sys,json,sqlite3
s='';o=[]
for ch in sys.stdin.read():
 s+=ch
 if ch==';' and sqlite3.complete_statement(s):o.append(s);s=''
print(json.dumps(o))`],{input:migrations.map(n=>read(join(source,'migrations',n),'utf8')).join('\n')}));
const calls=[],results=[];let fail=true;
const base='https://qa.invalid';const owner='mirko@example.invalid';const gate={'authorization':'Bearer offline-gw','x-visitor-key':'a'.repeat(64)};const auth={'oai-authenticated-user-id':'synthetic-mirko','oai-authenticated-user-email':owner,'origin':base};
const net=async req=>{assert.equal(req.url,'https://api.resend.com/emails');assert.equal(req.method,'POST');const body=await req.json();calls.push({body,key:req.headers.get('idempotency-key')});if(fail)return Response.json({message:'simulated outage'},{status:503});return Response.json({id:'simulated-receipt-id'})};
const options={script,modules:true,d1Databases:['DB'],compatibilityFlags:['nodejs_compat'],compatibilityDate:'2026-03-19',host:'127.0.0.1',outboundService:net};const bindings={MIRKO_EMAIL:owner,MONT_GATEWAY_SECRET:'offline-gw'};
const withMail=new Miniflare({...options,bindings:{...bindings,RECEIPT_API_KEY:'fake-key',RECEIPT_FROM:'test@example.invalid',RECEIPT_REPLY_TO:owner}});const without=new Miniflare({...options,bindings});
async function test(label,fn){try{await fn();results.push({label,ok:true})}catch(e){results.push({label,ok:false,error:String(e)});console.error(label,e)}}
const send=async(a,method,path,headers={},body)=>{const r=await a.dispatchFetch(base+path,{method,headers:{...headers,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return [r.status,await r.json().catch(()=>({}))]};
const register=(a,id,email)=>send(a,'POST','/service/request',gate,{kind:'consulta',name:'QA',email,notes:'Pregunta sintética',accept:true,id});
const receipt=(a,id)=>send(a,'POST',`/api/visitas/requests/${id}/receipt`,auth);
try {const db=await withMail.getD1Database('DB');const dbOff=await without.getD1Database('DB');for(const cx of [db,dbOff])await cx.batch(stmts.map(s=>cx.prepare(s)));
const readState=async(cx,id)=>(await cx.prepare('SELECT receipt_state FROM visitor_requests WHERE id=?').bind(id).first())?.receipt_state;
const waitState=async(cx,id,target)=>{for(let i=0;i<50;i++){if(await readState(cx,id)===target)return;await new Promise(r=>setTimeout(r,20))}assert.fail('expected '+target+', got '+await readState(cx,id))};const id=crypto.randomUUID();
await test('Missing sender leaves request saved, no call, and 503 on manual receipt',async()=>{assert.equal((await register(without,id,'sample@example.com'))[0],201);assert.equal((await receipt(without,id))[0],503);assert.equal(await readState(dbOff,id),'pendiente');assert.equal(calls.length,0)});
await test('Provider failure marks retry, preserves request, and one attempt only',async()=>{assert.equal((await register(withMail,id,'sample@example.com'))[0],201);await waitState(db,id,'reintentar');assert.equal(calls.length,1);assert.equal(calls[0].body.to[0],'sample@example.com');assert.ok(calls[0].body.text.includes(id));assert.equal(calls[0].body.reply_to,owner);assert.equal(calls[0].key,'peperoncino-receipt/'+id)});
await test('Duplicate form retry does not resubmit to provider',async()=>{assert.equal((await register(withMail,id,'sample@example.com'))[0],200);assert.equal(calls.length,1)});
await test('Concurrent manual retries use one provider attempt and the original idempotency key',async()=>{fail=false;const visits=await Promise.all([receipt(withMail,id),receipt(withMail,id)]);assert.deepEqual(visits.map(v=>v[1].state).sort(),['aceptado por correo','sin envío pendiente']);assert.equal(await readState(db,id),'aceptado por correo');assert.equal(calls.length,2);assert.equal(calls[1].key,calls[0].key);assert.equal((await receipt(withMail,id))[1].state,'sin envío pendiente');assert.equal(calls.length,2)});
await test('Addresses in .invalid receive no provider call on intake or manual retry',async()=>{const synthetic=crypto.randomUUID();assert.equal((await register(withMail,synthetic,'test@offline.invalid'))[0],201);assert.equal((await receipt(withMail,synthetic))[1].state,'sin envío pendiente');assert.equal(calls.length,2);assert.equal(await readState(db,synthetic),'pendiente')});
await test('Other visitor cannot delete; Mirko can delete; subsequent read and delete report absence',async()=>{const path='/api/visitas/requests/'+id;assert.equal((await send(withMail,'DELETE',path,{...auth,'oai-authenticated-user-email':'other@example.invalid'}))[0],403);assert.equal((await send(withMail,'DELETE',path,auth))[0],200);assert.equal(await readState(db,id),undefined);assert.equal((await send(withMail,'DELETE',path,auth))[0],404);assert.equal(calls.length,2)});
}finally{await Promise.all([withMail.dispose(),without.dispose()]);writeFileSync(join(here,'receipts-results.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({migrations:migrations.length,mockedOutboundRequests:calls.length,results}));if(results.some(r=>!r.ok))process.exitCode=1;}
