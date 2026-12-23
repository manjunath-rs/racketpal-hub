import { COURT_SURFACES, createCourtSchema, updateCourtSchema } from '@racketpal/shared'
import { Router } from 'express'
import { z } from 'zod'
import { requireAdmin, requireUser } from '../middleware/auth.js'
import { validateBody, validateParams, validateQuery } from '../middleware/validate.js'
import * as courtService from '../services/court.service.js'

export const courtsRouter = Router()

const courtIdParamSchema = z.object({ courtId: z.string().uuid() })
const listCourtsQuerySchema = z.object({
  groupId: z.string().uuid().optional(),
  surfaceType: z.enum(COURT_SURFACES).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

courtsRouter.use(requireUser)

courtsRouter.get('/', validateQuery(listCourtsQuerySchema), async (req, res) => {
  const query = res.locals.validatedQuery as z.infer<typeof listCourtsQuerySchema>
  const data = await courtService.listAccessibleCourts(req.authUser!.id, query)
  res.status(200).json(data)
})

courtsRouter.post('/', requireAdmin, validateBody(createCourtSchema), async (req, res) => {
  const data = await courtService.createCourt(req.authUser!.id, req.body)
  res.status(201).json(data)
})

courtsRouter.patch(
  '/:courtId',
  requireAdmin,
  validateParams(courtIdParamSchema),
  validateBody(updateCourtSchema),
  async (req, res) => {
    const { courtId } = res.locals.validatedParams as z.infer<typeof courtIdParamSchema>
    const data = await courtService.updateCourt(req.authUser!.id, courtId, req.body)
    res.status(200).json(data)
  },
)

courtsRouter.delete(
  '/:courtId',
  requireAdmin,
  validateParams(courtIdParamSchema),
  async (req, res) => {
    const { courtId } = res.locals.validatedParams as z.infer<typeof courtIdParamSchema>
    const data = await courtService.archiveCourt(req.authUser!.id, courtId)
    res.status(200).json(data)
  },
)
