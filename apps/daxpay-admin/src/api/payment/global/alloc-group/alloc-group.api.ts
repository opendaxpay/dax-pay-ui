import type {
  AllocChannelMchOption,
  AllocGroupApiAdapter,
  AllocGroupCreateParam,
  AllocGroupCreateResult,
  AllocGroupCreateWithMembersParam,
  AllocGroupDetailResult,
  AllocGroupMemberAddParam,
  AllocGroupMemberResult,
  AllocGroupMembersSaveParam,
  AllocGroupMemberUpdateParam,
  AllocGroupQueryParam,
  AllocGroupResult,
  AllocGroupUpdateParam,
} from '@daxpay/ui-biz/components/alloc-group-manage';
import type { AllocGroupOptionItem, AllocGroupOptionQuery } from '@daxpay/ui-biz/components/alloc-group-select';

import type { PageResult, Result } from '#/types/web';

import { loadAllocReceiverOptions } from '#/api/payment/global/alloc-receiver/alloc-receiver-options.api';
import { ChannelMerchantGlobalApi } from '#/api/payment/global/channel-merchant-global/channel-merchant-global.api';
import {
  ChannelMerchantApi,
  type ChannelMerchantResult,
} from '#/api/payment/global/channel-merchant/channel-merchant.api';
import { merchantOptionLoader } from '#/api/payment/merchant/merchant.api';
import { defHttp } from '#/api/request';

/**
 * 分账组管理 API(运营端 /admin/alloc-group/*)
 *
 * 分账组属于单个通道商户: 组内成员为「已报备接收方 + 万分比比例」, 发起分账时可按组号提交,
 * 由后端按比例拆分金额; 每个通道商户可有一个默认组(自动分账未指定组时使用)。
 */
export const AllocGroupApi = {
  /** 分页查询(通道商户号/商户号/关键字) */
  page(params: AllocGroupQueryParam): Promise<Result<PageResult<AllocGroupResult>>> {
    return defHttp.get({ url: '/admin/alloc-group/page', params });
  },
  /** 查询详情(含成员列表) */
  getById(id: string): Promise<Result<AllocGroupDetailResult>> {
    return defHttp.get({ url: '/admin/alloc-group/get-by-id', params: { id } });
  },
  /** 新建分账组 */
  create(data: AllocGroupCreateParam): Promise<Result<AllocGroupResult>> {
    return defHttp.post({ url: '/admin/alloc-group/create', data });
  },
  /** 新建分账组并同时配置成员(成员可空, 建组与成员同一事务) */
  createWithMembers(data: AllocGroupCreateWithMembersParam): Promise<Result<AllocGroupCreateResult>> {
    return defHttp.post({ url: '/admin/alloc-group/create-with-members', data });
  },
  /** 修改组名称(归属不可改) */
  update(data: AllocGroupUpdateParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/update', data });
  },
  /** 删除分账组 */
  delete(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/delete', data: { id } });
  },
  /** 设为默认组 */
  setDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/set-default', data: { id } });
  },
  /** 取消默认组 */
  clearDefault(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/clear-default', data: { id } });
  },
  /** 组成员列表 */
  memberList(groupNo: string): Promise<Result<AllocGroupMemberResult[]>> {
    return defHttp.get({ url: '/admin/alloc-group/member-list', params: { groupNo } });
  },
  /** 添加成员(比例为万分比整数, 0~10000) */
  memberAdd(data: AllocGroupMemberAddParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/member-add', data });
  },
  /** 修改成员比例 */
  memberUpdate(data: AllocGroupMemberUpdateParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/member-update', data });
  },
  /** 移除成员 */
  memberRemove(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/member-remove', data: { id } });
  },
  /** 组成员全量保存(空数组=清空, 后端会重建成员主键) */
  membersSave(data: AllocGroupMembersSaveParam): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc-group/members-save', data });
  },
};

/** 支持分账的支付产品白名单(与后端分账策略同口径: 仅直连产品, 服务商产品不支持) */
const ALLOC_SUPPORTED_PRODUCTS = new Set(['alipay', 'douyin_pay', 'mock_isv', 'mock_pay', 'wechat_pay']);

/**
 * 通道商户结果 → 通道商户下拉项(带产品/通道与归属商户号)
 */
function toChannelMchOption(item: ChannelMerchantResult): AllocChannelMchOption {
  return {
    channel: item.channel,
    channelMchNo: item.channelMchNo ?? '',
    channelMerchantName: item.channelMerchantName,
    label: item.channelMerchantName || item.channelMchNo || '-',
    mchNo: item.mchNo,
    product: item.product,
    value: item.channelMchNo ?? '',
  };
}

/**
 * 分账组可选的通道商户(仅保留支持分账的产品)
 *
 * 传商户号时按该商户下的通道商户收窄, 不传按全局台账取前 200 条(筛选下拉用)。
 */
export async function loadAllocChannelMchOptions(mchNo?: string): Promise<AllocChannelMchOption[]> {
  let list: ChannelMerchantResult[];
  if (mchNo) {
    const res = await ChannelMerchantApi.findAllByMchNo(mchNo);
    list = res.data ?? [];
  } else {
    const res = await ChannelMerchantGlobalApi.page({ current: 1, size: 200 });
    list = res.data?.records ?? [];
  }
  return list
    .filter((item) => !!item.product && ALLOC_SUPPORTED_PRODUCTS.has(item.product))
    .map((item) => toChannelMchOption(item));
}

/**
 * 分账组下拉选项(发起分账抽屉按订单通道商户选组)
 *
 * 后端返回数组(不分页), 这里补 total 以复用通用远程下拉的底栏计数。
 */
export function loadAllocGroupOptions(
  query: AllocGroupOptionQuery,
): Promise<{ records: AllocGroupOptionItem[]; total: number }> {
  // 分账组不跨通道商户: 无通道商户号时不发请求
  if (!query.channelMchNo) {
    return Promise.resolve({ records: [], total: 0 });
  }
  return defHttp
    .get<Result<AllocGroupOptionItem[]>>({
      url: '/admin/alloc-group/options',
      params: { channelMchNo: query.channelMchNo, keyword: query.keyword },
    })
    .then((res) => {
      const records = res.data ?? [];
      return { records, total: records.length };
    });
}

/** 空分页兜底(接口返回空 data 时列表页仍可渲染) */
function emptyPage(): PageResult<AllocGroupResult> {
  return { current: 1, records: [], size: 0, total: 0 };
}

/**
 * 分账组管理页适配器(注入共享组件 AllocGroupManage)
 */
export const allocGroupApiAdapter: AllocGroupApiAdapter = {
  page: (params) => AllocGroupApi.page(params).then((res) => res.data ?? emptyPage()),
  getById: (id) => AllocGroupApi.getById(id).then((res) => res.data),
  create: (data) => AllocGroupApi.create(data).then(() => undefined),
  createWithMembers: (data) => AllocGroupApi.createWithMembers(data).then((res) => res.data),
  update: (data) => AllocGroupApi.update(data).then(() => undefined),
  remove: (id) => AllocGroupApi.delete(id).then(() => undefined),
  setDefault: (id) => AllocGroupApi.setDefault(id).then(() => undefined),
  clearDefault: (id) => AllocGroupApi.clearDefault(id).then(() => undefined),
  memberList: (groupNo) => AllocGroupApi.memberList(groupNo).then((res) => res.data ?? []),
  memberAdd: (data) => AllocGroupApi.memberAdd(data).then(() => undefined),
  memberUpdate: (data) => AllocGroupApi.memberUpdate(data).then(() => undefined),
  memberRemove: (id) => AllocGroupApi.memberRemove(id).then(() => undefined),
  membersSave: (data) => AllocGroupApi.membersSave(data).then(() => undefined),
  loadChannelMchOptions: loadAllocChannelMchOptions,
  loadReceiverOptions: loadAllocReceiverOptions,
  merchantLoader: merchantOptionLoader,
};
