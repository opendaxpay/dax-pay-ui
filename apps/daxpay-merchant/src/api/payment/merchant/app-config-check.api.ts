import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 应用配置完整性检查 API（商户端 /mch/payment/*）
 *
 * 检查应用支付链路关键配置是否齐备, 供应用工作台磁贴角标展示。
 */
export const AppConfigCheckApi = {
  /**
   * 按应用检查配置完整性（路由 / 网关 / 收银台三块, 三卡共用一次调用）
   */
  check(appId: string): Promise<Result<AppConfigCheckResult>> {
    return defHttp.get({ url: '/mch/payment/app-config-check', params: { appId } });
  },
};

/** 单块配置检查结果 */
export interface AppConfigCheckBlock {
  /** 是否已配置齐备 */
  configured: boolean;
  /** 缺失字段码 */
  missingFields: string[];
}

/** 应用配置检查结果（按配置块分组） */
export interface AppConfigCheckResult {
  /** 收银台配置 */
  cashier: AppConfigCheckBlock;
  /** 网关支付路由（聚合支付/码牌） */
  gatewayPayConfig: AppConfigCheckBlock;
  /** 支付路由配置 */
  payRoute: AppConfigCheckBlock;
}
