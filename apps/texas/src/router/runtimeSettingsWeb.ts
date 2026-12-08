/**
 * Web 管理端：游戏进程内运行时参数（与 `POST /api/client/game/setRuntimeConfig` 同源）。
 */
import router from './instance'
import response from '../utils/response'
import { apiPrefixWeb } from '../config'
import { assertWebAdmin } from './webAuth'
import combinePath from '../utils/combinePath'
import { HTTP_STATUS } from '../constants/httpStatus'
import { squidConfigFieldDefinitions } from '../utils/squidGameConfigMeta'
import { runtimeConfigFieldDefinitions } from '../utils/gameRuntimeConfigMeta'
import {
  squidGameConfig,
  type SquidGameConfigPatch
} from '../utils/squidGameConfig'
import {
  gameRuntimeConfig,
  type GameRuntimeConfigPatch
} from '../utils/gameRuntimeConfig'

const base = combinePath(apiPrefixWeb)('/system/runtime-settings')

router.post(base('/detail'), async (ctx) => {
  if ((await assertWebAdmin(ctx)) == null) return
  response.success(
    ctx,
    {
      snapshot: gameRuntimeConfig.getFullSnapshot(),
      fields: runtimeConfigFieldDefinitions,
      squidSnapshot: squidGameConfig.getSnapshot(),
      squidFields: squidConfigFieldDefinitions
    },
    'ok'
  )
})

router.post(base('/update'), async (ctx) => {
  if ((await assertWebAdmin(ctx)) == null) return
  const body = (ctx.request.body ?? {}) as GameRuntimeConfigPatch &
    SquidGameConfigPatch

  const runtimeKeys = new Set(runtimeConfigFieldDefinitions.map((f) => f.key))
  const squidKeys = new Set(squidConfigFieldDefinitions.map((f) => f.key))
  const runtimePatch: GameRuntimeConfigPatch = {}
  const squidPatch: SquidGameConfigPatch = {}
  for (const [k, v] of Object.entries(body)) {
    if (runtimeKeys.has(k as keyof GameRuntimeConfigPatch)) {
      (runtimePatch as Record<string, unknown>)[k] = v
    }
    if (squidKeys.has(k as keyof SquidGameConfigPatch)) {
      (squidPatch as Record<string, unknown>)[k] = v
    }
  }

  if (
    Object.keys(runtimePatch).length === 0 &&
    Object.keys(squidPatch).length === 0
  ) {
    response.error(ctx, HTTP_STATUS.BAD_REQUEST, '请至少传入一个字段')
    return
  }

  if (Object.keys(runtimePatch).length > 0) {
    const runtimeResult = gameRuntimeConfig.applyPatch(runtimePatch)
    if (!runtimeResult.ok) {
      response.error(ctx, HTTP_STATUS.BAD_REQUEST, runtimeResult.message)
      return
    }
  }
  if (Object.keys(squidPatch).length > 0) {
    const squidResult = squidGameConfig.applyPatch(squidPatch)
    if (!squidResult.ok) {
      response.error(ctx, HTTP_STATUS.BAD_REQUEST, squidResult.message)
      return
    }
  }

  response.success(
    ctx,
    {
      snapshot: gameRuntimeConfig.getFullSnapshot(),
      squidSnapshot: squidGameConfig.getSnapshot()
    },
    '已更新'
  )
})
