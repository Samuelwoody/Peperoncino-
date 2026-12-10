import type {Env} from '../routes/visitors'

export function mailReady(env:Env) {
  return !!(env.RECEIPT_API_KEY && env.RECEIPT_FROM && env.RECEIPT_REPLY_TO)
}
// The customer's explicit request authorizes one service reply, independently of marketing.
export async function sendReceipt(env:Env,id:string){
  if(!mailReady(env))return 'sin remitente'
  const r=await env.DB.prepare(`UPDATE visitor_requests SET receipt_state='procesando',receipt_started=CURRENT_TIMESTAMP
    WHERE id=? AND email NOT LIKE '%.invalid' AND created_at>=datetime('now','-23 hours')
    AND (receipt_state IN ('pendiente','reintentar') OR (receipt_state='procesando' AND receipt_started<datetime('now','-10 minutes')))
    RETURNING id,email,kind,details`).bind(id).first<any>()
  if(!r)return 'sin envío pendiente'
  try{
    const d=JSON.parse(r.details)
    const text:Record<string,string>={
      mesa:`Recibimos tu solicitud de mesa para ${d.people||''} personas el ${d.date||''} a las ${d.time||''}, hora de Traslasierra. Mirko revisará la disponibilidad y te responderá para confirmarla.`,
      pasta:'Recibimos la consulta de tu negocio. Mirko revisará la variedad, la cantidad y la localidad de entrega para prepararte una propuesta. Podés responder a este correo si querés añadir algún detalle.',
      consulta:'Tu pregunta ya está en la bandeja de Mirko. Podés responder a este correo para ampliar la información.',
      novedades:'Recibimos tu solicitud de novedades. Respondé a este correo si querés confirmar que esta dirección es tuya y te interesa recibirlas.'
    }
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RECEIPT_API_KEY,'Content-Type':'application/json','Idempotency-Key':'peperoncino-receipt/'+r.id},body:JSON.stringify({from:env.RECEIPT_FROM,reply_to:env.RECEIPT_REPLY_TO,to:[r.email],subject:'Peperoncino · Recibimos tu solicitud',text:`Ciao,\n\n${text[r.kind]}\n\nTu referencia: ${r.id}\n\nSora Lella · Peperoncino Pasta Lab`}),signal:AbortSignal.timeout(10000)})
    const data=await response.json() as {id?:string}
    if(!response.ok||!data?.id)throw Error('delivery')
    await env.DB.prepare("UPDATE visitor_requests SET receipt_state='aceptado por correo' WHERE id=?").bind(id).run()
    return 'aceptado por correo'
  }catch{
    await env.DB.prepare("UPDATE visitor_requests SET receipt_state='reintentar' WHERE id=? AND receipt_state='procesando'").bind(id).run()
    return 'reintentar'
  }
}
