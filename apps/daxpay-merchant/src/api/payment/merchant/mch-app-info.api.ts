import type { AppOptionItem, AppOptionLoader, AppOptionQuery } from '@daxpay/ui-biz/components/app-select';

import type { BaseEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 商户应用信息 API（商户端）
 *
 * 登录态已绑定当前商户，列表/分页无需传 mchNo。
 */
export const MchAppInfoApi = {
  /**
   * 分页查询商户应用
   */
  page(params: MchAppInfoQuery & { current?: number; size?: number }): Promise<Result<PageResult<MchAppInfoResult>>> {
    return defHttp.get({ url: '/mch/app-info/page', params });
  },

  /**
   * 应用下拉选项(选择器远程搜索用; 商户号由后端取登录态上下文)
   *
   * silentError: 选择器为辅助控件, 权限不足或网络异常由前端降级为空列表, 不弹全局提示
   */
  options(params: AppOptionQuery): Promise<Result<PageResult<AppOptionResult>>> {
    return defHttp.get({ url: '/mch/app-info/options', params, silentError: true });
  },

  /**
   * 当前商户下全部应用（下拉选择器用）
   */
  list(): Promise<Result<MchAppInfoResult[]>> {
    return defHttp.get({ url: '/mch/app-info/list' });
  },

  /**
   * 当前商户下启用应用列表(下拉选择器用, 仅返回启用状态)
   * @param silent 静默错误(订单页引用时, 子账号无应用查看权限 403 不弹全局 toast, 降级为空下拉)
   */
  enableList(silent = false): Promise<Result<MchAppInfoResult[]>> {
    return defHttp.get({ url: '/mch/app-info/enable-list', silentError: silent });
  },

  /**
   * 根据 id 查询商户应用
   */
  get(id: string): Promise<Result<MchAppInfoResult>> {
    return defHttp.get({ url: '/mch/app-info/get', params: { id } });
  },

  /**
   * 根据应用号查询
   */
  getByAppId(appId: string): Promise<Result<MchAppInfoResult>> {
    return defHttp.get({ url: '/mch/app-info/get-by-app-id', params: { appId } });
  },

  /**
   * 新增商户应用
   */
  add(data: MchAppInfoParam): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/add', data });
  },

  /**
   * 修改商户应用
   */
  update(data: MchAppInfoParam): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/update', data });
  },

  /**
   * 更新应用码牌默认分账（只改该字段）
   */
  updateAllocation(data: { allocation: boolean; appId: string }): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/update-allocation', data });
  },

  /**
   * 删除商户应用
   */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/delete', params: { id } });
  },

  /**
   * 设为默认应用
   */
  setDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/set-default', params: { id } });
  },

  /**
   * 取消默认应用
   */
  clearDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/app-info/clear-default', params: { id } });
  },
};

/** 商户应用查询参数 */
export interface MchAppInfoQuery {
  /** 商户号（页面与运营端同构携带；商户端服务端从登录态解析商户，此参数可忽略） */
  mchNo?: string;
  /** 应用号 */
  appId?: string;
  /** 应用名称 */
  appName?: string;
  /** 状态 */
  status?: string;
}

/** 商户应用参数 */
export interface MchAppInfoParam {
  /** 主键 */
  id?: string;
  /** 商户号（后端强制当前上下文，可省略） */
  mchNo?: string;
  /** 应用名称 */
  appName?: string;
  /** 状态 enable / disabled */
  status?: string;
  /** 是否默认应用 */
  defaultApp?: boolean;
  /** 是否分账应用(该应用下扫码支付默认透传分账标识) */
  allocation?: boolean;
}

/** 商户应用结果 */
export interface MchAppInfoResult extends BaseEntity {
  /** 商户号 */
  mchNo?: string;
  /** 商户名称 */
  mchName?: string;
  /** 应用号 */
  appId?: string;
  /** 应用名称 */
  appName?: string;
  /** 状态 */
  status?: string;
  /** 是否默认应用 */
  defaultApp?: boolean;
  /** 是否分账应用(该应用下扫码支付默认透传分账标识) */
  allocation?: boolean;
}

/** 应用下拉选项(精简结构, 仅选择器展示所需字段) */
export interface AppOptionResult {
  /** 应用号 */
  appId: string;
  /** 应用名称 */
  appName?: string;
  /** 是否默认应用 */
  defaultApp?: boolean;
  /** 所属商户号 */
  mchNo?: string;
  /** 状态 enable / disabled */
  status?: string;
}

/** 商户端应用选择器数据加载器(远程搜索; 默认仅启用, 查询场景由组件传 includeDisabled) */
export const appOptionLoader: AppOptionLoader = async (query) => {
  const { data } = await MchAppInfoApi.options({
    includeDisabled: query.includeDisabled === true,
    keyword: query.keyword || undefined,
    limit: query.limit ?? 20,
  });
  const records: AppOptionItem[] = data?.records ?? [];
  return { records, total: Number(data?.total) || 0 };
};
