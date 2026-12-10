import { Hono } from 'hono'
import { apiRoutes } from './routes/api'
import { chatRoutes } from './routes/chat'
import { crmRoutes } from './routes/crm'
import { desk, intake, type Env } from './routes/visitors'
import { mainPage } from './pages/main'
import { inbox } from './pages/inbox'

export function application(trustedSitesIdentity = false) {
  const app = new Hono<{ Bindings: Env }>()
  app.get('/', c => c.redirect('https://www.montcastell-ai.com/peperoncino'))
  app.route('/service', intake)
  app.use('*', async (c,next) => {
    c.header('Cache-Control','private, no-store')
    c.header('X-Robots-Tag','noindex, nofollow')
    const email=c.env.MIRKO_EMAIL?.trim().toLowerCase()
    const user=trustedSitesIdentity && c.req.header('oai-authenticated-user-id')
    if(!user && trustedSitesIdentity && ['/mirko','/bandeja'].includes(c.req.path)) return c.redirect('/signin-with-chatgpt?return_to='+encodeURIComponent(c.req.path))
    if(!user || !email || c.req.header('oai-authenticated-user-email')?.trim().toLowerCase()!==email) return c.text('Este espacio está reservado a Mirko.',403)
    if(!['GET','HEAD'].includes(c.req.method) && c.req.header('origin')!==new URL(c.req.url).origin) return c.json({error:'Origen no válido'},403)
    await next()
  })
  app.route('/api/visitas',desk)
  app.route('/api',apiRoutes)
  app.route('/api/chat',chatRoutes)
  app.route('/api/crm',crmRoutes)
  app.get('/mirko',mainPage)
  app.get('/bandeja',c=>c.html(inbox))
  return app
}
// A generic Pages deployment must never trust visitor-supplied identity headers.
export default application()
