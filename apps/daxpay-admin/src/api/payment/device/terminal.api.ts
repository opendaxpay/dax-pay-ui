import type {
  TerminalOptionItem,
  TerminalOptionLoader,
  TerminalOptionQuery,
} from '@daxpay/ui-biz/components/terminal-select';

import type { BaseEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/**
 * 商户终端 API
 */
export const TerminalDeviceApi = {
  /** 分页 */
  page(
    params: TerminalDeviceQuery & { current?: number; size?: number },
  ): Promise<Result<PageResult<TerminalDeviceResult>>> {
    return defHttp.get({ url: '/admin/device/terminal/system/page', params });
  },
  /**
   * 终端下拉选项(选择器远程搜索用)
   *
   * silentError: 选择器为辅助控件, 权限不足或网络异常由前端降级为空列表, 不弹全局提示
   */
  options(params: TerminalOptionQuery): Promise<Result<PageResult<TerminalOptionResult>>> {
    return defHttp.get({ url: '/admin/device/terminal/system/options', params, silentError: true });
  },
  /** 商户终端总览分页(只读, 含关联通道终端) */
  overviewPage(
    params: TerminalDeviceQuery & { current?: number; size?: number },
  ): Promise<Result<PageResult<TerminalDeviceResult>>> {
    return defHttp.get({ url: '/admin/device/terminal/system/overview-page', params });
  },
  /** 详情 */
  get(id: string): Promise<Result<TerminalDeviceResult>> {
    return defHttp.get({ url: '/admin/device/terminal/system/get', params: { id } });
  },
  /** 按商户列表 */
  listByMchNo(mchNo: string): Promise<Result<TerminalDeviceResult[]>> {
    return defHttp.get({ url: '/admin/device/terminal/system/list-by-mch-no', params: { mchNo } });
  },
  /** 新增 */
  add(data: TerminalDeviceParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/add', data });
  },
  /** 修改 */
  update(data: TerminalDeviceParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/update', data });
  },
  /** 删除 */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/delete', params: { id } });
  },
  /** 绑定通道终端 */
  bind(data: TerminalChannelBindParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/bind', data });
  },
  /** 解绑通道终端 */
  unbind(data: TerminalChannelBindParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/unbind', data });
  },
  /** 已绑定通道终端 */
  boundChannelList(terminalNo: string): Promise<Result<ChannelTerminalResult[]>> {
    return defHttp.get({
      url: '/admin/device/terminal/system/bound-channel-list',
      params: { terminalNo },
    });
  },
  /** 设为门店默认终端(同门店唯一, 后端先清后设) */
  setDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/set-default', params: { id } });
  },
  /** 取消门店默认终端 */
  clearDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/clear-default', params: { id } });
  },
  /** 批量绑定门店(本商户未分配门店的商户终端绑到目标门店) */
  bindStoreBatch(data: TerminalBindStoreBatchParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/system/bind-store-batch', data });
  },
};

/**
 * 通道终端 API
 */
export const ChannelTerminalApi = {
  /** 分页 */
  page(
    params: ChannelTerminalQuery & { current?: number; size?: number },
  ): Promise<Result<PageResult<ChannelTerminalResult>>> {
    return defHttp.get({ url: '/admin/device/terminal/channel/page', params });
  },
  /** 详情 */
  get(id: string): Promise<Result<ChannelTerminalResult>> {
    return defHttp.get({ url: '/admin/device/terminal/channel/get', params: { id } });
  },
  /** 按商户列表 */
  listByMchNo(mchNo: string): Promise<Result<ChannelTerminalResult[]>> {
    return defHttp.get({ url: '/admin/device/terminal/channel/list-by-mch-no', params: { mchNo } });
  },
  /** 新增 */
  add(data: ChannelTerminalParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/add', data });
  },
  /** 修改 */
  update(data: ChannelTerminalParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/update', data });
  },
  /** 手动调整(手工订正通道侧终端号与登记状态, 不调通道) */
  register(data: ChannelTerminalRegisterParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/register', data });
  },
  /** 终端报备(调通道API; 未绑定时须选择商户终端, 报备即绑定) */
  report(data: ChannelTerminalReportParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/report', data });
  },
  /** 终端注销(调通道API; 人工通道直接置已注销) */
  cancel(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/cancel', params: { id } });
  },
  /** 终端状态同步(调通道API回读实际状态) */
  sync(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/sync', params: { id } });
  },
  /** 通道支持的终端报送类型(空列表=通道不支持自动报备) */
  terminalTypes(product: string): Promise<Result<string[]>> {
    return defHttp.get({ url: '/admin/device/terminal/channel/terminal-types', params: { product } });
  },
  /** 通道差异化报备参数字段定义(结构化表单渲染用, 无定义返回空数组) */
  extraFields(product: string): Promise<Result<TerminalExtraField[]>> {
    return defHttp.get({ url: '/admin/device/terminal/channel/extra-fields', params: { product } });
  },
  /** 删除 */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/delete', params: { id } });
  },
  /** 绑定商户终端 */
  bind(data: TerminalChannelBindParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/bind', data });
  },
  /** 解绑商户终端 */
  unbind(data: TerminalChannelBindParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/device/terminal/channel/unbind', data });
  },
  /** 已绑定商户终端 */
  boundSystemList(channelTerminalId: string): Promise<Result<TerminalDeviceResult[]>> {
    return defHttp.get({
      url: '/admin/device/terminal/channel/bound-system-list',
      params: { channelTerminalId },
    });
  },
};

/** 商户终端查询 */
export interface TerminalDeviceQuery {
  mchNo?: string;
  terminalNo?: string;
  name?: string;
  storeNo?: string;
  enable?: boolean;
  /** 仅未分配门店的终端(由后端转 store_no IS NULL, 门店工作台快捷绑定筛选用) */
  storeUnassigned?: boolean;
}

/** 商户终端参数 */
export interface TerminalDeviceParam {
  id?: string;
  mchNo?: string;
  name?: string;
  storeNo?: string;
  enable?: boolean;
  remark?: string;
}

/** 商户终端结果 */
export interface TerminalDeviceResult extends BaseEntity {
  terminalNo?: string;
  name?: string;
  mchNo?: string;
  mchName?: string;
  storeNo?: string;
  storeName?: string;
  enable?: boolean;
  remark?: string;
  /** 是否所属门店的默认终端(设置/取消默认入口在门店工作台) */
  defaultTerminal?: boolean;
  /** 关联的通道终端列表(商户终端总览接口返回) */
  channelTerminals?: ChannelTerminalResult[];
}

/** 商户终端批量绑定门店参数 */
export interface TerminalBindStoreBatchParam {
  /** 商户终端主键列表 */
  terminalIds: string[];
  /** 目标门店号 */
  storeNo: string;
}

/** 通道终端查询 */
export interface ChannelTerminalQuery {
  mchNo?: string;
  channelMchNo?: string;
  channel?: string;
  product?: string;
  type?: string;
  name?: string;
  outTerminalNo?: string;
  status?: string;
}

/** 通道终端参数 */
export interface ChannelTerminalParam {
  id?: string;
  mchNo?: string;
  channelMchNo?: string;
  type?: string;
  // 绑定的商户终端编码(新增必填, 建档即绑定; 编辑不传)
  systemTerminalNo?: string;
  name?: string;
  outTerminalNo?: string;
  status?: string;
  errorMsg?: string;
  remark?: string;
  // 通道差异化报备参数(JSON, 键=通道协议参数名)
  extra?: string;
}

/** 通道终端手动调整参数(手工订正通道侧终端号与登记状态, 不调通道) */
export interface ChannelTerminalRegisterParam {
  id: string;
  // 通道侧终端号(可空)
  outTerminalNo?: string;
  // 登记状态(字典 channel_terminal_status)
  status: string;
}

/** 通道终端报备参数(报备即绑定; 已绑定时商户终端号可空=沿用已绑定终端) */
export interface ChannelTerminalReportParam {
  id: string;
  // 商户终端编码(首次报备必填)
  systemTerminalNo?: string;
}

/** 通道差异化报备参数字段定义(后端策略下发, 运营端按此渲染结构化表单) */
export interface TerminalExtraField {
  /** 字段键(即 extra JSON 的 key) */
  key: string;
  /** 字段标签(通道协议字段名, 随策略下发) */
  label: string;
  /** 控件类型: input 单行 / textarea 多行 */
  type?: string;
  /** 是否必填 */
  required?: boolean;
  /** 占位提示 */
  placeholder?: string;
  /** 字段说明 */
  desc?: string;
}

/** 通道终端结果 */
export interface ChannelTerminalResult extends BaseEntity {
  channelMchNo?: string;
  product?: string;
  channel?: string;
  type?: string;
  name?: string;
  outTerminalNo?: string;
  status?: string;
  errorMsg?: string;
  remark?: string;
  // 通道差异化报备参数(JSON, 键=通道协议参数名)
  extra?: string;
  // 已绑定的商户终端列表
  systemTerminals?: TerminalDeviceResult[];
  mchNo?: string;
  mchName?: string;
}

/** 绑定参数 */
export interface TerminalChannelBindParam {
  systemTerminalNo: string;
  channelTerminalId: string;
}

/** 终端下拉选项(精简结构, 仅选择器展示所需字段) */
export interface TerminalOptionResult {
  /** 终端号(全平台唯一) */
  terminalNo: string;
  /** 主键(门店默认终端等以主键提交的场景使用) */
  id?: string;
  /** 终端名称 */
  name?: string;
  /** 归属商户号 */
  mchNo?: string;
  /** 归属商户名称 */
  mchName?: string;
  /** 归属门店号(空=未分配门店) */
  storeNo?: string;
  /** 归属门店名称 */
  storeName?: string;
  /** 是否启用 */
  enable?: boolean;
  /** 是否门店默认终端 */
  defaultTerminal?: boolean;
}

/** 运营端终端选择器数据加载器(远程搜索; 默认仅启用, 门店默认终端场景由组件传 includeDisabled) */
export const terminalOptionLoader: TerminalOptionLoader = async (query) => {
  const { data } = await TerminalDeviceApi.options({
    includeDisabled: query.includeDisabled === true,
    keyword: query.keyword || undefined,
    limit: query.limit ?? 20,
    mchNo: query.mchNo,
    storeNo: query.storeNo,
    storeUnassigned: query.storeUnassigned,
  });
  const records: TerminalOptionItem[] = data?.records ?? [];
  return { records, total: Number(data?.total) || 0 };
};
