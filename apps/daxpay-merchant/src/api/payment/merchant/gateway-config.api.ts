import type { BaseEntity, ChannelMchOption, LabelValue, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 网关支付路由 API(码牌/聚合共用, 商户端)
 * 对接后端 MchGatewayPayConfigController
 */
export const GatewayPayConfigApi = {
  /** 按应用查询网关支付路由 */
  getByAppId(appId: string): Promise<Result<GatewayPayConfigResult>> {
    return defHttp.get({
      url: '/mch/gateway/pay-config/get-by-app-id',
      params: { appId },
    });
  },

  /** 保存或更新网关支付路由 */
  saveOrUpdate(data: GatewayPayConfigParam): Promise<Result<void>> {
    return defHttp.post({
      url: '/mch/gateway/pay-config/save-or-update',
      data,
    });
  },

  /**
   * DIRECT: 按当前商户+支付渠道列通道商户候选
   */
  listDirectChannelMchCandidates(params: {
    /** 商户号（页面与运营端同构携带；商户端服务端从登录态解析商户，此参数可忽略） */
    mchNo?: string;
    provider: string;
  }): Promise<Result<ChannelMchOption[]>> {
    return defHttp.get({
      url: '/mch/gateway/pay-config/direct-channel-mch-candidates',
      params,
    });
  },

  /**
   * DIRECT: 按通道商户+支付渠道列已挂载支付能力（provider 为空返回全部）
   */
  listDirectCapabilityCandidates(params: {
    channelMchNo: string;
    /** 支付渠道编码(如 wechat/alipay/union_pay), 不传返回产品全部能力 */
    provider?: string;
  }): Promise<Result<LabelValue[]>> {
    return defHttp.get({
      url: '/mch/gateway/pay-config/direct-capability-candidates',
      params,
    });
  },
};

/** 网关支付路由结果 */
export interface GatewayPayConfigResult extends BaseEntity {
  appId?: string;
  mchNo?: string;
  /** 配置深度: auto/method/direct */
  level?: string;
  /** 是否自动拉起支付(码牌仅对固定金额生效) */
  autoLaunch?: boolean;
  clientEnvs?: GatewayPayClientEnvResult[];
}

/** 环境×形态配置结果 */
export interface GatewayPayClientEnvResult {
  clientEnv?: string;
  /** h5 / mini */
  payForm?: string;
  method?: string;
  channelMchNo?: string;
  capability?: string;
}

/** 网关支付路由参数 */
export interface GatewayPayConfigParam {
  mchNo: string;
  appId: string;
  level: string;
  /** 是否自动拉起支付 */
  autoLaunch?: boolean;
  clientEnvs?: GatewayPayClientEnvParam[];
}

/** 环境×形态配置参数 */
export interface GatewayPayClientEnvParam {
  clientEnv?: string;
  payForm?: string;
  method?: string;
  channelMchNo?: string;
  capability?: string;
}

export type { LabelValue };
