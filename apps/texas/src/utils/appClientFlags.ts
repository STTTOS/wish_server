import { logger } from '../logger'

export type AppClientFlagsSnapshot = {
  /** App 主页是否展示积分榜；默认 true */
  showHomeScoreLeaders: boolean
  /** 建房页是否展示「血战鱿鱼」开关；默认 true，关闭后客户端不渲染且建房强制关闭 */
  showCreateRoomSquidToggle: boolean
  /**
   * 轮间（非本房首轮）是否展示鱿鱼开局说明弹窗；默认 true。
   * 关闭后仍开轮/发鱼，但不弹说明、不占用 afterDeal+pacing 窗口。
   */
  showSquidInterRoundStartModal: boolean
}

export type AppClientFlagsPatch = {
  showHomeScoreLeaders?: unknown
  showCreateRoomSquidToggle?: unknown
  showSquidInterRoundStartModal?: unknown
}

export type AppClientFlagsFieldDef = {
  key: keyof AppClientFlagsSnapshot
  label: string
  description: string
}

export const appClientFlagsFieldDefinitions: AppClientFlagsFieldDef[] = [
  {
    key: 'showHomeScoreLeaders',
    label: 'App 主页积分榜',
    description:
      '关闭后 App 大厅不再展示积分榜 TOP3；默认开启。进程内配置，重启后恢复默认。'
  },
  {
    key: 'showCreateRoomSquidToggle',
    label: '建房页血战鱿鱼开关',
    description:
      '关闭后 App 创建房间页不渲染「血战鱿鱼」开关，建房请求也强制关闭该玩法；默认开启。用于线上紧急隐藏未测稳功能。进程内配置，重启后恢复默认。'
  },
  {
    key: 'showSquidInterRoundStartModal',
    label: '轮间鱿鱼开局提示',
    description:
      '关闭后，同一房间再次开鱿鱼轮时不再展示开局说明弹窗（首轮仍展示）；默认开启。用于减少重复打扰。进程内配置，重启后恢复默认。'
  }
]

/**
 * App 客户端展示开关（进程内单例）。
 * 与游戏延时运行时配置分开，避免布尔展示项混入毫秒字段。
 */
export class AppClientFlagsStore {
  #showHomeScoreLeaders = true
  #showCreateRoomSquidToggle = true
  #showSquidInterRoundStartModal = true

  getShowHomeScoreLeaders(): boolean {
    return this.#showHomeScoreLeaders
  }

  getShowCreateRoomSquidToggle(): boolean {
    return this.#showCreateRoomSquidToggle
  }

  getShowSquidInterRoundStartModal(): boolean {
    return this.#showSquidInterRoundStartModal
  }

  getSnapshot(): AppClientFlagsSnapshot {
    return {
      showHomeScoreLeaders: this.#showHomeScoreLeaders,
      showCreateRoomSquidToggle: this.#showCreateRoomSquidToggle,
      showSquidInterRoundStartModal: this.#showSquidInterRoundStartModal
    }
  }

  applyPatch(
    input: AppClientFlagsPatch
  ):
    | { ok: true; data: AppClientFlagsSnapshot }
    | { ok: false; message: string } {
    const keys = Object.keys(input).filter(
      (k) => input[k as keyof AppClientFlagsPatch] !== undefined
    )
    if (keys.length === 0) {
      return { ok: false, message: '至少需要一个配置字段' }
    }

    if (input.showHomeScoreLeaders !== undefined) {
      if (typeof input.showHomeScoreLeaders !== 'boolean') {
        return { ok: false, message: 'showHomeScoreLeaders 须为布尔值' }
      }
      this.#showHomeScoreLeaders = input.showHomeScoreLeaders
    }

    if (input.showCreateRoomSquidToggle !== undefined) {
      if (typeof input.showCreateRoomSquidToggle !== 'boolean') {
        return { ok: false, message: 'showCreateRoomSquidToggle 须为布尔值' }
      }
      this.#showCreateRoomSquidToggle = input.showCreateRoomSquidToggle
    }

    if (input.showSquidInterRoundStartModal !== undefined) {
      if (typeof input.showSquidInterRoundStartModal !== 'boolean') {
        return {
          ok: false,
          message: 'showSquidInterRoundStartModal 须为布尔值'
        }
      }
      this.#showSquidInterRoundStartModal = input.showSquidInterRoundStartModal
    }

    const data = this.getSnapshot()
    logger.info(`[appClientFlags] updated ${JSON.stringify(data)}`)
    return { ok: true, data }
  }
}

export const appClientFlags = new AppClientFlagsStore()
