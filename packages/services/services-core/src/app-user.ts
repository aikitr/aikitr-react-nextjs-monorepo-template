import type { User } from '@aikitr/types'

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  The app's pinned, backend-native user type.
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * ## The problem this solves
 *
 * Providers surface their **own** user shape — a Spring `UserDTO`, a Supabase
 * `UserProfile`, tomorrow a GraphQL `Viewer`. That is deliberate: forcing every
 * backend through one `BaseUser` is how a template acquires a domain model that
 * fits nobody.
 *
 * But the shared layers above (`@aikitr/hooks`, `<ServicesProvider>`) are
 * written once and compiled into every app. They need *a* user type, and it has
 * to be the one belonging to whichever backend that particular app pinned.
 * Making every hook generic (`useUsers<TUser>()`) pushes that ceremony to
 * hundreds of call sites for a value each app only ever chooses once.
 *
 * ## The mechanism
 *
 * Each app declares its choice exactly once, in a `.d.ts` at its root:
 *
 * ```ts
 * // apps/admin/src/types/services.d.ts
 * import type { UserDTO } from '@aikitr/services/selfhosted'
 *
 * declare module '@aikitr/services-core' {
 *   interface AppUserRegistry {
 *     user: UserDTO
 *   }
 * }
 * ```
 *
 * From then on `useProfile()` in that app returns `UserDTO`, `useUsers()`
 * returns `Paginated<UserDTO>`, and `useUser()` from `@aikitr/auth` returns
 * `UserDTO | null` — with no generics, no casts, and no mapping layer.
 *
 * ## Why this is safe across three apps in one repo
 *
 * Module augmentation is program-scoped, and each app is its own `tsc`
 * invocation with its own `tsconfig.json`. `apps/admin` resolves `AppUser` to
 * `UserDTO` while `apps/portal` resolves it to `UserProfile`, from the very
 * same `@aikitr/hooks` sources. A package type-checked on its own (no app, no
 * augmentation) falls back to the shared `User`, so `pnpm -F @aikitr/hooks
 * typecheck` keeps working.
 *
 * ## What this is *not*
 *
 * It is not a unified domain model sneaking back in. Nothing is mapped or
 * flattened: `AppUser` **is** the provider's native type, chosen by the app.
 * Provider packages never read it — they annotate their concrete shape
 * (`UserService<UserDTO>`) so a provider is always typed as itself, whatever
 * app happens to consume it.
 */
/**
 * The single field the shared layers are allowed to assume.
 *
 * Cache keys, list reconciliation and `setQueryData` all need to address one
 * user out of many; without an identifier there is nothing to address it by.
 * Every backend already has one — Supabase a uuid, Spring a `String` id,
 * Firebase a `uid` — so requiring it costs no adapter work.
 *
 * Note what is *not* here: no `email`, no `displayName`, no `status`, no
 * `metadata`. Those differ across backends (Spring's `UserDTO` carries
 * `attributes`, not `metadata`; its `status` is an unvalidated `string`), and
 * a shared layer that assumed them would be a unified domain model wearing a
 * different hat. Components that need such a field read it from the concrete
 * type their app pinned, and take the narrowing on themselves.
 */
export interface IdentifiableUser {
  readonly id: string
}

/**
 * The empty body is the point: apps fill it in via `declare module`. A
 * placeholder member would become part of every augmentation's required shape.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type -- augmentation target, intentionally empty
export interface AppUserRegistry {}

/**
 * `AppUserRegistry['user']` when the app declared one, otherwise `User`.
 *
 * The conditional (rather than `AppUserRegistry['user']` directly) is what
 * keeps the un-augmented case compiling: indexing an empty interface is an
 * error, inferring from it simply falls through to the default.
 *
 * `infer TUser extends IdentifiableUser` applies the floor above. A registered
 * type that has no `id` fails the constraint and the conditional resolves to
 * `User` instead — the app then sees mismatches at its composition root, where
 * `ServiceProvider<ItsOwnUser>` no longer satisfies `ServiceProvider<AppUser>`.
 * That is a deliberately loud place to find out.
 */
export type AppUser =
  AppUserRegistry extends { user: infer TUser extends IdentifiableUser } ? TUser : User
