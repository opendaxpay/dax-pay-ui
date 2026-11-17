import type { BaseEntity, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 商户支付产品授权 API
 * 对接后端 MchProductConfigAdminController
 */
export const MchProductConfigApi = {
  /**
   * 查询商户支付产品授权(全通道产品全集骨架, 含生效结果与来源)
   */
  findAllByMchNo(mchNo: string): Promise<Result<MchProductConfigResult[]>> {
    return defHttp.get({ url: '/admin/mch/product-config/all-by-mch-no', params: { mchNo } });
  },

  /**
   * 更新单个产品可用状态(显式开通/封禁, upsert)
   */
  updateEnable(data: MchProductConfigEnableParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/mch/product-config/update-enable', data });
  },

  /**
   * 恢复继承(删除显式配置回归默认放行, 幂等)
   */
  resetInherit(params: { channel: string; mchNo: string; product: string }): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/mch/product-config/reset-inherit', params });
  },
};

/**
 * 商户支付产品授权结果
 */
export interface MchProductConfigResult extends BaseEntity {
  /** 通道编码 */
  channel?: string;
  /** 通道名称(后端按请求语言本地化) */
  channelName?: string;
  /** 是否存在显式配置 */
  configured?: boolean;
  /** 生效结果: 商户当前是否可用该产品 */
  enable?: boolean;
  /** 商户号 */
  mchNo?: string;
  /** 产品名称(后端按请求语言本地化) */
  name?: string;
  /** 平台产品总闸是否启用(停用时全端不可用) */
  platformEnabled?: boolean;
  /** 产品编码 */
  product?: string;
  /** 结果来源: platform_default/platform_open/platform_block */
  source?: string;
  /** 结果来源名称(后端按请求语言本地化) */
  sourceName?: string;
}

/**
 * 商户支付产品可用状态更新参数
 */
export interface MchProductConfigEnableParam {
  /** 通道编码 */
  channel: string;
  /** 是否可用 */
  enable: boolean;
  /** 商户号 */
  mchNo: string;
  /** 产品编码 */
  product: string;
}
