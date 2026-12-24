import {
  addGuestParticipantSchema,
  addSessionCourtSchema,
  createSessionSchema,
  rsvpSchema,
  SESSION_STATUSES,
  updateSessionCourtSchema,
  updateSessionSchema,
} from '@racketpal/shared'
import { Router } from 'express'
import { z } from 'zod'
import {
  requireAdmin,
  requireSessionAdmin,
  requireUser,
  resolveParticipantActor,
} from '../middleware/auth.js'
import { apiWriteRateLimiter } from '../middleware/rateLimit.js'
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js'
import * as courtService from '../services/court.service.js'
import * as rsvpService from '../services/rsvp.service.js'
import * as sessionService from '../services/session.service.js'

export const sessionsRouter = Router()

const sessionIdParamSchema = z.object({ id: z.string().uuid() })
const participantParamsSchema = z.object({
  id: z.string().uuid(),
  participantId: z.string().uuid(),
})
const sessionCourtParamsSchema = z.object({
  id: z.string().uuid(),
  sessionCourtId: z.string().uuid(),
})
const listSessionsQuerySchema = z.object({
  status: z.enum(SESSION_STATUSES).optional(),
  groupId: z.string().uuid().optional(),
})
const promoteBodySchema = z.object({
  expandIfFull: z.boolean().optional().default(true),
})
const updateParticipantPaymentStatusSchema = z.object({
  paymentStatus: z.enum(['paid', 'pending', 'unpaid']),
})
const deleteCourtQuerySchema = z.object({
  reduceMaxPlayers: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

// --- Authenticated Session List & Create ---
sessionsRouter.get('/', requireUser, validateQuery(listSessionsQuerySchema), async (req, res) => {
  const query = res.locals.validatedQuery as z.infer<typeof listSessionsQuerySchema>
  const data = await sessionService.listUserSessions(req.authUser!.id, query)
  res.status(200).json(data)
})

sessionsRouter.post(
  '/',
  requireUser,
  requireAdmin,
  validateBody(createSessionSchema),
  async (req, res) => {
    const data = await sessionService.createSession(req.authUser!.id, req.body)
    res.status(201).json(data)
  },
)

// --- Session Detail (Signed-In User OR Guest Token) ---
sessionsRouter.get(
  '/:id',
  validateParams(sessionIdParamSchema),
  resolveParticipantActor,
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof sessionIdParamSchema>
    const data = await sessionService.getSessionDetail(id, req.participantActor)
    res.status(200).json(data)
  },
)

// --- Update Session (Organizer Only) ---
sessionsRouter.patch(
  '/:id',
  validateParams(sessionIdParamSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(updateSessionSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof sessionIdParamSchema>
    const data = await sessionService.updateSession(id, req.body)
    res.status(200).json(data)
  },
)

// --- RSVP & Fixed-Cap FIFO Waitlist (Authenticated Members Only) ---
sessionsRouter.post(
  '/:id/rsvp',
  apiWriteRateLimiter,
  validateParams(sessionIdParamSchema),
  requireUser,
  validateBody(rsvpSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof sessionIdParamSchema>
    const data = await rsvpService.submitRsvp(id, req.authUser!.id, req.body)
    res.status(200).json(data)
  },
)

// --- Add One-Off Guest (Admin / Organizer Only) ---
sessionsRouter.post(
  '/:id/guests',
  apiWriteRateLimiter,
  validateParams(sessionIdParamSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(addGuestParticipantSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof sessionIdParamSchema>
    const data = await rsvpService.addGuestParticipant(id, req.body)
    res.status(201).json(data)
  },
)

sessionsRouter.post(
  '/:id/waitlist/:participantId/promote',
  validateParams(participantParamsSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(promoteBodySchema),
  async (req, res) => {
    const { id, participantId } = res.locals.validatedParams as z.infer<
      typeof participantParamsSchema
    >
    const data = await rsvpService.promoteWaitlistedParticipant(
      id,
      participantId,
      req.body.expandIfFull,
    )
    res.status(200).json(data)
  },
)

sessionsRouter.patch(
  '/:id/participants/:participantId/payment-status',
  validateParams(participantParamsSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(updateParticipantPaymentStatusSchema),
  async (req, res) => {
    const { id, participantId } = res.locals.validatedParams as z.infer<
      typeof participantParamsSchema
    >
    const data = await rsvpService.updateParticipantPaymentStatus(
      id,
      participantId,
      req.body.paymentStatus,
    )
    res.status(200).json(data)
  },
)

sessionsRouter.delete(
  '/:id/participants/:participantId',
  validateParams(participantParamsSchema),
  requireUser,
  requireSessionAdmin('id'),
  async (_req, res) => {
    const { id, participantId } = res.locals.validatedParams as z.infer<
      typeof participantParamsSchema
    >
    const data = await rsvpService.removeParticipant(id, participantId)
    res.status(200).json(data)
  },
)

// --- Dynamic "+ Add Court" Multi-Court Expansion ---
sessionsRouter.post(
  '/:id/courts',
  validateParams(sessionIdParamSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(addSessionCourtSchema),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof sessionIdParamSchema>
    const data = await courtService.addCourtToSession(id, req.authUser!.id, req.body)
    res.status(201).json(data)
  },
)

sessionsRouter.patch(
  '/:id/courts/:sessionCourtId',
  validateParams(sessionCourtParamsSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateBody(updateSessionCourtSchema),
  async (req, res) => {
    const { id, sessionCourtId } = res.locals.validatedParams as z.infer<
      typeof sessionCourtParamsSchema
    >
    const data = await courtService.updateSessionCourt(id, sessionCourtId, req.body)
    res.status(200).json(data)
  },
)

sessionsRouter.delete(
  '/:id/courts/:sessionCourtId',
  validateParams(sessionCourtParamsSchema),
  requireUser,
  requireSessionAdmin('id'),
  validateQuery(deleteCourtQuerySchema),
  async (_req, res) => {
    const { id, sessionCourtId } = res.locals.validatedParams as z.infer<
      typeof sessionCourtParamsSchema
    >
    const { reduceMaxPlayers } = res.locals.validatedQuery as z.infer<
      typeof deleteCourtQuerySchema
    >
    const data = await courtService.removeSessionCourt(id, sessionCourtId, reduceMaxPlayers)
    res.status(200).json(data)
  },
)
