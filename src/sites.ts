import {application} from './index'
import type {Env} from './routes/visitors'
const app=application(true)
export default {
  fetch(req:Request,env:Env,ctx:ExecutionContext) {
    return app.fetch(req,{...env,DB:env.DB,MIRKO_EMAIL:env.MIRKO_EMAIL,MONT_GATEWAY_SECRET:env.MONT_GATEWAY_SECRET,
      RECEIPT_API_KEY:env.RECEIPT_API_KEY, RECEIPT_FROM:env.RECEIPT_FROM, RECEIPT_REPLY_TO:env.RECEIPT_REPLY_TO,
      OPENAI_BASE_URL:'https://www.montcastell-ai.com/peperoncino-model',
      OPENAI_API_KEY: env.MONT_GATEWAY_SECRET||'', DEEPSEEK_API_KEY:''},ctx)
  }
}
