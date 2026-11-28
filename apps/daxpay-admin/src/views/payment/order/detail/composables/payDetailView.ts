import type { DescItem, DetailStep, DetailStepNote, MetaItem, StatusTag, TimelineEvent } from '../types';

import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';
import type { AllocOrderResult } from '#/api/payment/order/alloc-order.api';
import type { GatewayOrderResult } from '#/api/payment/order/gateway-order.api';
import type { NormalOrderResult } from '#/api/payment/order/normal-order.api';
import type { PayTradeResult } from '#/api/payment/order/pay-trade.api';
import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';
import type { PayCallbackRecordResult } from '#/api/payment/record/callback-record.api';

import { $t } from '@vben/locales';

import {
  allocStatusText,
  bizStatusColorMap,
  bizStatusText,
  callbackStatusText,
  callbackTypeText,
  capabilityText,
  formatMoney,
  formatTime,
  noticeEventText,
  refundStatusText,
  sourceText,
  tradeTypeText,
} from '../constants';

/** 支付详情视图模型上下文(聚合详情派生数据的入参) */
export interface PayDetailViewContext {
  /** 分账记录 */
  allocs: AllocOrderResult[];
  /** 商户业务单号 */
  bizOrderNo?: string;
  /** 通道回调 */
  callbacks: PayCallbackRecordResult[];
  /** 商户通知 */
  notices: MchNoticeTaskResult[];
  /** 当前订单(普通/网关) */
  order?: GatewayOrderResult | NormalOrderResult;
  /** 订单金额(分) */
  orderAmount?: number;
  /** 平台业务单号 */
  orderNo?: string;
  /** 业务状态 */
  orderStatus?: string;
  /** 订单类型(normal/gateway) */
  orderType: string;
  /** 商户异步通知地址(步骤条「商户通知」节点未发生时区分「未通知」与「未配置」) */
  notifyUrl?: string;
  /** 支付成功时间 */
  payTime?: string;
  /** 已退金额(分) */
  refundedAmount: number;
  /** 可退余额(分) */
  refundableAmount?: number;
  /** 退款记录 */
  refunds: RefundOrderResult[];
  /** 当前用户可见分节 */
  sections: string[];
  /** 资金交易 */
  trade?: PayTradeResult;
  /** 资金交易号 */
  tradeNo?: string;
  /** 资金状态 */
  tradeStatus?: string;
  /** 编码字段展示名解析 */
  labels: {
    channelLabel: (code?: string) => string;
    methodLabel: (code?: string) => string;
    productLabel: (code?: string) => string;
  };
}

/** 通知重试上限(与后端 NoticeRetryPolicy.MAX_DELAY_COUNT 对齐) */
const MAX_NOTICE_RETRY = 16;

/**
 * 取最新的一条通知任务(按 latestTime / createTime 的最大值; 无时间记录跳过)
 */
function latestNoticeOf(list: MchNoticeTaskResult[]): MchNoticeTaskResult | undefined {
  let latest: MchNoticeTaskResult | undefined;
  let latestTimeValue = '';
  for (const item of list) {
    const time = item.latestTime || item.createTime;
    if (time && time > latestTimeValue) {
      latestTimeValue = time;
      latest = item;
    }
  }
  return latest;
}

/** 是否全额退款(已退金额达到订单金额) */
function isFullyRefunded(ctx: PayDetailViewContext): boolean {
  return ctx.orderAmount !== undefined && ctx.refundedAmount >= ctx.orderAmount;
}

/**
 * 交易形态展示名(缺失返回 undefined, 头部不渲染空值项)
 */
function tradeTypeLabel(orderType?: string): string | undefined {
  return orderType ? tradeTypeText(orderType) : undefined;
}

/**
 * 「支付成功」节点未发生时的事实说明
 */
function payPendingText(orderStatus?: string): string {
  if (orderStatus === 'paying') {
    return $t('payment.order.detail.step.pendingPaying');
  }
  if (orderStatus === 'failed') {
    return $t('payment.order.detail.step.pendingFailed');
  }
  return $t('payment.order.detail.step.pendingUnpaid');
}

/**
 * 头部状态标签(首项为业务状态, 其后为资金异常 / 退款进度等异常态; 交易形态在要素行展示)
 */
export function buildStatusTags(ctx: PayDetailViewContext): StatusTag[] {
  const tags: StatusTag[] = [];
  if (ctx.orderStatus) {
    tags.push({
      color: bizStatusColorMap[ctx.orderStatus] ?? 'default',
      text: bizStatusText(ctx.orderStatus),
    });
  }
  // 资金异常: 订单侧未终止但资金交易落入失败/关闭/撤销(与商户端详情头部同口径)
  // 订单与资金交易同终态(如 支付失败 + 资金失败)属正常收尾, 不提示
  const fundEnded = ['cancel', 'close', 'fail'].includes(ctx.tradeStatus ?? '');
  const orderEnded = ['closed', 'expired', 'failed'].includes(ctx.orderStatus ?? '');
  if (fundEnded && !orderEnded) {
    tags.push({
      color: 'red',
      text: $t('payment.order.detail.tag.fundAbnormal'),
    });
  }
  if (ctx.refundedAmount > 0) {
    const fullyRefunded = isFullyRefunded(ctx);
    tags.push({
      color: fullyRefunded ? 'default' : 'orange',
      text: fullyRefunded ? $t('payment.order.detail.tag.fullRefund') : $t('payment.order.detail.tag.partialRefund'),
    });
  }
  return tags;
}

/**
 * 头部要素行(交易形态 / 商户 / 平台单号 / 商户单号 / 资金交易号)
 */
export function buildMetaItems(ctx: PayDetailViewContext): MetaItem[] {
  return [
    { label: $t('payment.order.field.tradeType'), value: tradeTypeLabel(ctx.orderType) },
    {
      label: $t('payment.order.field.merchant'),
      value: ctx.order?.mchName
        ? `${ctx.order.mchName}${ctx.order.mchNo ? ` (${ctx.order.mchNo})` : ''}`
        : ctx.order?.mchNo,
    },
    { label: $t('payment.order.field.orderNo'), mono: true, value: ctx.orderNo },
    { label: $t('payment.order.field.bizOrderNo'), mono: true, value: ctx.bizOrderNo },
    { label: $t('payment.order.field.tradeNo'), mono: true, value: ctx.tradeNo },
  ];
}

/**
 * 概览关键信息(只放头部 / 左栏 / 步骤条没有覆盖的事实, 其余不在页签内重复)
 */
export function buildOverviewKeyInfo(ctx: PayDetailViewContext): DescItem[] {
  const order = ctx.order;
  const qrCode = (order as NormalOrderResult | undefined)?.qrCode;
  const items: DescItem[] = [
    { label: $t('payment.order.field.title'), value: order?.title },
    { label: $t('payment.order.field.capability'), value: capabilityText(order?.capability) },
    { label: $t('payment.order.field.expiredTime'), mono: true, value: formatTime(order?.expiredTime) },
  ];
  // 码牌 / 门店合并为一项, 二者都为空则不放该项
  if (qrCode || order?.storeNo) {
    items.push({
      label: $t('payment.order.detail.field.qrStore'),
      mono: true,
      value: `${qrCode ?? '-'} / ${order?.storeNo ?? '-'}`,
    });
  }
  return items;
}

/**
 * 生命周期步骤条(创建/回调确认/支付/通知四源聚合的主流程)
 *
 * 顺序按「来源 → 结果」: 创建 → 回调确认(结果来源) → 支付(结果) → 商户通知。
 * 已发生节点带时间; 未发生节点用 pendingText 写事实(未配置 / 等待回调 / 未收到),
 * 支付失败节点带 error 标记(红色叉号), 第二行只保留发生时间(失败原因在详情页签查看);
 * 应用未配通知地址时通知节点标记 na(不适用)。
 * 退款是支付成功后的可选分支(0~N 笔, 与通知互不依赖), 以支付成功节点副行文字表达, 不作为主流程节点。
 */
export function buildSteps(ctx: PayDetailViewContext): DetailStep[] {
  const payCallbacks = ctx.callbacks.filter((item) => item.callbackType === 'pay');
  const payDone = !!ctx.payTime || ctx.trade?.status === 'success';
  const payFailed = !payDone && ctx.orderStatus === 'failed';
  // 支付关闭/超时: 流程终止(灰实心圆 + 横线), 时间取订单关闭时间, 后续节点转不适用
  const payClosed = !payDone && ['closed', 'expired'].includes(ctx.orderStatus ?? '');
  const payName = payDone
    ? $t('payment.order.detail.step.paySuccess')
    : payFailed
      ? $t('payment.order.detail.step.pendingFailed')
      : payClosed
        ? $t(
            ctx.orderStatus === 'expired'
              ? 'payment.order.detail.step.payExpired'
              : 'payment.order.detail.step.payClosed',
          )
        : payPendingText(ctx.orderStatus);
  const createStep: DetailStep = {
    done: !!ctx.order?.createTime,
    key: 'create',
    name: $t('payment.order.detail.step.create'),
    time: ctx.order?.createTime ?? undefined,
  };
  const payStep: DetailStep = {
    closed: payClosed,
    done: payDone,
    error: payFailed,
    key: 'pay',
    name: payName,
    notes: buildRefundNotes(ctx),
    // 失败与关闭都由后端写入 close_time(失败时刻), 一并作为节点时间, 避免失败节点缺时间
    time: ctx.payTime ?? (payClosed || payFailed ? (ctx.order?.closeTime ?? ctx.trade?.closeTime) : undefined),
  };
  // 顺序按「来源 → 结果」: 创建 → 回调确认 → 支付 → 商户通知
  return [createStep, buildCallbackStep(ctx, payCallbacks), payStep, buildNoticeStep(ctx, payClosed)];
}

/**
 * 商户通知节点: 表达最近一条支付通知任务的投递结果
 *
 * 成功 → 已完成; 重试耗尽 → 失败(红叉); 重试中 → 状态文案 + 最近时间;
 * 未产生任务时按通知地址与订单终态区分「未配置」「无需通知」「未通知」。
 */
function buildNoticeStep(ctx: PayDetailViewContext, payClosed: boolean): DetailStep {
  const step: DetailStep = { key: 'notice', name: $t('payment.order.detail.step.notice') };
  if (!ctx.sections.includes('notice')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.step.noPermission') };
  }
  const payNotices = ctx.notices.filter((item) => (item.event ?? '').startsWith('pay.'));
  const payNotice = latestNoticeOf(payNotices);
  const noticeSuccess = payNotice?.success === true;
  const noticeExhausted = !!payNotice && !noticeSuccess && (payNotice.delayCount ?? 0) >= MAX_NOTICE_RETRY;
  const noticeRetrying = !!payNotice && !noticeSuccess && !noticeExhausted && (payNotice.sendCount ?? 0) > 0;
  return {
    ...step,
    done: noticeSuccess,
    error: noticeExhausted,
    na: !payNotice && (!ctx.notifyUrl || payClosed),
    pendingText: noticeSuccess
      ? undefined
      : noticeExhausted
        ? $t('payment.order.detail.step.noticeFailed')
        : noticeRetrying
          ? $t('payment.order.detail.step.noticeRetrying', { count: Math.max(payNotice?.delayCount ?? 0, 1) })
          : !payNotice && !ctx.notifyUrl
            ? $t('payment.order.detail.step.pendingNotConfigured')
            : !payNotice && payClosed
              ? $t('payment.order.detail.step.noticeNotNeeded')
              : $t('payment.order.detail.step.pendingNotNotified'),
    time: payNotice ? (payNotice.latestTime ?? payNotice.createTime) : undefined,
  };
}

/**
 * 支付成功节点副行: 退款状态(成功退款结果 + 失败/进行中退款可并存), 点击统一进资金与退款 Tab
 */
function buildRefundNotes(ctx: PayDetailViewContext): DetailStepNote[] | undefined {
  const notes: DetailStepNote[] = [];
  if (ctx.refundedAmount > 0) {
    const fullyRefunded = isFullyRefunded(ctx);
    notes.push({
      tab: 'fund',
      text: fullyRefunded
        ? $t('payment.order.detail.step.refundedFull')
        : $t('payment.order.detail.step.refundedPartial', { amount: formatMoney(ctx.refundedAmount) }),
      tone: fullyRefunded ? 'muted' : 'warning',
    });
  }
  if (ctx.refunds.some((item) => item.status === 'fail')) {
    notes.push({ tab: 'fund', text: $t('payment.order.detail.step.pendingRefundFailed'), tone: 'danger' });
  }
  if (ctx.refunds.some((item) => item.status === 'progress')) {
    notes.push({ tab: 'fund', text: $t('payment.order.detail.step.pendingRefunding'), tone: 'info' });
  }
  return notes.length > 0 ? notes : undefined;
}

/**
 * 回调节点: 表达「支付结果的确认方式」而不是「有没有收到回调」
 *
 * 成功回调 → 异步确认; 异常回调在结果已成功时视为重复/晚到(已确认), 结果未成功时才是回调异常(红叉);
 * 失败/未找到/关闭 → 回调异常(红叉); 仅忽略记录 → 已忽略(同步已确认);
 * 无回调但已有终态(成功/失败) → 同步确认(绿勾); 其余 → 等待回调。
 * 正常完成 / 重复回调 / 已忽略不显示时间, 仅回调异常保留发生时间。
 */
function buildCallbackStep(ctx: PayDetailViewContext, payCallbacks: PayCallbackRecordResult[]): DetailStep {
  const step: DetailStep = { key: 'callback', name: $t('payment.order.detail.step.callbackConfirm') };
  if (!ctx.sections.includes('callback')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.step.noPermission') };
  }
  const successCallback = payCallbacks.findLast((item) => item.status === 'success');
  if (successCallback) {
    // 正常完成(异步确认): 结果已确定, 不显示回调时间(时间语义由支付节点表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.step.callbackAsync'), tone: 'muted' }],
    };
  }
  // 异常回调拆两态: 结果已成功时属终态后重复/晚到回调(已确认), 结果未成功时才是真异常
  const exceptionCallback = payCallbacks.findLast((item) => item.status === 'exception');
  if (exceptionCallback) {
    if (ctx.payTime) {
      return {
        ...step,
        done: true,
        notes: [{ text: $t('payment.order.detail.step.callbackDuplicate'), tone: 'muted' }],
      };
    }
    return {
      ...step,
      error: true,
      time: exceptionCallback.createTime,
      notes: [{ text: $t('payment.order.detail.step.callbackException'), tone: 'danger' }],
    };
  }
  const failedCallback = payCallbacks.findLast((item) => ['close', 'fail', 'not_found'].includes(item.status ?? ''));
  if (failedCallback) {
    return {
      ...step,
      error: true,
      time: failedCallback.createTime,
      notes: [{ text: $t('payment.order.detail.step.callbackException'), tone: 'danger' }],
    };
  }
  const ignoredCallback = payCallbacks.findLast((item) => item.status === 'ignore');
  if (ignoredCallback) {
    // 已忽略: 同步已确认, 不显示回调时间(时间语义由支付/同步确认表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.step.callbackIgnored'), tone: 'muted' }],
    };
  }
  if (ctx.payTime) {
    // 无任何回调但支付已成功: 结果由同步返回或主动查单确认, 回调链路以「同步确认」收尾
    return {
      ...step,
      done: true,
      name: $t('payment.order.detail.step.callbackSync'),
      pendingText: $t('payment.order.detail.step.callbackNoCallback'),
    };
  }
  if (['closed', 'expired'].includes(ctx.orderStatus ?? '')) {
    // 订单已关闭/超时: 不会再有支付回调, 回调链路不适用
    return { ...step, na: true, pendingText: $t('payment.order.detail.step.callbackNotNeeded') };
  }
  if (ctx.orderStatus === 'failed') {
    // 支付已失败且无回调记录: 失败由同步返回或主动查单确认, 回调链路同样以「同步确认」收尾
    return {
      ...step,
      done: true,
      name: $t('payment.order.detail.step.callbackSync'),
      pendingText: $t('payment.order.detail.step.callbackNoCallback'),
    };
  }
  return { ...step, pendingText: $t('payment.order.detail.step.callbackWaiting') };
}

/**
 * 最近动态时间线(订单/交易/退款/回调/通知/分账, 时间倒序)
 */
export function buildTimelineEvents(ctx: PayDetailViewContext): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  if (ctx.order?.createTime) {
    events.push({
      key: 'create',
      linkText: $t('payment.order.detail.link.orderInfo'),
      sub: [sourceText(ctx.order.source), ctx.order.title].filter((item) => !!item && item !== '-').join(' / '),
      tab: 'order',
      time: ctx.order.createTime,
      title:
        ctx.orderAmount === undefined
          ? $t('payment.order.detail.timeline.created')
          : $t('payment.order.detail.timeline.createdWithAmount', { amount: formatMoney(ctx.orderAmount) }),
    });
  }
  if (ctx.payTime) {
    events.push({
      key: 'pay',
      linkText: $t('payment.order.detail.link.fund'),
      sub: ctx.trade?.outOrderNo
        ? $t('payment.order.detail.timeline.channelOrderNo', { no: ctx.trade.outOrderNo })
        : undefined,
      tab: 'fund',
      time: ctx.payTime,
      title: $t('payment.order.detail.timeline.paid', {
        amount: formatMoney(ctx.trade?.postedAmount ?? ctx.orderAmount),
      }),
    });
  }
  for (const callback of ctx.callbacks) {
    if (!callback.createTime) {
      continue;
    }
    events.push({
      key: `callback-${callback.id ?? callback.createTime}`,
      linkText: $t('payment.order.detail.link.callbackPayload'),
      tab: 'msg',
      time: callback.createTime,
      title: $t('payment.order.detail.timeline.callbackReceived', {
        status: callbackStatusText(callback.status),
        type: callbackTypeText(callback.callbackType),
      }),
    });
  }
  for (const notice of ctx.notices) {
    const time = notice.latestTime || notice.createTime;
    if (!time) {
      continue;
    }
    events.push({
      key: `notice-${notice.id ?? time}`,
      linkText: $t('payment.order.detail.link.noticeTask'),
      sub: noticeEventText(notice.event),
      tab: 'msg',
      time,
      title: notice.success
        ? $t('payment.order.detail.timeline.noticeSuccess', { count: notice.sendCount ?? 0 })
        : $t('payment.order.detail.timeline.noticeFail', { count: notice.sendCount ?? 0 }),
    });
  }
  for (const refund of ctx.refunds) {
    const time = refund.finishTime || refund.createTime;
    if (!time) {
      continue;
    }
    events.push({
      key: `refund-${refund.id ?? time}`,
      refundId: refund.id ?? undefined,
      sub: refund.reason,
      time,
      title: $t('payment.order.detail.timeline.refund', {
        amount: formatMoney(refund.amount),
        no: refund.refundNo ?? '-',
        status: refundStatusText(refund.status),
      }),
    });
  }
  for (const alloc of ctx.allocs) {
    const time = alloc.finishTime || alloc.createTime;
    if (!time) {
      continue;
    }
    events.push({
      key: `alloc-${alloc.id ?? time}`,
      linkText: $t('payment.order.detail.link.alloc'),
      tab: 'alloc',
      time,
      title: $t('payment.order.detail.timeline.alloc', {
        amount: formatMoney(alloc.amount),
        status: allocStatusText(alloc.status),
      }),
    });
  }
  if (ctx.order?.closeTime) {
    events.push({
      key: 'close',
      tab: 'order',
      time: ctx.order.closeTime,
      title: $t('payment.order.detail.timeline.closed'),
    });
  }
  return events.toSorted((a, b) => b.time.localeCompare(a.time));
}

/**
 * 左栏摘要(金额构成 / 通道信息)
 */
export function buildRailInfo(ctx: PayDetailViewContext) {
  return {
    amountInfo: {
      orderAmount: ctx.orderAmount,
      postedAmount: ctx.trade?.postedAmount,
      refundableAmount: ctx.refundableAmount,
      // 只数成功退款, 与「已退款」金额(成功退款合计)口径一致
      refundCount: ctx.refunds.filter((item) => item.status === 'success').length,
      refundedAmount: ctx.refundedAmount,
    },
    channelInfo: {
      channelAppId: ctx.trade?.channelAppId ?? ctx.order?.channelAppId,
      channelLabel: ctx.labels.channelLabel(ctx.trade?.channel ?? ctx.order?.channel),
      channelMchNo: ctx.trade?.channelMchNo ?? ctx.order?.channelMchNo,
      methodLabel: ctx.labels.methodLabel(ctx.trade?.method ?? ctx.order?.method),
      outOrderNo: ctx.trade?.outOrderNo ?? ctx.order?.outOrderNo,
      productLabel: ctx.labels.productLabel(ctx.trade?.product ?? ctx.order?.product),
    },
  };
}
