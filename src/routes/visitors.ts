import { Hono } from 'hono'
import {mailReady,sendReceipt} from '../lib/receipts'

export interface Env {
  DB: D1Database; RECEIPT_API_KEY?:string; RECEIPT_FROM?:string; RECEIPT_REPLY_TO?:string; MONT_GATEWAY_SECRET?: string; MIRKO_EMAIL?: string;
  OPENAI_API_KEY: string; OPENAI_BASE_URL: string; DEEPSEEK_API_KEY: string;
}

export const intake = new Hono<{ Bindings: Env }>()
export const desk = new Hono<{ Bindings: Env }>()
const steps = {
  mesa: 'Comprobar disponibilidad y responder por correo',
  pasta: 'Revisar pasta, cantidad y entrega; preparar presupuesto',
  consulta: 'Responder la pregunta por correo',
  novedades: 'Revisar suscripción y verificar el correo antes de promociones'
}
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0,max) : ''
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/
function localDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone:'America/Argentina/Cordoba' }).format(new Date())
}
function validDate(date:string) {
  return datePattern.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date
}
async function allow(db:D1Database, bucket:string, limit:number, seconds:number) {
  const window = Math.floor(Date.now()/1000/seconds)
  const row = await db.prepare(`INSERT INTO visitor_limits(bucket,window,hits) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN window=excluded.window THEN hits+1 ELSE 1 END,window=excluded.window
    RETURNING hits`).bind(bucket,window).first<{hits:number}>()
  return !!row && row.hits <= limit
}
intake.use('*', async (c,next) => {
  if (!c.env.MONT_GATEWAY_SECRET || c.req.header('authorization') !== 'Bearer '+c.env.MONT_GATEWAY_SECRET) return c.json({error:'Acceso restringido'},403)
  await next()
})
intake.post('/:action', async c=>{
  const action=c.req.param('action')
  if (!['request','chat','voice'].includes(action)) return c.notFound()
  const actor=c.req.header('x-visitor-key') || ''
  if(!/^[a-f0-9]{64}$/.test(actor)) return c.json({error:'Origen inválido'},400)
  const limits:Record<string,number[]>={request:[12,600],chat:[40,3000],voice:[5,100]}
  if(!await allow(c.env.DB,action+actor,limits[action][0],3600) || !await allow(c.env.DB,action+'-total',limits[action][1],86400)) return c.json({error:'Hiciste varias solicitudes. Probá de nuevo más tarde.'},429)
  if(action!=='request'){
    const row=await c.env.DB.prepare('SELECT content FROM public_business_info WHERE id=1').first<{content:string}>()
    return c.json({facts:row?.content || ''})
  }
  const b=await c.req.json().catch(()=>({}))
  if(!Object.hasOwn(steps,b.kind)) return c.json({error:'Seleccioná el motivo.'},400)
  const kind=b.kind as keyof typeof steps
  const name=clean(b.name,100), email=clean(b.email,200).toLowerCase(), notes=clean(b.notes,1600)
  if(!name || !emailPattern.test(email) || b.accept!==true || (kind==='novedades' && b.promotions!==true)) return c.json({error:'Revisá tu nombre, correo y permisos.'},400)
  const id=clean(b.id,40)
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return c.json({error:'Referencia inválida.'},400)
  let details:Record<string,unknown>={notes}
  if(kind==='mesa'){
    const date=clean(b.date,10), time=clean(b.time,5), people=Number(b.people)
    if(!validDate(date)||date<localDate()||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(people)||people<1||people>150) return c.json({error:'Revisá el día, la hora y la cantidad de personas.'},400)
    details={...details,date,time,people}
  }
  if(kind==='pasta'){
    const business=clean(b.business,100), product=clean(b.product,160), quantity=clean(b.quantity,80), town=clean(b.town,100)
    if(!business||!product||!quantity||!town) return c.json({error:'Completá negocio, pasta, cantidad y localidad.'},400)
    details={...details,business,product,quantity,town}
  }
  if(kind==='consulta'&&!notes) return c.json({error:'Escribí tu consulta.'},400)
  const origin=clean(b.source,80)||'directo', campaign=clean(b.campaign,100), promotions=b.promotions===true?1:0
  const saved=await c.env.DB.prepare(`INSERT INTO visitor_requests(id,kind,name,email,details,source,campaign,promotions,consent_version,next_step,follow_up)
    VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`).bind(id,kind,name,email,JSON.stringify(details),origin,campaign,promotions,'web-2026-12',steps[kind],localDate()).run()
  if(!saved.meta.changes){
    const prev=await c.env.DB.prepare('SELECT kind,name,email,details,source,campaign,promotions FROM visitor_requests WHERE id=?').bind(id).first<any>()
    if(prev?.kind!==kind||prev?.name!==name||prev?.source!==origin||prev?.campaign!==campaign||prev?.promotions!==promotions||prev?.email!==email||prev?.details!==JSON.stringify(details)) return c.json({error:'La solicitud ha cambiado. Volvé a enviarla con una referencia nueva.'},409)
  }
  if(saved.meta.changes && mailReady(c.env))c.executionCtx.waitUntil(sendReceipt(c.env,id))
  return c.json({ok:true,ref:id},saved.meta.changes?201:200)
})
desk.get('/requests',async c=>{
  const offset=Math.max(0,Number.parseInt(c.req.query('offset')||'0',10)||0)
  const {results}=await c.env.DB.prepare("SELECT * FROM visitor_requests ORDER BY (status='cerrada'),follow_up,created_at DESC LIMIT 50 OFFSET ?").bind(offset).all()
  const info=await c.env.DB.prepare('SELECT content FROM public_business_info WHERE id=1').first<any>()
  return c.json({requests:results,facts:info?.content||'',mailReady:mailReady(c.env)})
})
desk.post('/facts',async c=>{
  const b=await c.req.json(); if(typeof b.facts!=='string'||b.facts.length>3500) return c.json({error:'Máximo 3500 caracteres'},400)
  await c.env.DB.prepare('INSERT INTO public_business_info VALUES(1,?) ON CONFLICT(id) DO UPDATE SET content=excluded.content').bind(b.facts.trim()).run()
  return c.json({ok:true})
})
desk.post('/requests/:id',async c=>{
  const b=await c.req.json(), due=clean(b.follow_up,10)
  if(!['pendiente','en contacto','confirmada','cerrada'].includes(b.status)||!validDate(due)||!clean(b.next_step,240)) return c.json({error:'Revisá el seguimiento.'},400)
  const result=await c.env.DB.prepare('UPDATE visitor_requests SET status=?,follow_up=?,next_step=?,note=? WHERE id=?').bind(b.status,due,clean(b.next_step,240),clean(b.note,1500),c.req.param('id')).run()
  return result.meta.changes?c.json({ok:true}):c.notFound()
})

desk.post('/requests/:id/receipt',async c=>{
  if(!mailReady(c.env))return c.json({error:'Falta configurar el remitente de Peperoncino.'},503)
  return c.json({state:await sendReceipt(c.env,c.req.param('id'))})
})
desk.delete('/requests/:id',async c=>{
  const result=await c.env.DB.prepare('DELETE FROM visitor_requests WHERE id=?').bind(c.req.param('id')).run()
  return result.meta.changes?c.json({ok:true}):c.notFound()
})
