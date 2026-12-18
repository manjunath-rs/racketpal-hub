import {
  createGroupSchema,
  updateGroupMemberSchema,
  updateGroupSchema,
} from '@racketpal/shared'
import { Router } from 'express'
import { z } from 'zod'
import { requireGroupAdmin, requireGroupMember, requireUser } from '../middleware/auth.js'
import { validateBody, validateParams } from '../middleware/validate.js'
import * as groupService from '../services/group.service.js'

export const groupsRouter = Router()

const uuidParamSchema = z.object({ id: z.string().uuid() })
const memberParamsSchema = z.object({ id: z.string().uuid(), memberId: z.string().uuid() })
const inviteCodeParamSchema = z.object({ inviteCode: z.string().min(4).max(64) })

groupsRouter.use(requireUser)

groupsRouter.get('/', async (req, res) => {
  const data = await groupService.listUserGroups(req.authUser!.id)
  res.status(200).json(data)
})

groupsRouter.post('/', validateBody(createGroupSchema), async (req, res) => {
  const data = await groupService.createGroup(req.authUser!.id, req.body)
  res.status(201).json(data)
})

groupsRouter.post(
  '/join/:inviteCode',
  validateParams(inviteCodeParamSchema),
  async (req, res) => {
    const { inviteCode } = res.locals.validatedParams as z.infer<typeof inviteCodeParamSchema>
    const data = await groupService.joinGroupByInviteCode(req.authUser!.id, inviteCode)
    res.status(200).json(data)
  },
)

groupsRouter.get(
  '/:id',
  validateParams(uuidParamSchema),
  requireGroupMember('id'),
  async (req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof uuidParamSchema>
    const data = await groupService.getGroupDetail(id, req.groupMembership!.role)
    res.status(200).json(data)
  },
)

groupsRouter.patch(
  '/:id',
  validateParams(uuidParamSchema),
  requireGroupAdmin('id'),
  validateBody(updateGroupSchema),
  async (_req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof uuidParamSchema>
    const data = await groupService.updateGroup(id, _req.body)
    res.status(200).json(data)
  },
)

groupsRouter.delete(
  '/:id',
  validateParams(uuidParamSchema),
  requireGroupAdmin('id'),
  async (_req, res) => {
    const { id } = res.locals.validatedParams as z.infer<typeof uuidParamSchema>
    const data = await groupService.deleteGroup(id)
    res.status(200).json(data)
  },
)

groupsRouter.patch(
  '/:id/members/:memberId',
  validateParams(memberParamsSchema),
  requireGroupAdmin('id'),
  validateBody(updateGroupMemberSchema),
  async (req, res) => {
    const { id, memberId } = res.locals.validatedParams as z.infer<typeof memberParamsSchema>
    const data = await groupService.updateGroupMember(id, memberId, req.body)
    res.status(200).json(data)
  },
)

groupsRouter.delete(
  '/:id/members/:memberId',
  validateParams(memberParamsSchema),
  requireGroupMember('id'),
  async (req, res) => {
    const { id, memberId } = res.locals.validatedParams as z.infer<typeof memberParamsSchema>
    const data = await groupService.removeGroupMember(
      id,
      memberId,
      req.authUser!.id,
      req.groupMembership!.role,
    )
    res.status(200).json(data)
  },
)
