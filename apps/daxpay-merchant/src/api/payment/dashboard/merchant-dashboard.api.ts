import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 功能导航计数聚合 API
 *
 * 对接后端 /mch/dashboard/merchant/counts 聚合接口, 供「功能导航」页各卡片的数量角标使用。
 */
export const DashboardMerchantApi = {
  /**
   * 当前登录商户的功能导航计数(用户/门店/应用/通道商户/应用与设备等)
   */
  counts(): Promise<Result<MchDashboardMerchantCountResult>> {
    // 角标为辅助信息, 加载失败不弹全局提示(silentError), 仅缺省不展示
    return defHttp.get({ url: '/mch/dashboard/merchant/counts', silentError: true });
  },
};

/**
 * 配置不完整的通道商户摘要
 */
export interface MchChannelMerchantUnconfiguredItem {
  /** 通道商户号 */
  channelMchNo: string;
  /** 通道商户名称(缺省时按通道商户号展示) */
  channelMerchantName: string;
  /** 所属支付产品编码 */
  product: string;
}

/**
 * 功能导航计数结果(各字段缺省时, 对应卡片不显示数字)
 */
export interface MchDashboardMerchantCountResult {
  /** 商户用户数 */
  merchantUserCount?: number;
  /** 门店数 */
  storeCount?: number;
  /** 商户应用数 */
  appCount?: number;
  /** 通道商户数 */
  channelMerchantCount?: number;
  /** 启用且配置不完整的通道商户数 */
  channelMerchantUnconfiguredCount?: number;
  /** 配置不完整的通道商户摘要(「待配置」角标悬浮提示用) */
  channelMerchantUnconfiguredList?: MchChannelMerchantUnconfiguredItem[];
  /** 域名校验文件数 */
  wxVerifyCount?: number;
  /** 微信应用数 */
  wxAppCount?: number;
  /** 抖音应用数 */
  dyAppCount?: number;
  /** 码牌张数 */
  qrCodeCount?: number;
  /** 商户终端数 */
  terminalCount?: number;
  /** 虚拟设备台数 */
  virtualDeviceCount?: number;
}
