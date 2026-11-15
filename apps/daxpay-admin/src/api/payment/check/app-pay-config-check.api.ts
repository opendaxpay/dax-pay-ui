import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 应用支付配置检查 API
 *
 * 对接后端 /admin/payment/app-config-check, 按应用号返回支付路由/网关聚合支付配置/收银台支付项
 * 三块配置完整性, 供应用工作台三张支付配置卡右上角状态角标使用。
 */
export const AppPayConfigCheckApi = {
  /**
   * 按应用号检查支付配置完整性(三块独立判定)
   * @param appId 应用号
   */
  check(appId: string): Promise<Result<AppPayConfigCheckResult>> {
    // 角标为辅助信息, 加载失败不弹全局提示(silentError), 仅缺省不展示
    return defHttp.get({ url: '/admin/payment/app-config-check', params: { appId }, silentError: true });
  },
};

/**
 * 单块配置检查结果
 */
export interface AppPayConfigCheckBlock {
  /** 是否已配置完整 */
  configured: boolean;
  /** 缺失字段码列表(前端经 payment.common.channelConfigField 词条翻译) */
  missingFields: string[];
}

/**
 * 应用支付配置检查结果
 */
export interface AppPayConfigCheckResult {
  /** 支付路由 */
  payRoute: AppPayConfigCheckBlock;
  /** 网关聚合支付配置 */
  gatewayPayConfig: AppPayConfigCheckBlock;
  /** 收银台支付项 */
  cashier: AppPayConfigCheckBlock;
}
