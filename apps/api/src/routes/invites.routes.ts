import { Router } from 'express'
import { z } from 'zod'
import { resolveParticipantActor } from '../middleware/auth.js'
import { validateParams } from '../middleware/validate.js'
import * as sessionService from '../services/session.service.js'

export const invitesRouter = Router()

const inviteTokenParamSchema = z.object({
  token: z.string().min(6).max(64),
})

invitesRouter.get(
  '/:token',
  validateParams(inviteTokenParamSchema),
  resolveParticipantActor,
  async (req, res) => {
    const { token } = res.locals.validatedParams as z.infer<typeof inviteTokenParamSchema>
    const data = await sessionService.getPublicInviteByToken(token, req.participantActor)
    res.status(200).json(data)
  },
)
