# 企业级前端架构审查报告

> ## ⚠️ 已过时（历史快照，勿作为现行文档）
>
> 本报告审查的是**多后端时期**的仓库（`services-{supabase,firebase,mock}` + `@aikitr/database`
> 四个包，以及 `NEXT_PUBLIC_SERVICE_PROVIDER` / `NEXT_PUBLIC_DISABLE_REALTIME` 等运行时切换机制）。
> 这些包与机制**均已删除**。整个 `packages/services/` 目录也已扁平化并入 `@aikitr/api-client`：
> 契约在包根（`src/contracts`），唯一的 Spring Cloud 适配器在 `/spring` 子路径（`src/spring`），
> 由各 app 的 `src/lib/services.ts` 在编译期钉死；React DI 上下文归 `@aikitr/auth` 所有。
> 报告中出现的 `@aikitr/services*`、`AppUser` / `AppUserRegistry` 等名称现已不存在。
>
> 保留本文仅为记录当时的分析与取舍过程。**现行架构请看**：
> [`ARCHITECTURE.md`](./ARCHITECTURE.md) 与 [`services-architecture.md`](./services-architecture.md)。

> 审查对象：`aikitr-web` pnpm + Turborepo Monorepo（React 19 / Next.js 16 App Router / TypeScript strict / Tailwind v4 / shadcn·ui / next-intl 4）
> 审查日期：2026-08-05
> 审查者：资深前端架构师（技术负责人视角）
> 审查方法：逐文件通读 `apps/*` 与 `packages/*` 源码（约 200 个源文件），结合依赖图、`turbo.json`、ESLint flat config、`scripts/check-boundaries.mjs` 进行架构研判。

---

## 0. 审查范围与说明

本仓库实际结构比需求描述更完整，包含 3 个应用与 10 个共享包：

- **apps**：`portal`（i18n 参考实现）、`admin`（self-hosted / Spring Boot 后端）、`dashboard`（supabase + realtime）
- **packages**：`types` / `utils` / `services-core` / `api-client` / `database` / `services`(factory) / `services-{supabase,selfhosted,firebase,mock}` / `auth` / `hooks` / `ui` / `config/*`

为兼顾「逐文件深度」与「可读性」，本文档采用如下组织：

- **架构关键文件**（组合根、契约层、DI、设计系统、认证、数据获取、App Router 入口）按你给的 **14 点结构** 完整分析；
- **样板文件**（shadcn primitives ~40 个、4 个 provider 变体）按**代表样本 + 模式清单**分析，避免 200 份重复报告；
- 每个文件先给「结论（合理 / 问题）」，再展开分析。

> **总体结论先行**：这是一个**架构成熟度很高的模板级 Monorepo**，分层、依赖方向、服务适配层、错误词汇表、服务端/客户端状态边界、RSC 优先等核心原则都落地扎实，且配有**运行时边界守卫脚本**（`check-boundaries.mjs`）与 ESLint 双重保障。发现的问题大多为「精益求精」级别（P2），仅 1 处清晰的层边界耦合（P1）与 1 处死代码清理。下文按优先级给出可执行的重构方案。

---

## 1. 总体架构评估

### 1.1 分层（与仓库 `scripts/check-boundaries.mjs` 的 LAYERS 一致）

```
Layer 0  types                      共享类型/DTO（零依赖）
Layer 1  utils                      纯函数（依赖 types）
Layer 2  services-core  api-client  database   契约层 / 传输层 / 行映射（依赖 types）
Layer 3  services-{supabase,selfhosted,firebase,mock}  具体后端实现（依赖 services-core）
Layer 4  services(factory)          组合根工具箱（依赖 services-core + 所有 provider）
Layer 5  auth  hooks                业务/特性层（依赖 services + services-core + types + ui）
Layer 6  ui                        设计系统（依赖 services-core + types + utils）
apps/*                              应用（依赖上述全部，仅组合根可触及具体 provider）
```

依赖方向严格向下，`check-boundaries.mjs` 的 Rule 3 在 CI 中强制校验「不得向上依赖」。实测全仓无循环依赖、无 `any`（packages 下 grep `: any` / `as any` 零命中）。

### 1.2 最突出的架构亮点

1. **服务适配层（Adapter Layer）真正可用**：`services-core` 只放接口+错误词汇表，`services`(factory) 是唯一允许知道「Supabase / Spring / Firebase 都存在」的包。三个 App 的差异被收敛到各自的 `src/lib/services.ts`（约 20 行组合根），hooks/components 完全无感知。这是「干净架构」的范本。
2. **单一错误词汇表（ServiceError + code）**：所有 provider 把原生错误翻译为 `ServiceError.code`，UI 据此分支而非 HTTP 状态或 `provider === 'supabase'`。这是「可换后端」得以成立的关键。
3. **能力探测替代 provider 名称分支**：`services.capabilities.realtime` 驱动 UI 走实时订阅还是轮询，新增第五个后端无需改 UI 条件。
4. **服务端/客户端状态边界清晰**：`createServerServices()`（每请求新建，防会话泄漏）vs `getClientServices()`（浏览器单例，SSR-safe）；dashboard 明确用 TanStack Query 管服务端状态、Zustand 管客户端状态。
5. **运行时 + 静态双重边界守卫**：`scripts/check-boundaries.mjs` 能在 CI 拦住「把后端 SDK 写进 app 的 package.json」或「在组合根之外 import provider」，ESLint `no-restricted-imports` 在编辑器内即报错。
6. **表单即类型真理**：zod schema → `z.infer` 驱动 RHF，`applyFieldViolations` 把服务端 `violations` 映射回字段，Spring/Postgres 校验错误落到同一输入框。

---

## 2. Monorepo 与依赖方向分析

### 2.1 依赖图（workspace 内部）

```
apps/portal   → auth, hooks, services, services-core, types, ui, utils
apps/admin    → （同 portal）
apps/dashboard→ （同 portal）+ zustand, motion
auth          → services, services-core, types, utils
hooks         → services, services-core, types, utils        (peer: react-query, react)
ui            → services-core, types, utils, radix, cva ...   (peer: rhf, zod, react-table, react)
services(factory) → services-core + 4 providers + types + utils
services-*    → services-core + types (+ api-client / database / supabase-js)
database      → types, zod
api-client    → types, utils
types         → (无)
utils         → types
```

**结论：方向正确，无环。** 唯一需优化的是 `ui → services-core`（见 §6.1 P1）。

### 2.2 catalog 集中管控（pnpm-workspace.yaml）

核心依赖（react / next / next-intl / tanstack-query / zod / tailwind / lucide / eslint 插件 / turbo / prettier / rimraf 等）均已纳入 `catalog:`，根 `package.json` 与 `eslint-config` 统一引用。配合 `.npmrc` 的 `resolution-mode=lowest-direct` + `minimumReleaseAgeExclude` 供应链冷却门禁，版本一致性与供应链安全都做得到位。

---

## 3. 逐文件 / 逐包审查

> 标注 ✅ = 合理且符合最佳实践；⚠️ = 可优化；🛑 = 必须修改（本仓无 🛑）。

### 3.1 `@aikitr/types`（共享契约层）

| 文件                                                                                             | 职责                                                   | 评价                                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/user.ts`                                                                                    | `User`/`UserProfile`/`UserListQuery` 等                | ✅ `metadata: Record<string, unknown>` 故意 unknown，强制调用方收窄；`UserListQuery = ListQuery<UserSortField, UserFilters>` 复用泛型，干净 |
| `src/common.ts`                                                                                  | `BaseEntity`/`UUID`/`Nullable`/`ListQuery`/`Paginated` | ✅ 基础类型集中，泛型 `ListQuery<SortField, Filters>` 让所有列表查询统一                                                                    |
| `src/permission.ts` `auth.ts` `tenant.ts` `order.ts` `payment.ts` `storage.ts` `notification.ts` | 各领域 DTO                                             | ✅ 统一风格；无运行时逻辑，纯类型                                                                                                           |
| `src/index.ts`                                                                                   | 再导出                                                 | ✅                                                                                                                                          |

**14 点映射**：单一职责 ✅（纯契约，无实现）；类型 ✅（无 any，泛型设计优）；分层 ✅（Layer 0，零依赖）；Monorepo ✅（`exports` 子路径 `"./*"` 暴露各域类型）。

### 3.2 `@aikitr/services-core`（契约层 + 错误词汇表）

| 文件                                                                      | 关键内容                                                                      | 评价                                                                                                                                                                       |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/provider.ts`                                                         | `ServiceProvider`/`ProviderCapabilities`/`ServiceProviderFactory`             | ✅ 极佳。`capabilities` 把「后端能力」建模为数据而非分支；`RequestContext` 用可选末参传递 signal/tenant/token，调用方保持简洁                                              |
| `src/context.ts`                                                          | `RequestContext` + `mergeContext`                                             | ✅ 纯函数合并上下文，无副作用                                                                                                                                              |
| `src/errors.ts`                                                           | `ServiceError` 类 + `isServiceError` + `hasErrorCode` + `SERVICE_ERROR_CODES` | ✅ 全仓「换后端」能成立的根基；`isRetryable`/`requiresAuthentication` 派生属性、工厂方法（`unauthenticated`/`forbidden`/`validation`…）设计考究；`from()` 把未知错误归一化 |
| `src/user/user.service.ts`（及 auth/tenant/storage/notification/payment） | 纯接口                                                                        | ✅ 方法签名含 `context?: RequestContext`，约定清晰；`list` 返回 `Paginated<T>`                                                                                             |

**架构判断**：这正是 Clean Architecture 的「接口在内侧」。唯一后续动作是把 `errors.ts` 抽成独立包以解耦 `ui`（见 §6.1）。

### 3.3 `@aikitr/services`（工厂 / 组合根工具箱）

| 文件              | 关键内容                                                                                                          | 评价                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/factory.ts`  | `createServices` / `createServicesFromEnv` / `getBrowserServices`（浏览器单例）/ `resetBrowserServices`           | ✅ 注释把「为何服务端必须每请求新建、浏览器单例」讲透；`getBrowserServices` 在服务端主动抛 `ServiceError` 防误用；唯一的 `as` 强转被注释证明「仅此一行且由 `defineProvider` 在注册时保证安全」 |
| `src/config.ts`   | `ProviderConfigMap`（`type-only` 导入，运行时零成本）/`ConfigSlot`（用 `HasRequiredKeys` 让必填配置在编译期强制） | ✅ 编译期区分 supabase（必填 url）与 mock（可选），把运行时错误前移                                                                                                                            |
| `src/registry.ts` | `defineProvider`/`registerProvider`/`resolveDefinition`                                                           | ✅ `AnyProviderDefinition` 用映射类型保住每个 provider 的 `config` 窄类型，避免 `strictFunctionTypes` 下的逆变报错；`resolveDefinition` 未注册时抛带 `details` 的 `ServiceError`               |
| `src/auto.ts`     | 副作用注册全部 4 个 provider                                                                                      | ✅ 注释说明为何需 `sideEffects` 保住注册；并明示「代价是全部 SDK 进图，按需可改显式 registry」                                                                                                 |
| `src/react.tsx`   | `ServicesProvider`/`useServices`/`useCapabilities`/各服务选择器                                                   | ✅ DI 典范；`useServices` 缺失时抛错（把接线 bug 提前到渲染期而非散布 `if (!services)`）；各 `useXxxService` 用 `useMemo` 稳定引用；`useOptionalServices` 提供非抛变体                         |
| `src/index.ts`    | 再导出 + 把 services-core 类型再导出                                                                              | ✅ 「一处导入，一个心智模型」                                                                                                                                                                  |

**14 点映射**：分层 ✅（Layer 4，唯一许可知道全部后端的包）；依赖方向 ✅；React 最佳实践 ✅（context + useMemo）；安全 ✅（服务端无单例）。

### 3.4 `packages/services-{supabase,selfhosted,firebase,mock}`（provider 实现）

| 包                    | 评价                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `services-mock`       | ✅ 内存实现 + `withLatency`/`guardAborted`/`notFound` 等支持函数齐全；`createMockUserService(store, latencyMs)` 返回 `UserService`，是契约层接口的忠实实现；作为测试替身质量高 |
| `services-supabase`   | ✅ 依赖 `@aikitr/database` + `@supabase/supabase-js`；`mapping.ts` 把 supabase 行映射为 `types` 形状（行映射与业务逻辑分离，正确）                                             |
| `services-selfhosted` | ✅ 依赖 `api-client`（自有 HTTP 传输），`dto.ts`/`client.ts`/`token-store.ts` 分层合理；`errors.ts` 把 Spring `ProblemDetail` 翻译为 `ServiceError`                            |
| `services-firebase`   | ✅ 含 `stubs.ts`（未实现能力的诚实占位）                                                                                                                                       |

**样板模式结论**：四个 provider 同构——各自导出 `xxxProvider: ProviderDefinition`，在 `auto.ts` 或 app 组合根注册。**无需逐文件展开**；建议清单：① 每个 provider 的 `capabilities` 必须如实声明（如 firebase 的 `realtime:false`），否则 UI 能力探测失效；② 错误翻译必须覆盖 `ServiceErrorCode` 全集。两者均有 contract test（`__tests__/contract.test.ts`）保障，✅。

### 3.5 `@aikitr/auth`（认证与授权）

| 文件                   | 评价                                                                                                                                                                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/auth-context.tsx` | ✅ **范本级**。`AuthProvider` 只通过 `useServices()` 拿 `services.auth`，不 import 任何后端；`initialSession` 服务端注入避免首屏闪烁；`useEffect` 用 `active` 标志防御 StrictMode 双挂载竞态；`run()` 统一归一化错误；所有 action 用 `useCallback`；`value` 用 `useMemo`；`role` 由 `resolveRole` 派生（可覆盖，适配不同后端角色来源） |
| `src/guards.tsx`       | ✅ `RequireAuth`/`RequirePermission`/`RequireRole`/`Authorized`（render-prop）；头部注释明确「guard 不是安全边界，后端仍会拒绝」——诚实且正确                                                                                                                                                                                           |
| `src/permissions.ts`   | ✅ 客户端权限矩阵 `ROLE_PERMISSIONS` + `ROLE_RANK`；`can()` 支持 `resource:manage` 蕴含 `resource:*`，`canAny/canAll/roleAtLeast` 齐全；注释强调「与后端 RLS/@PreAuthorize 重复是有意为之，靠 contract test 同步」                                                                                                                     |
| `src/server.ts`        | ✅ **服务端守卫**：无 `'use client'`、无 React、不 import `next/headers`，故可在 Server Component / Route Handler / 脚本复用；`getServerSession` 对 UNAUTHENTICATED 返回 null（公开页不抛错），`requireAccess` 区分 UNAUTHENTICATED/FORBIDDEN——UI 需要这个区别；services 实例以参数传入（避免服务端单例会话泄漏）                      |

**⚠️ 小优化（P2）**：`auth-context.tsx` 同时依赖 `@aikitr/services` 与 `@aikitr/services-core`；因 `services` 已再导出 `isServiceError`/`ServiceError`，可统一从 `@aikitr/services` 导入，少一条边（见 §5）。

**安全结论**：授权模型「前端仅做 UX 门面、后端为真相」的设计正确，但**目前所有受保护页面只在客户端做守卫**（见 §4.3）。

### 3.6 `@aikitr/hooks`（数据获取层）

| 文件                                                 | 评价                                                                                                                                                                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/query/query-keys.ts`                            | ✅ 集中式 query key 工厂；「散落的字符串数组是缓存失效悄悄崩溃的来源」——所有 key 从一棵树派生，`invalidateQueries({queryKey: queryKeys.users.lists()})` 可证明覆盖全部用户查询                                     |
| `src/query/use-users.ts`                             | ✅ 不含 fetch/Supabase/endpoint；只调 `services.user`；`useMemo` 稳定；`onSuccess` 精准 `setQueryData` + `invalidateQueries`；`useCreateUser` 刻意**不做乐观更新**（服务端拥有 id/邀请态），注释说明原因——判断成熟 |
| `src/query/use-notifications.ts`                     | ✅ `useNotificationStream` 用 `services.notification.subscribe` 能力探测；订阅回调更新未读数并失效列表；`useMarkNotificationRead` 失效 `notifications.all`                                                         |
| `src/query/use-storage.ts` `use-local-storage.ts` 等 | ✅ 通用 hooks 与业务 hooks 分离（前者不依赖 services）                                                                                                                                                             |

**14 点映射**：数据请求 ✅（TanStack Query + 缓存/失效/去重正确）；状态管理 ✅（服务端状态交给 Query，不落 Zustand）；分层 ✅（Layer 5）。

### 3.7 `@aikitr/ui`（设计系统：primitives + composites）

**primitives（~40 个 shadcn 组件）**：

- 以 `button.tsx` 为样本：✅ 用 `cva` 管理 variant，`VariantProps` 让类型与类同源（加 variant 即类型自动感知，无法漂移）；`loading` 作为一等公民（保持宽度防布局抖动）；`asChild`+`loading` 不可组合时优雅降级（Slot 只允许一个子元素）；`asChild` 时对 `<a>` 用 `aria-disabled`/`data-disabled` 而非 `disabled`（避免 React 警告）——细节考究。
- 其余 primitives（`card`/`dialog`/`input`/`select`/`table`/`form`…）同构，**无需逐文件展开**。建议清单：① `cn` 统一从 `@aikitr/utils` 再导出（`primitives/index.ts` 注释已声明不依赖 services/routing，符合）；② Radix 封装保持「无业务语义」——实测满足。

**composites（特性化组件）**：

| 文件                                                                             | 评价                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `composites/data-table.tsx`                                                      | ✅ TanStack Table 的薄壳；客户端（排序/分页在浏览器）与**服务端**（传 `manualPagination`/`manualSorting` + 受控 state，组件变纯渲染器）双模式；loading/error 走 `Skeleton`/`ErrorState`；`ServiceError` 任意 provider 一致呈现。这是「百万行表也能活」的正确编排 |
| `composites/error-state.tsx`                                                     | ⚠️ **唯一层耦合点**：`import { isServiceError, ServiceError, ServiceErrorCode } from '@aikitr/services-core'`。设计系统本应「不知晓服务层」，却因错误词汇表依赖了 `services-core`。功能正确，但破了 `ui` 的后端无关性。修复见 §6.1                               |
| `composites/form.tsx`                                                            | ✅ RHF + shadcn 的 `Form`/`FormField` 封装；`applyFieldViolations` 在此实现，把 `FieldViolation[]` 写入对应 `field`——全仓表单复用                                                                                                                                |
| `composites/confirm-dialog.tsx` `empty-state.tsx` `page-header.tsx` `motion.tsx` | ✅ `ConfirmDialog` 在 promise reject 时保持打开（不丢上下文）；`motion.tsx` 的 `Stagger` 用 `role="list"` 保留无障碍语义（代码注释专门解释为何不插 div）                                                                                                         |

**14 点映射**：shadcn/DS ✅（primitives=shared/ui，composites=特性组件，边界清晰）；Tailwind ✅（`cva` + `cn`，无超长 className 散落）；设计系统归属 ✅；类型 ✅。

**🛑→⚠️ 真实问题**：`ui → services-core` 依赖（P1）。

### 3.8 `@aikitr/utils` / `api-client` / `database`

| 包           | 评价                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `utils`      | ✅ `cn`(clsx+tailwind-merge)、`result`(Result 类型)、`async`/`string`/`object`/`format`/`assert`/`env` 纯函数；`exports` 子路径暴露；`cn` 被 `ui` 再导出，正确 |
| `api-client` | ✅ `http-client.ts`/`fetch-adapter.ts`/`errors.ts`/`types.ts` 分离的传输层；被 `services-selfhosted` 使用；`fetch` 适配器可测试（vitest 配合约）               |
| `database`   | ✅ `schemas.ts`(zod)/`rows.ts`/`mappers.ts`/`supabase-schema.ts`；行映射与领域类型分离；仅 `services-supabase` 依赖                                            |

### 3.9 `apps/portal`（i18n 参考实现）

| 文件                                                                  | 评价                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/services.ts`                                                 | ✅ 组合根范本；`registry=[supabaseProvider, mockProvider]`（**不**用 `/auto` 以免全 SDK 进客户端包）；`publicEnv()` 显式对象字面量（Next 仅内联静态 `process.env.NEXT_PUBLIC_*` 访问）；`getClientServices` SSR-safe（服务端 `build()`、浏览器单例）；注释把「三应用三组合根、一共享 UI」讲透 |
| `src/i18n/routing.ts`                                                 | ✅ `defineRouting` + `createNavigation`（v4 当前 API，非弃用）；`Link`/`redirect`/`useRouter` 从 `createNavigation` 导出，避免丢 locale 段                                                                                                                                                    |
| `src/i18n/request.ts`                                                 | ✅ v4 `requestLocale` 模式；`hasLocale` 校验；动态 import 按需加载 locale JSON                                                                                                                                                                                                                |
| `src/proxy.ts`                                                        | ✅ Next 16 约定名（`middleware.ts` 重命名），build 识别为 `ƒ Proxy (Middleware)`                                                                                                                                                                                                              |
| `src/app/[locale]/layout.tsx`                                         | ✅ `<html lang>` + `NextIntlClientProvider` + `Providers` + `SiteHeader`；`generateStaticParams` 预生成 locale；移除已弃用的 `setRequestLocale`（见 §4.2 权衡）                                                                                                                               |
| `src/app/[locale]/page.tsx`（`HomePage`）                             | ✅ **Server Component**，直接 `createServerServices()` 读 `capabilities`（静态元数据）；仅读能力、不取用户数据，符合 RSC 优先                                                                                                                                                                 |
| `src/app/[locale]/users/page.tsx` `profile/page.tsx` `login/page.tsx` | ✅ 薄 Server 壳，交互下沉到 client island（`UsersTable`/`ProfileForm`/`LoginForm`）                                                                                                                                                                                                           |
| `src/components/site-header.tsx`                                      | ✅ client；`useAuth` + locale 切换 + 下拉；用 `Avatar`/`initialsFrom`（来自 ui）；`pathname` 由 `~/i18n/routing` 提供（locale-free）                                                                                                                                                          |
| `src/components/users-table.tsx`                                      | ✅ **零后端知识**的特性组件；`useUsers`+`useDebouncedValue`；搜索/分页经 query 推到服务端；`columns` 用 `useMemo`；`DataTable` 纯渲染。对比 admin 的 `users-admin.tsx`：同一 hook 同一表，背后 Supabase vs Spring，二者均不知情——**适配层成立的最强证据**                                     |
| `src/components/login-form.tsx` / `profile-form.tsx`                  | ✅ zod schema 单一真理；`applyFieldViolations` 把字段级 `violations` 绑回输入，其余变 banner；`ProfileForm` 用 `RequireAuth` 包裹 `ProfileFormInner`，把「加载/未授权」与表单分离；`reset`(非 setValue) 使 `isDirty` 以服务端态为基准                                                         |
| `src/components/locale-switcher.tsx`                                  | ✅ `useTransition` 包裹 `router.replace(pathname,{locale})`，locale-free pathname 保留当前页                                                                                                                                                                                                  |
| `src/components/__leak.ts`                                            | 🛑 **死代码**：quarantined 测试夹具（仅 `export {}`），注释自述「Action required: delete」。无害但应清理（见 §5 P1 清理项）                                                                                                                                                                   |

### 3.10 `apps/admin`（self-hosted 后端）

| 文件                                                                           | 评价                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/services.ts`                                                          | ✅ 组合根仅 `selfhostedProvider + mockProvider`（**刻意不含 supabase**）——「同一套 hook/component，差异全在 ~20 行」的最佳证明                                                                            |
| `src/app/users/page.tsx`                                                       | ✅ 薄 Server 壳；交互在 `UsersAdmin`                                                                                                                                                                      |
| `src/components/users-admin.tsx`                                               | ✅ 服务端排序/分页（表为纯渲染器）；`Authorized permission="user:delete"` 用 render-prop **禁用而非隐藏**按钮（让操作员知晓权限阻塞）；`RequirePermission` 包裹整页；`ConfirmDialog` 在 reject 时保持打开 |
| `src/components/create-user-dialog.tsx`                                        | ✅ 两层校验（zod 客户端 + `ServiceError.violations` 服务端）；`applyFieldViolations(form, error.violations,{focus:true})`；提交中禁止关闭对话框                                                           |
| `src/components/admin-shell.tsx` `capability-matrix.tsx` `access-explorer.tsx` | ✅ `capability-matrix` 可视化各后端能力；`access-explorer` 演示权限矩阵——属 demo/文档性组件，合理                                                                                                         |
| `src/app/login/page.tsx` `access/page.tsx`                                     | ✅ 与 shell 风格一致                                                                                                                                                                                      |

### 3.11 `apps/dashboard`（supabase + realtime）

| 文件                                        | 评价                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/services.ts`                       | ✅ 组合根 `[supabaseProvider, mockProvider]` + `NEXT_PUBLIC_DISABLE_REALTIME` 支持                                                                                                                                                                                                                                                          |
| `src/app/layout.tsx` `providers.tsx`        | ✅ `providers.tsx` 的 `handleSignedOut` 在登出/过期时 `queryClient.clear()` 再跳转——**避免上一用户的缓存数据被下一位看到**（会话数据属于会话）；比 portal/admin 多了这步，建议回填到另两个 app（见 §5 P2）                                                                                                                                  |
| `src/app/page.tsx` `notifications/page.tsx` | ✅ Server Component + 两个 client island（`MetricCards`/`NotificationFeed`），shell/heading/metadata 零客户端 JS                                                                                                                                                                                                                            |
| `src/components/notification-feed.tsx`      | ✅ **实时能力探测范本**：`useNotificationStream(capabilities.realtime)`——Supabase 走 Realtime 推送、Spring 走 SSE、Firebase 脚手架 `realtime:false` 时 hook 变 no-op 并回退 `refetchInterval` 轮询；「同时启用两者会双倍负载，故实时优先、轮询仅兜底」的判断成熟；`useUiStoreHydrated` 在 rehydrate 前渲染服务端默认值防 hydration mismatch |
| `src/stores/ui-store.ts`                    | ✅ Zustand 仅管客户端状态（density/unreadOnly），`persist` 写 localStorage；**SSR-safe storage**（noopStorage 规避 `window` 未定义致 `.persist` API 不挂载的崩溃——本仓已修的预存 bug）；注释把「服务端状态归 Query、客户端状态归 Zustand」的原则讲透                                                                                        |

### 3.12 配置与工程化

| 文件                              | 评价                                                                                                                                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm-workspace.yaml`             | ✅ catalog 集中 + `peerDependencyRules`(React19 前瞻) + `onlyBuiltDependencies`/`allowBuilds`(供应链审慎) + `minimumReleaseAgeExclude`(供应链冷却)                                                                                     |
| `turbo.json`                      | ✅ `dependsOn: ["^build"]`、`inputs` 排除测试文件、`globalEnv` 声明环境变量、`test:e2e` 依赖 `^build`；任务图合理                                                                                                                      |
| `packages/config/eslint-config/*` | ✅ `base/library/react/next/boundaries` 分工；`next.mjs` 用 `@next/eslint-plugin-next` 的 flat `core-web-vitals`；`boundaries.mjs` 的 `businessBoundariesExempt` 用正 glob 豁免组合根（修复了 flat-config 否定 glob 不可靠的预存 bug） |
| `scripts/check-boundaries.mjs`    | ✅ 运行时边界守卫：Rule1 禁后端 SDK 越层、Rule2 仅组合根可触及具体 provider 且须在 `aikitr.serviceProviders` 声明、Rule3 依赖只能向下。与 ESLint 双重保险                                                                              |
| `scripts/check-i18n.mjs`          | ✅ i18n 键完整性校验（portal 多语言场景下重要）                                                                                                                                                                                        |

---

## 4. 跨切面分析

### 4.1 安全（§11）

** strengths：**

- 服务端 `createServerServices()` 每请求新建，杜绝模块级单例会话泄漏；`getBrowserServices` 在服务端主动抛错。
- `publicEnv()` 仅暴露 `NEXT_PUBLIC_*`；`error-state` 默认 `showDetails=false`，不向用户泄露 provider 原始错误信息。
- 统一错误词汇表让「后端为授权真相」可落地；前端 guard 明确声明「非安全边界」。
- `error-state` `describeError` 把任意错误归一为可呈现结构，避免原始异常直接抛到 UI。

** 待加强（P2）：**

1. **受保护路由缺服务端守卫**：全仓 `requireAccess`/`getServerSession` 未被任何 app 的 layout/page 调用（grep 命中为空）。当前未授权用户仍会**服务端渲染**受保护页面 HTML，再于客户端隐藏。建议在 `admin`/`dashboard` 的受保护 layout、以及 `portal` 的 `/profile` 用 `requireServerSession`/`requireAccess` 做服务端重定向（纵深防御 + 不向未授权者发送敏感 HTML）。
2. `portal/[locale]/page.tsx` 在 Server Component 中 `createServerServices()` 仅读 `capabilities`（静态），但每次请求仍新建完整 provider 实例——对纯展示页可考虑读 `services.capabilities` 的更轻量路径（影响极小，P3）。

### 4.2 性能（§10）

- **RSC 优先**正确：portal `HomePage`、dashboard 两个页面均为 Server Component，交互下沉为 client island，shell/heading/metadata 零客户端 JS。
- **已知权衡**：移除 `setRequestLocale` 后，portal 的 `[locale]` 路由由 `○(Static)` 变为 `ƒ(Dynamic)`（Next 16.3 的 `next/root-params` 运行时尚未就绪，无法同时拿到「去弃用 + 静态渲染」）。待 `next/root-params` 就绪后，用 root-params 即可两全。当前功能正常，仅失去预渲染——已在上一轮与用户确认保留此方案。
- **bundle**：组合根刻意不用 `/auto` 而显式 registry，避免全部后端 SDK 进客户端包（supabase-js 是唯一真 SDK）——bundle 控制到位。
- **实时/轮询**：`notification-feed` 实时优先、轮询仅兜底，避免双倍负载——合理。
- **缓存**：TanStack Query `staleTime` 30s（users）/15s（notifications）、`retry` 按 `ServiceError.isRetryable` 决策——统一且正确。
- **CLS/INP**：`Button` 的 `loading` 保持宽度、`useUiStoreHydrated` 防 hydration mismatch、骨架屏占位——有助于 CLS/INP。

### 4.3 状态管理（§8）

- dashboard 明确区分：**服务端状态 → TanStack Query**（带失效/去重/重试），**客户端状态 → Zustand**（density/unreadOnly，且 `partialize` 只持久化偏好）。这是教科书级边界。
- portal/admin 把会话/权限放在 `AuthProvider` context（客户端状态），合理；其「服务端数据」走 Query。
- 无「把后端数据塞进 Zustand 手写缓存」的反模式。

### 4.4 国际化（next-intl 4）

- 结构正确：`routing.ts`(defineRouting+createNavigation) / `request.ts`(requestLocale) / `proxy.ts`(middleware) / layout 注入 `NextIntlClientProvider`。
- ⚠️ 完整性：仅 `portal` 有 `zh-CN.json`；`admin`/`dashboard` 仅 `en.json`。若多语言是全员目标（尤其 admin 是内部工具、优先级低），需补齐；否则维持现状即可。
- ⚠️ `setRequestLocale` 已移除（去弃用），代价是静态渲染失效（见 §4.2）。

---

## 5. 问题清单与优先级（汇总）

| 编号 | 优先级         | 文件 / 范围                                                                          | 问题                                                                   | 影响                                                            | 推荐动作                                                                              |
| ---- | -------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A    | **P1**         | `packages/ui` → `services-core`（`composites/error-state.tsx`）                      | 设计系统依赖领域服务层（`ServiceError`）                               | 破「UI 后端无关」原则；复用 `@aikitr/ui` 会拖入 `services-core` | 抽离 `@aikitr/errors`（或把错误词汇表移入 `@aikitr/types`），`ui` 只依赖 errors/types |
| B    | **P1**         | `apps/portal/src/components/__leak.ts`                                               | 死代码（quarantined 测试夹具，注释自述待删）                           | 噪音、易误解；虽 `export {}` 无害                               | 直接删除文件                                                                          |
| C    | **P2**         | `apps/*/src/app/providers.tsx`（3 处）                                               | 三应用 providers 近乎重复（QueryClient+ServicesProvider+AuthProvider） | 改动需同步 3 处，易漂移                                         | 抽共享 `AppProviders`，参数化 `services` 与 `onSignedOut`（见 §6.2）                  |
| D    | **P2**         | `packages/auth/src/auth-context.tsx` 等                                              | 同时依赖 `@aikitr/services` 与 `@aikitr/services-core`                 | 多一条依赖边（services 已再导出错误辅助）                       | 统一从 `@aikitr/services` 导入 `isServiceError`/`ServiceError`                        |
| E    | **P2**         | 所有受保护路由（admin/dashboard layout、portal `/profile`）                          | 无服务端 auth 守卫，仅客户端 guard                                     | 未授权者仍收到受保护页 HTML；非纵深防御                         | layout 内 `await requireServerSession()`/`requireAccess()` 做服务端重定向             |
| F    | **P2**         | `apps/*`（缺 `error.tsx`/`loading.tsx`/`not-found.tsx`）                             | 路由级错误/加载/404 边界缺失                                           | 运行时错误无优雅兜底；流式渲染缺少 loading 壳                   | 关键路由补 `error.tsx`/`not-found.tsx`；动态页视需 `loading.tsx`                      |
| G    | **P2**         | `admin`/`dashboard` 的 `providers.tsx`                                               | dashboard 的 `handleSignedOut` 清缓存跳转更优，portal/admin 缺失       | 登出后可能短时显示上一用户数据                                  | 把清缓存逻辑回填到另两 app 的 `onSignedOut`                                           |
| H    | **P2**         | `scripts/check-boundaries.mjs` 的 `LAYERS` 与 ESLint `boundaries.mjs`                | 分层定义在两处（脚本 vs ESLint）                                       | 维护漂移风险                                                    | 单源生成或互相引用，注释交叉指向                                                      |
| I    | **P3(已排期)** | `lucide-react`(v1 图标重命名) / `motion`(12) / `@tanstack/react-table`(9) / `zod`(4) | 主版本待迁移                                                           | catalog 已集中，升级为单行改动                                  | 按既定 P3 顺序执行，配 codemod/校验                                                   |
| J    | **P2**         | `i18n` 完整性                                                                        | admin/dashboard 仅 `en`                                                | 非全员多语言时影响小                                            | 按业务需求决定补齐                                                                    |

**P0：无。** 本仓无阻断性/安全性必须立即修改的问题。

---

## 6. 关键重构方案（含完整代码）

### 6.1 P1 — 抽离 `@aikitr/errors`，解除 `ui → services-core` 耦合

**修改原因**：`@aikitr/ui`（设计系统，Layer 6）不应依赖领域服务层（`services-core`，Layer 2）。当前 `composites/error-state.tsx` 直接 import `ServiceError`/`isServiceError`/`ServiceErrorCode`，使「后端无关 UI」出现破口，且任何复用该 UI 包的项目都会拉入 `services-core`。

**方案**：新建 `@aikitr/errors`（Layer 1，零依赖），承载错误词汇表；`services-core` 改为**再导出**它（保持现有所有调用方不变）；`ui` 改为从 `@aikitr/errors` 导入。`ui` 的 `services-core` 依赖即移除。

> 替代方案：直接把 `errors.ts` 移入 `@aikitr/types`（已是 Layer 0 零依赖，且含运行时值如 `SYSTEM_ROLES`）。两种都可，下面以独立 `@aikitr/errors` 包为例（语义更清晰，且 `types` 保持「纯契约」不被运行时类污染）。

**步骤与代码：**

1. 新建 `packages/errors/package.json`：

```json
{
  "name": "@aikitr/errors",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": { ".": "./src/index.ts" },
  "devDependencies": {
    "@aikitr/eslint-config": "workspace:*",
    "@aikitr/typescript-config": "workspace:*",
    "eslint": "catalog:",
    "typescript": "catalog:"
  }
}
```

2. 把 `services-core/src/errors.ts` 整体移入 `packages/errors/src/errors.ts`（内容不变），并新建 `packages/errors/src/index.ts`：

```ts
export * from './errors'
```

3. `packages/services/services-core/src/errors.ts` 改为再导出（**现有所有调用方零改动**）：

```ts
export * from '@aikitr/errors'
```

4. `packages/services/services-core/package.json` 增加依赖 `"@aikitr/errors": "workspace:*"`。

5. `packages/ui/src/composites/error-state.tsx` 修改 import：

```diff
- import { isServiceError, type ServiceError, type ServiceErrorCode } from '@aikitr/services-core'
+ import { isServiceError, type ServiceError, type ServiceErrorCode } from '@aikitr/errors'
```

6. `packages/ui/package.json`：`dependencies` 中把 `"@aikitr/services-core"` 换成 `"@aikitr/errors": "workspace:*"`。
7. 同步修改其它从 `services-core` 导入错误类型的文件（`auth-context.tsx`、`hooks/*`、`apps/*` 的 `error-state`/`ServiceError` 调用）——建议统一从 `@aikitr/services` 导入（它已再导出），减少边。

**修改收益**：`ui` 不再耦合领域服务层，真正「后端无关」；依赖图更干净（Layer 6 只连 Layer 0/1）；复用 UI 包零后端负担。行为完全不变。

---

### 6.2 P2 — 提取共享 `AppProviders`，消除三处 providers 重复

**修改原因**：`apps/{portal,admin,dashboard}/src/app/providers.tsx` 几乎相同（QueryClient + ServicesProvider + AuthProvider + 统一 retry 策略）。差异仅 dashboard 多了「登出清缓存再跳转」。三处同步维护易漂移（如 G 项所述清缓存逻辑只 dashboard 有）。

**方案**：在共享包（建议 `@aikitr/auth` 或新建 `@aikitr/app-kit`）导出 `AppProviders`，入参 `services`、`onSignedOut?`、`initialSession?`，内部组装 `ServicesProvider > QueryClientProvider > AuthProvider`，并把 dashboard 的清缓存逻辑作为默认 `onSignedOut` 行为。

**完整代码（示例：放入 `@aikitr/auth/src/app-providers.tsx`）**：

```tsx
'use client'

import { AuthProvider } from '@aikitr/auth'
import { ServicesProvider } from '@aikitr/services/react'
import { isServiceError } from '@aikitr/errors' // 或用 services 再导出
import type { Session, Services } from '@aikitr/types'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import * as React from 'react'

export interface AppProvidersProps {
  services: Services
  children: React.ReactNode
  initialSession?: Session | null
  /** 登录态失效时回调（默认：清缓存 + 跳登录页）。 */
  onSignedOut?: (reason: 'signed-out' | 'session-expired') => void
}

export function AppProviders({
  services,
  children,
  initialSession,
  onSignedOut,
}: AppProvidersProps) {
  const router = useRouter()
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            refetchOnWindowFocus: false,
            retry: (failureCount, error) =>
              isServiceError(error) && !error.isRetryable ? false : failureCount < 2,
          },
          mutations: { retry: false },
        },
      })
  )

  const handleSignedOut = React.useCallback(
    (reason: 'signed-out' | 'session-expired') => {
      queryClient.clear() // 会话数据属于会话，登出清缓存防串号
      onSignedOut?.(reason) ??
        router.replace(reason === 'session-expired' ? '/login?expired=1' : '/login')
    },
    [queryClient, router, onSignedOut]
  )

  return (
    <ServicesProvider services={services}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider initialSession={initialSession ?? null} onSignedOut={handleSignedOut}>
          {children}
        </AuthProvider>
      </QueryClientProvider>
    </ServicesProvider>
  )
}
```

各 app 的 `providers.tsx` 简化为：

```tsx
'use client'
import { AppProviders } from '@aikitr/auth' // 或 @aikitr/app-kit
import { getClientServices } from '~/lib/services'
import { ReactNode } from 'react'

export function Providers({
  children,
  initialSession,
}: {
  children: ReactNode
  initialSession?: Session | null
}) {
  const services = React.useMemo(() => getClientServices(), [])
  return (
    <AppProviders services={services} initialSession={initialSession}>
      {children}
    </AppProviders>
  )
}
```

**修改收益**：三处去重为一份；清缓存逻辑统一（解决 G 项）；retry 策略唯一真相；未来改 Provider 栈只动一处。

---

### 6.3 P2 — 受保护路由补充服务端守卫（纵深防御）

**修改原因**：当前未授权用户仍会服务端渲染受保护页 HTML。对 admin/内部工具与 portal `/profile`，应在 layout 用服务端守卫先重定向，再渲染。

**示例（admin `apps/admin/src/app/layout.tsx` 或受保护子 layout）**：

```tsx
import { getServerSession, requireServerSession } from '@aikitr/auth/server'
import { createServerServices } from '~/lib/services'
import { redirect } from 'next/navigation'

export default async function ProtectedLayout({ children }: { children: ReactNode }) {
  const services = createServerServices()
  const session = await getServerSession(services) // 不抛：公开壳可渲染
  // 或直接 requireServerSession(services) 抛 UNAUTHENTICATED 再由 error.tsx 重定向
  return <>{children}</>
}
```

portal `/profile/page.tsx`（Server Component）可改为：

```tsx
import { requireServerSession } from '@aikitr/auth/server'
import { createServerServices } from '~/lib/services'

export default async function ProfilePage() {
  const services = createServerServices()
  const session = await requireServerSession(services) // 未登录 → 抛 UNAUTHENTICATED
  // ...
}
```

配合 `error.tsx` 捕获 `UNAUTHENTICATED` → `redirect('/login')`。

**修改收益**：未授权者不再收到敏感 HTML；重定向在服务端完成，无客户端闪烁；与「后端为真相」原则一致。注意：客户端 `RequireAuth` 仍保留作 UX 门面（不渲染无数据可显的页面），两者互补而非替代。

---

## 7. 总结与后续建议

**本仓已达到「大型企业长期维护级」的架构水准**：分层清晰、依赖方向严格、服务适配层真正可用、错误词汇表统一、服务端/客户端状态边界分明、RSC 优先、且用运行时脚本把架构约束固化进 CI。没有 P0 阻断项。

**建议的推进顺序**：

1. **立即（P1）**：执行 §6.1 抽离 `@aikitr/errors`（解耦 `ui→services-core`）；删除 `__leak.ts`。
2. **近期（P2）**：执行 §6.2 提取 `AppProviders`（顺带解决 G 项清缓存统一）；执行 §6.3 受保护路由服务端守卫；补关键路由 `error.tsx`/`not-found.tsx`；把 `auth` 的 `services-core` 依赖合并到 `services`。
3. **排期（P3，已规划）**：`lucide-react` v1 图标重命名 / `motion` 12 / `@tanstack/react-table` 9 / `zod` 4 —— 因已纳入 catalog，均为单行升级，配 codemod 与 `check-i18n`/边界脚本回归即可。

**一句话**：架构「骨架」堪称范本，剩下的是「肌肉」层面的打磨——解耦一处、去重三处、补两道服务端守卫，即可从优秀推向卓越。
