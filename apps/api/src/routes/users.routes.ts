import { avatarUrlSchema, PLAYER_LEVELS } from '@racketpal/shared'
import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requireUser } from '../middleware/auth.js'
import { apiWriteRateLimiter } from '../middleware/rateLimit.js'
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js'
import * as userService from '../services/user.service.js'

export const usersRouter = Router()

const userIdParamSchema = z.object({ id: z.string().uuid() })

const listUsersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
})

const updateRegisteredUserSchema = z.object({
  avatarUrl: avatarUrlSchema.nullable().optional(),
  playerLevel: z.enum(PLAYER_LEVELS).nullable().optional(),
})

const notifySessionSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1).max(200),
  sessionIds: z.array(z.string().uuid()).min(1).max(20),
  message: z.string().trim().max(500).optional(),
})

usersRouter.use(requireUser, requireAdmin)

usersRouter.get('/', validateQuery(listUsersQuerySchema), async (_req, res) => {
  const { search } = res.locals.validatedQuery as z.infer<typeof listUsersQuerySchema>
  const data = await userService.listRegisteredUsers(search)
  res.status(200).json(data)
})

usersRouter.patch(
  '/:id',
  validateParams(userIdParamSchema),
  validateBody(updateRegisteredUserSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof userIdParamSchema>
    const data = await userService.updateRegisteredUser(id, req.body)
    res.status(200).json(data)
  },
)

usersRouter.post(
  '/:id/transfer-admin',
  validateParams(userIdParamSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof userIdParamSchema>
    const data = await userService.transferAdminRole(req.authUser!.id, id)
    res.status(200).json(data)
  },
)

usersRouter.post(
  '/notify-session',
  apiWriteRateLimiter,
  validateBody(notifySessionSchema),
  async (req, res) => {
    const data = await userService.sendSessionRegistrationNotifications(req.authUser!.id, req.body)
    res.status(200).json(data)
  },
)
