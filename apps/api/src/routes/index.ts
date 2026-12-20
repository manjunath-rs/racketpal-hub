import { Router } from 'express'
import { authRouter } from './auth.routes.js'
import { courtsRouter } from './courts.routes.js'
import { groupsRouter } from './groups.routes.js'
import { healthRouter } from './health.routes.js'
import { invitesRouter } from './invites.routes.js'
import { notificationsRouter } from './notifications.routes.js'
import { sessionsRouter } from './sessions.routes.js'
import { usersRouter } from './users.routes.js'

export const v1Router = Router()

v1Router.use(healthRouter)
v1Router.use('/auth', authRouter)
v1Router.use('/users', usersRouter)
v1Router.use('/notifications', notificationsRouter)
v1Router.use('/groups', groupsRouter)
v1Router.use('/courts', courtsRouter)
v1Router.use('/sessions', sessionsRouter)
v1Router.use('/invites', invitesRouter)
