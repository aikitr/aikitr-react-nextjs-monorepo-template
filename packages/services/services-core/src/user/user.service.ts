import type {
  CreateUserInput,
  Paginated,
  UpdateProfileInput,
  User,
  UserListQuery,
  UserProfile,
  UUID,
} from '@aikitr/types'

import type { RequestContext } from '../context'

export interface UserService {
  /** Profile of `userId`, or of the signed-in user when omitted. */
  getProfile: (userId?: UUID, context?: RequestContext) => Promise<UserProfile>

  updateProfile: (input: UpdateProfileInput, context?: RequestContext) => Promise<UserProfile>

  getById: (id: UUID, context?: RequestContext) => Promise<User>

  /** Throws `NOT_FOUND` rather than returning null: absence is exceptional here. */
  list: (query?: UserListQuery, context?: RequestContext) => Promise<Paginated<User>>

  create: (input: CreateUserInput, context?: RequestContext) => Promise<User>

  /** Soft delete. Providers that only support hard deletes document that. */
  remove: (id: UUID, context?: RequestContext) => Promise<void>
}
