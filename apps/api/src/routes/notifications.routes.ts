import { Router } from 'express'
import { z } from 'zod'
import { requireUser } from '../middleware/auth.js'
import { validateParams } from '../middleware/validate.js'
import * as userService from '../services/user.service.js'

export const notificationsRouter = Router()

const notificationIdParamSchema = z.object({ id: z.string().uuid() })

notificationsRouter.get('/', requireUser, async (req, res) => {
  const data = await userService.listUserNotifications(req.authUser!.id)
  res.status(200).json(data)
})

notificationsRouter.post('/read-all', requireUser, async (req, res) => {
  const data = await userService.markAllNotificationsRead(req.authUser!.id)
  res.status(200).json(data)
})

notificationsRouter.patch(
  '/:id/read',
  requireUser,
  validateParams(notificationIdParamSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof notificationIdParamSchema>
    const data = await userService.markNotificationRead(req.authUser!.id, id)
    res.status(200).json(data)
  },
)
