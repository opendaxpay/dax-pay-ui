import type { Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 微信直连投诉回调配置 API
 */
export const WechatComplaintNotifyApi = {
  /**
   * 查询通道商户的投诉回调配置
   */
  get(channelMchNo: string): Promise<Result<WechatComplaintNotifyConfig>> {
    return defHttp.get({
      url: '/admin/wechat/complaint-notify-config/get',
      params: { channelMchNo },
    });
  },
  /**
   * 切换投诉回调开关(开启时向微信注册回调地址, 关闭时删除)
   *
   * silentError: 注册失败原因需由抽屉逐字展示, 全局错误提示会重复弹一次
   */
  toggle(data: WechatComplaintNotifyToggleParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/wechat/complaint-notify-config/toggle', data, silentError: true });
  },
};

/**
 * 微信服务商投诉回调配置 API
 *
 * 服务商级配置: 一个地址接收该服务商下全部子商户的投诉推送, 无商户入参。
 */
export const WechatIsvComplaintNotifyApi = {
  /**
   * 查询服务商投诉回调配置
   */
  get(): Promise<Result<WechatComplaintNotifyConfig>> {
    return defHttp.get({ url: '/admin/wechat/isv/complaint-notify-config/get' });
  },
  /**
   * 切换服务商投诉回调开关(开启时向微信注册回调地址, 关闭时删除)
   *
   * silentError: 注册失败原因需由抽屉逐字展示, 全局错误提示会重复弹一次
   */
  toggle(data: { enabled: boolean }): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/wechat/isv/complaint-notify-config/toggle', data, silentError: true });
  },
};

/** 微信投诉回调配置 */
export interface WechatComplaintNotifyConfig {
  /** 商户号 */
  mchNo?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 所属支付产品 */
  product?: string;
  /** 平台全局开关是否开启 */
  globalEnabled?: boolean;
  /** 商户开关是否开启 */
  enabled?: boolean;
  /** 平台侧回调地址 */
  notifyUrl?: string;
  /** 注册状态(success/failed, 空为未注册) */
  registerStatus?: string;
  /** 最近注册时间 */
  lastRegisterTime?: string;
  /** 最近失败原因 */
  lastError?: string;
  /** 通道侧已注册地址 */
  channelRegisteredUrl?: string;
  /** 平台后端地址 */
  backendBaseUrl?: string;
  /** 后端地址是否满足 HTTPS */
  httpsReady?: boolean;
}

/** 微信投诉回调开关参数 */
export interface WechatComplaintNotifyToggleParam {
  /** 通道商户号 */
  channelMchNo: string;
  /** 是否开启 */
  enabled: boolean;
}
