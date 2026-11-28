import type { MchEntity, PageResult, Result } from '#/types/web';

import { defHttp } from '#/api/request';

/** 分账订单管理 API */
export const AllocOrderApi = {
  /** 分页查询分账订单 */
  page(params: AllocOrderQuery & { current?: number; size?: number }): Promise<Result<PageResult<AllocOrderResult>>> {
    return defHttp.get({ url: '/admin/alloc/page', params });
  },
  /** 根据ID查询分账订单详情 */
  getById(id: string): Promise<Result<AllocOrderResult>> {
    return defHttp.get({ url: '/admin/alloc/get-by-id', params: { id } });
  },
  /** 发起分账 */
  create(data: AllocParam): Promise<Result<AllocCreateResult>> {
    return defHttp.post({ url: '/admin/alloc/create', data });
  },
  /** 发起分账完结(多次分账收尾, 解冻剩余冻结资金给商户) */
  finish(data: AllocFinishParam): Promise<Result<AllocCreateResult>> {
    return defHttp.post({ url: '/admin/alloc/finish', data });
  },
  /** 同步分账状态(主动向通道查询) */
  sync(allocNo: string): Promise<Result<void>> {
    return defHttp.post({ url: '/admin/alloc/sync', params: { allocNo } });
  },
};

/**
 * 生成完结分账单号(幂等键, 与分账单共用商户维度)
 *
 * 完结单需要独立的 bizAllocNo(同一商户下不可重复), 前端按时间戳 + 随机数生成。
 */
export function genFinishBizAllocNo(): string {
  const ts = Date.now();
  const rand = Math.floor(Math.random() * 9000) + 1000;
  return `FINISH${ts}${rand}`;
}

/** 分账订单查询参数 */
export interface AllocOrderQuery {
  mchNo?: string;
  /** 平台分账单号 */
  allocNo?: string;
  /** 商户分账单号 */
  bizAllocNo?: string;
  /** 原支付资金交易号 */
  tradeNo?: string;
  /** 商户业务订单号 */
  bizOrderNo?: string;
  /** 支付通道 */
  channel?: string;
  /** 分账状态 */
  status?: string;
  /** 分账单类型(alloc-分账单 / finish-完结单) */
  allocType?: string;
  createTimeStart?: string;
  createTimeEnd?: string;
}

/** 分账发起参数 */
export interface AllocParam {
  /** 商户号(运营端代发必填) */
  mchNo: string;
  /** 商户分账单号 */
  bizAllocNo: string;
  /** 原支付资金交易号 */
  tradeNo?: string;
  /** 原支付商户业务订单号 */
  bizOrderNo?: string;
  /** 分账标题(必填) */
  title: string;
  /** 分账描述 */
  description?: string;
  /** 接收方列表(与分账组二选一; 上限50) */
  receivers?: AllocReceiverParam[];
  /** 分账组编号(与 receivers 二选一; 传组号时由后端按成员比例折算明细) */
  groupNo?: string;
  /** 分账完结模式(auto-分账即完结 / manual-需显式完结, Web 单次分账固定 auto) */
  finishMode?: string;
  /** 商户扩展参数 */
  attach?: string;
  /** 异步通知地址 */
  notifyUrl?: string;
}

/** 分账完结发起参数(多次分账收尾: 解冻剩余冻结资金给商户本身) */
export interface AllocFinishParam {
  /** 商户号(运营端代发必填) */
  mchNo?: string;
  /** 商户分账单号(幂等键, 与分账单共用商户维度) */
  bizAllocNo: string;
  /** 原支付资金交易号(tradeNo 与 bizOrderNo 二选一, tradeNo 优先) */
  tradeNo?: string;
  /** 原支付商户业务订单号 */
  bizOrderNo?: string;
  /** 完结描述 */
  description?: string;
  /** 商户扩展参数 */
  attach?: string;
  /** 异步通知地址 */
  notifyUrl?: string;
}

/** 分账接收方参数 */
export interface AllocReceiverParam {
  /** 接收方类型 MERCHANT_ID/PERSONAL_OPENID/USER_ID/LOGIN_NAME */
  receiverType: string;
  /** 接收方账号 */
  receiverAccount: string;
  /** 接收方姓名 */
  receiverName?: string;
  /** 分账金额(分, 提交前由表单元值换算) */
  amount: number;
}

/** 分账发起结果 */
export interface AllocCreateResult {
  /** 平台分账单号 */
  allocNo?: string;
  /** 商户分账单号 */
  bizAllocNo?: string;
  /** 分账状态 */
  status?: string;
}

/** 分账订单结果 */
export interface AllocOrderResult extends MchEntity {
  /** 平台分账单号 */
  allocNo?: string;
  /** 商户分账单号 */
  bizAllocNo?: string;
  /** 原支付资金交易号 */
  tradeNo?: string;
  /** 原支付交易形态 */
  tradeType?: string;
  /** 商户业务订单号 */
  bizOrderNo?: string;
  /** 通道支付订单号 */
  outOrderNo?: string;
  /** 通道分账单号 */
  outAllocNo?: string;
  /** 标题 */
  title?: string;
  /** 分账描述 */
  description?: string;
  /** 分账总金额(分) */
  amount?: number;
  /** 原订单总金额(分) */
  orderAmount?: number;
  /** 币种 */
  currency?: string;
  /** 分账状态 */
  status?: string;
  /** 分账单类型(alloc-分账单 / finish-完结单) */
  allocType?: string;
  /** 完结模式(auto-分账即完结 / manual-需显式完结) */
  finishMode?: string;
  /** 分账完成时间 */
  finishTime?: string;
  /** 支付通道 */
  channel?: string;
  /** 支付渠道 */
  provider?: string;
  /** 支付产品编码 */
  product?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 分账组ID(按组分账时记录) */
  groupId?: string;
  /** 商户扩展参数 */
  attach?: string;
  /** 错误码 */
  errorCode?: string;
  /** 错误信息 */
  errorMsg?: string;
  /** 明细列表 */
  details?: AllocDetailResult[];
}

/** 分账明细结果 */
export interface AllocDetailResult {
  /** 分账单号 */
  allocNo?: string;
  /** 接收方类型 */
  receiverType?: string;
  /** 接收方账号 */
  receiverAccount?: string;
  /** 接收方姓名 */
  receiverName?: string;
  /** 分账金额(分) */
  amount?: number;
  /** 分账比例(万分比, 按组分账时记录成员比例快照; 手填金额的明细为空) */
  ratio?: number;
  /** 明细结果 */
  result?: string;
  /** 通道侧明细ID */
  outDetailId?: string;
  /** 错误码 */
  errorCode?: string;
  /** 错误信息 */
  errorMsg?: string;
  /** 明细完成时间 */
  finishTime?: string;
}
