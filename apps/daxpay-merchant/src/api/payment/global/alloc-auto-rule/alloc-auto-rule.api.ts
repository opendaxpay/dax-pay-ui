import type {
  AllocAutoChannelOption,
  AllocAutoConfigAdapter,
  AllocAutoConfigRow,
  AllocAutoGroupOption,
} from '@daxpay/ui-biz/components/alloc-auto-config-card';

import type { BaseEntity, PageResult, Result } from '#/types/web';

import { loadAllocChannelMchOptions, loadAllocGroupOptions } from '#/api/payment/global/alloc-group/alloc-group.api';
import { defHttp } from '#/api/request';

/**
 * 自动分账规则 API(商户端 /mch/alloc-auto-rule/*)
 *
 * 规则粒度 = 一个「应用 × 通道商户」: 该应用在该通道商户下的分账订单支付成功后,
 * 延迟指定秒数自动按所选分账组拆分并完结。规则按应用一次性全量覆盖保存
 * (提交集合即最终保留的规则, 未提交的通道商户规则由后端逻辑删除)。
 * 商户号由登录上下文强制, 前端不传跨商户 mchNo。
 */
export const AllocAutoRuleApi = {
  /** 按应用查询当前商户的全部规则行 */
  listByApp(appId: string): Promise<Result<AllocAutoRuleResult[]>> {
    return defHttp.get({ url: '/mch/alloc-auto-rule/list-by-app', params: { appId } });
  },
  /** 全量覆盖保存(返回保存后的规则行) */
  saveBatch(data: AllocAutoRuleBatchParam): Promise<Result<AllocAutoRuleResult[]>> {
    return defHttp.post({ url: '/mch/alloc-auto-rule/save-batch', data });
  },
};

/**
 * 自动分账执行记录 API(商户端 /mch/alloc-auto-task/*)
 *
 * 支付成功后按启用的规则建任务, 记录「是否已发起分账」; 分账单创建后的结果由分账单状态机推进。
 * 仅「跳过/失败」的任务可人工重新执行(重置任务并立即执行)。
 */
export const AllocAutoTaskApi = {
  /** 分页查询执行记录(应用/通道商户/状态/交易号) */
  page(params: AllocAutoTaskQuery): Promise<Result<PageResult<AllocAutoTaskResult>>> {
    return defHttp.get({ url: '/mch/alloc-auto-task/page', params });
  },
  /** 重新执行(仅 skipped/failed 可重试, 重置任务并立即执行) */
  retry(id: string): Promise<Result<void>> {
    return defHttp.post({ url: '/mch/alloc-auto-task/retry', data: { id } });
  },
};

/** 自动分账规则保存行 */
export interface AllocAutoRuleParam {
  /** 通道商户号 */
  channelMchNo: string;
  /** 延迟秒数(留空由后端默认 1800 秒) */
  delaySeconds?: number;
  /** 是否启用 */
  enabled?: boolean;
  /** 分账组主键 */
  groupId?: string;
}

/** 自动分账规则批量保存参数 */
export interface AllocAutoRuleBatchParam {
  /** 应用号 */
  appId: string;
  /** 全量规则行(覆盖该应用原配置, 空数组即清空) */
  rules: AllocAutoRuleParam[];
}

/** 自动分账规则结果 */
export interface AllocAutoRuleResult extends BaseEntity {
  /** 应用号 */
  appId?: string;
  /** 应用名称 */
  appName?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 延迟秒数(已与通道最小间隔取大) */
  delaySeconds?: number;
  /** 是否启用 */
  enabled?: boolean;
  /** 分账组主键 */
  groupId?: string;
  /** 分账组名称 */
  groupName?: string;
  /** 分账组编号 */
  groupNo?: string;
  /** 商户编号 */
  mchNo?: string;
  /** 更新时间 */
  updateTime?: string;
}

/** 自动分账执行记录分页查询参数 */
export interface AllocAutoTaskQuery {
  /** 应用号 */
  appId?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 页码(后端显式识别 pageNo/pageSize 口径) */
  pageNo?: number;
  /** 每页条数 */
  pageSize?: number;
  /** 任务状态(pending/processing/done/skipped/failed) */
  status?: string;
  /** 支付交易号(模糊匹配) */
  tradeNo?: string;
}

/** 自动分账执行记录结果 */
export interface AllocAutoTaskResult extends BaseEntity {
  /** 分账单号(发起成功后回写) */
  allocNo?: string;
  /** 应用号(按命中规则带出) */
  appId?: string;
  /** 通道商户号 */
  channelMchNo?: string;
  /** 执行次数(任务改期累加) */
  execCount?: number;
  /** 完成时间(终态写入) */
  finishTime?: string;
  /** 商户编号 */
  mchNo?: string;
  /** 计划执行时间 */
  planTime?: string;
  /** 处理说明(跳过/失败原因) */
  reason?: string;
  /** 任务状态(pending/processing/done/skipped/failed) */
  status?: string;
  /** 任务状态名称(后端按请求语言下发) */
  statusName?: string;
  /** 支付交易号 */
  tradeNo?: string;
  /** 更新时间 */
  updateTime?: string;
}

/**
 * 规则结果 → 配置卡行
 */
function toConfigRow(item: AllocAutoRuleResult): AllocAutoConfigRow {
  return {
    channelMchNo: item.channelMchNo ?? '',
    delaySeconds: item.delaySeconds,
    enabled: item.enabled !== false,
    groupId: item.groupId,
    groupName: item.groupName,
    groupNo: item.groupNo,
    mchNo: item.mchNo,
  };
}

/**
 * 自动分账配置卡适配器(商户端端点注入)
 */
export const allocAutoConfigAdapter: AllocAutoConfigAdapter = {
  listByApp: (appId) =>
    AllocAutoRuleApi.listByApp(appId).then((res) =>
      (res.data ?? []).filter((item) => !!item.channelMchNo).map((item) => toConfigRow(item)),
    ),
  saveBatch: (appId, rules) =>
    AllocAutoRuleApi.saveBatch({ appId, rules }).then((res) =>
      (res.data ?? []).filter((item) => !!item.channelMchNo).map((item) => toConfigRow(item)),
    ),
  /**
   * 可添加的通道商户候选(仅支持分账的产品)
   *
   * 商户端台账已由登录上下文收窄到当前商户, 应用号不参与候选过滤(保留形参对齐适配器签名)。
   */
  loadChannelMchOptions: () =>
    loadAllocChannelMchOptions().then((list) =>
      list.map<AllocAutoChannelOption>((item) => ({
        channelMchNo: item.channelMchNo,
        label: item.label,
        mchNo: item.mchNo,
        product: item.product,
      })),
    ),
  loadGroupOptions: (channelMchNo) =>
    loadAllocGroupOptions({ channelMchNo }).then((res) =>
      (res.records ?? [])
        .filter((item) => !!item.id)
        .map<AllocAutoGroupOption>((item) => ({
          defaultGroup: item.defaultGroup,
          id: item.id ?? '',
          name: item.name || item.groupNo || item.id || '',
        })),
    ),
  taskPage: (query) =>
    AllocAutoTaskApi.page(query).then((res) => ({
      // 后端 id 类型可为 null, 统一归一化为 undefined 以对齐组件记录类型
      records: (res.data?.records ?? []).map((item) => ({ ...item, id: item.id ?? undefined })),
      total: Number(res.data?.total) || 0,
    })),
  taskRetry: (id) => AllocAutoTaskApi.retry(id).then(() => undefined),
};
