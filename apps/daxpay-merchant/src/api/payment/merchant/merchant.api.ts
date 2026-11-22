import type { BaseEntity, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 商户信息 API（商户端）
 *
 * 登录态已绑定当前商户，通过 GET /mch/merchant/get 取资料；无需 URL 传 mchNo。
 */
export const MerchantApi = {
  /**
   * 获取当前登录商户信息
   */
  get(): Promise<Result<MerchantInfo>> {
    return defHttp.get({ url: '/mch/merchant/get' });
  },
  /**
   * 更新当前商户资料（mchNo 由后端 PaymentContext 决定）
   */
  update(data: MerchantParam): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/merchant/update', data });
  },
};

/**
 * 商户上下文 API（商户端）
 *
 * 登录态即可访问（不挂权限码），只返回当前商户的基础识别信息，不含敏感字段
 */
export const MerchantContextApi = {
  /**
   * 获取当前登录商户上下文
   *
   * silentError: 上下文属辅助数据，失败不弹全局提示，由调用方按空值降级
   */
  get(): Promise<Result<MerchantContext>> {
    return defHttp.get({ url: '/mch/merchant/context', silentError: true });
  },
};

/**
 * 商户信息
 */
export interface MerchantInfo extends BaseEntity {
  /** 商户号 */
  mchNo?: string;
  /** 商户名称 */
  mchName?: string;
  /** 商户简称 */
  mchShortName?: string;
  /** 主体类型 */
  subjectType?: string;
  /** 状态 */
  status?: string;
  /** 管理员用户 ID */
  adminUserId?: string;
}

/**
 * 商户修改参数
 */
export interface MerchantParam extends BaseEntity {
  /** 商户名称 */
  mchName?: string;
  /** 商户简称 */
  mchShortName?: string;
  /** 主体类型 */
  subjectType?: string;
  /** 状态 */
  status?: string;
}

/**
 * 商户上下文
 *
 * 当前登录商户的基础识别信息（不含敏感字段），供页面取商户号/名称等展示与参数填充
 */
export interface MerchantContext {
  /** 商户号 */
  mchNo?: string;
  /** 商户名称 */
  mchName?: string;
  /** 商户简称 */
  mchShortName?: string;
  /** 状态 */
  status?: string;
  /** 主体类型 */
  subjectType?: string;
}
