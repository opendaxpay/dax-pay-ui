import type {
  DetailStep,
  DetailStepNote,
  HeaderAction,
  MetaItem,
  StatusTag,
} from '@daxpay/ui-biz/components/order-detail';

import type { PayOrderView, RefundOrderView } from './types';

import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';

import { $t } from '@vben/locales';

import { BIZ_STATUS_TAG_COLOR, REFUND_STATUS_TAG_COLOR } from '@daxpay/ui-biz/enums/payment';

import { latestByTime, moneyText, statusLabel, statusTagColor, statusText, sumAmount } from './detailDictionaries';

/**
 * 支付/退款详情展示适配
 *
 * 把页面归一后的 PayOrderView / RefundOrderView 转成共享展示组件的契约
 * (metaItems / statusTags / steps / actions), 展示组件不感知商户端字段与 i18n key;
 * 码值文案与金额/时间格式化统一复用 detailDictionaries。
 */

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

/** 支付详情可见分节(后端未下发时兜底; 兜底集不含异常单 abnormal 分节) */
function paySections(d: PayOrderView): string[] {
  return d.permittedSections ?? ['trade', 'refund', 'alloc', 'fundFlow', 'callback', 'notice', 'complaint'];
}

/** 退款详情可见分节(后端未下发时按全量可见兜底) */
function refundSections(d: RefundOrderView): string[] {
  return d.permittedSections ?? ['trade', 'callback', 'notice'];
}

/**
 * 支付退款标签: 已退金额达到订单金额为全额退款, 否则部分退款; 无退款返回空串
 */
function payRefundTag(d: PayOrderView, refundedAmount: number): string {
  const amount = d.amount ?? 0;
  if (refundedAmount <= 0 || amount <= 0) {
    return '';
  }
  return refundedAmount >= amount
    ? $t('payment.order.detail.tag.refundFull')
    : $t('payment.order.detail.tag.refundPartial');
}

/**
 * 资金异常: 订单侧未终止但资金交易落入失败/关闭/撤销, 或关联了异常单
 */
function fundAbnormal(d: PayOrderView): boolean {
  const fundEnded = ['cancel', 'close', 'fail'].includes(d.fundStatus ?? '');
  const orderEnded = ['closed', 'expired', 'failed'].includes(d.status ?? '');
  return (d.abnormalOrders?.length ?? 0) > 0 || (fundEnded && !orderEnded);
}

/** 支付详情头部状态标签(业务状态 + 退款进度 + 资金异常) */
export function buildPayStatusTags(d: PayOrderView, refundedAmount: number): StatusTag[] {
  const tags: StatusTag[] = [];
  if (d.status) {
    tags.push({
      color: statusTagColor(BIZ_STATUS_TAG_COLOR, d.status),
      text: statusLabel('payment.order.bizStatus.', d.status),
    });
  }
  const refundTag = payRefundTag(d, refundedAmount);
  if (refundTag) {
    // 与运营端同口径: 全额退款用中性色, 部分退款用橙色提示仍有可退余额
    tags.push({ color: refundedAmount >= (d.amount ?? 0) ? 'default' : 'orange', text: refundTag });
  }
  if (fundAbnormal(d)) {
    tags.push({ color: 'red', text: $t('payment.order.detail.tag.fundAbnormal') });
  }
  return tags;
}

/** 支付详情头部要素行(商户端为当前商户上下文, 不展示商户维度) */
export function buildPayMetaItems(d: PayOrderView): MetaItem[] {
  return [
    { label: $t('payment.order.field.tradeType'), value: statusText('payment.order.tradeType.', d.tradeType) },
    { label: $t('payment.order.field.orderNo'), mono: true, value: d.orderNo || undefined },
    { label: $t('payment.order.field.bizOrderNo'), mono: true, value: d.bizOrderNo || undefined },
    { label: $t('payment.order.field.tradeNo'), mono: true, value: d.tradeNo || undefined },
  ].filter((item) => item.value);
}

/** 支付成功节点副行: 退款结果 + 失败/进行中退款可并存, 点击统一进资金与退款 Tab */
function buildRefundNotes(d: PayOrderView): DetailStepNote[] | undefined {
  const notes: DetailStepNote[] = [];
  const refunds = d.refunds ?? [];
  const successRefunds = refunds.filter((row) => row.status === 'success');
  const refunded = sumAmount(successRefunds, (row) => row.amount);
  const amount = d.amount ?? 0;
  if (successRefunds.length > 0) {
    const full = amount > 0 && refunded >= amount;
    notes.push({
      tab: 'fund',
      text: full
        ? $t('payment.order.detail.steps.refundedFull')
        : $t('payment.order.detail.steps.refundedPartial', { amount: moneyText(refunded) ?? '' }),
      tone: full ? 'muted' : 'warning',
    });
  }
  if (refunds.some((row) => row.status === 'fail')) {
    notes.push({ tab: 'fund', text: $t('payment.order.refund.status.fail'), tone: 'danger' });
  }
  if (refunds.some((row) => row.status === 'progress')) {
    notes.push({ tab: 'fund', text: $t('payment.order.refund.status.progress'), tone: 'info' });
  }
  return notes.length > 0 ? notes : undefined;
}

/**
 * 回调节点: 表达「支付结果的确认方式」而不是「有没有收到回调」
 *
 * 成功回调 → 异步确认; 异常回调在支付已成功时视为重复/晚到(已确认), 未成功时才是回调异常(红叉);
 * 失败/未找到/关闭 → 回调异常(红叉); 仅忽略记录 → 已忽略(同步已确认);
 * 无回调但已成功/已失败 → 同步确认(绿勾); 其余 → 等待回调。
 * 正常完成 / 重复回调 / 已忽略不显示时间, 仅回调异常保留发生时间。
 */
function buildCallbackStep(d: PayOrderView): DetailStep {
  const step: DetailStep = { key: 'callback', name: $t('payment.order.detail.steps.callbackConfirm') };
  if (!paySections(d).includes('callback')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.steps.noPermission') };
  }
  const payCallbacks = (d.callbacks ?? []).filter((row) => row.callbackType === 'pay');
  const payDone = !!d.payTime || d.fundStatus === 'success';
  const success = latestByTime(
    payCallbacks.filter((row) => row.status === 'success'),
    (row) => row.createTime,
  );
  if (success) {
    // 正常完成(异步确认): 结果已确定, 不显示回调时间(时间语义由支付节点表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackAsync'), tone: 'muted' }],
    };
  }
  // 异常回调拆两态: 支付已成功时属终态后重复/晚到回调(已确认), 未成功时才是真异常
  const exception = latestByTime(
    payCallbacks.filter((row) => row.status === 'exception'),
    (row) => row.createTime,
  );
  if (exception) {
    if (payDone) {
      return {
        ...step,
        done: true,
        notes: [{ text: $t('payment.order.detail.steps.callbackDuplicate'), tone: 'muted' }],
      };
    }
    return {
      ...step,
      error: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackException'), tone: 'danger' }],
      time: exception.createTime ?? undefined,
    };
  }
  const failed = latestByTime(
    payCallbacks.filter((row) => ['close', 'fail', 'not_found'].includes(row.status ?? '')),
    (row) => row.createTime,
  );
  if (failed) {
    return {
      ...step,
      error: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackException'), tone: 'danger' }],
      time: failed.createTime ?? undefined,
    };
  }
  const ignored = latestByTime(
    payCallbacks.filter((row) => row.status === 'ignore'),
    (row) => row.createTime,
  );
  if (ignored) {
    // 已忽略: 同步已确认, 不显示回调时间(时间语义由支付节点表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackIgnored'), tone: 'muted' }],
    };
  }
  if (payDone) {
    // 无任何回调但支付已成功: 结果由同步返回或主动查单确认, 回调链路以「同步确认」收尾
    return {
      ...step,
      done: true,
      name: $t('payment.order.detail.steps.callbackSync'),
      pendingText: $t('payment.order.detail.steps.callbackNoCallback'),
    };
  }
  if (['closed', 'expired'].includes(d.status ?? '')) {
    // 订单已关闭/超时: 不会再有支付回调, 回调链路同样不适用
    return { ...step, na: true, pendingText: $t('payment.order.detail.steps.callbackNotNeeded') };
  }
  if (d.status === 'failed') {
    // 支付已失败且无回调记录: 失败由同步返回或主动查单确认, 回调链路同样以「同步确认」收尾
    return {
      ...step,
      done: true,
      name: $t('payment.order.detail.steps.callbackSync'),
      pendingText: $t('payment.order.detail.steps.callbackNoCallback'),
    };
  }
  return { ...step, pendingText: $t('payment.order.detail.steps.callbackWaiting') };
}

/** 支付详情生命周期步骤条(创建 / 回调确认 / 支付 / 商户通知, 顺序按「来源 → 结果」) */
export function buildPaySteps(d: PayOrderView): DetailStep[] {
  const payDone = !!d.payTime || d.fundStatus === 'success';
  const payFailed = !payDone && d.status === 'failed';
  // 支付关闭/超时: 流程终止(灰实心圆 + 横线), 时间取订单关闭时间, 后续节点转不适用
  const payClosed = !payDone && ['closed', 'expired'].includes(d.status ?? '');
  const createStep: DetailStep = {
    done: !!d.createTime,
    key: 'create',
    name: $t('payment.order.detail.steps.created'),
    time: d.createTime ?? undefined,
  };
  const payStep: DetailStep = {
    closed: payClosed,
    done: payDone,
    error: payFailed,
    key: 'pay',
    name: payDone
      ? $t('payment.order.detail.steps.paid')
      : payFailed
        ? $t('payment.order.bizStatus.failed')
        : payClosed
          ? $t(
              d.status === 'expired' ? 'payment.order.detail.steps.payExpired' : 'payment.order.detail.steps.payClosed',
            )
          : d.status === 'paying'
            ? $t('payment.order.bizStatus.paying')
            : $t('payment.order.detail.steps.idleUnpaid'),
    notes: buildRefundNotes(d),
    // 失败与关闭都由后端写入关闭时间, 一并作为节点时间, 避免失败节点缺时间
    time: d.payTime ?? (payClosed || payFailed ? d.closeTime : undefined),
  };
  return [createStep, buildCallbackStep(d), payStep, buildPayNoticeStep(d, payClosed)];
}

/**
 * 商户通知节点: 表达最近一条支付通知任务的投递结果
 *
 * 成功 → 已完成; 重试耗尽 → 失败(红叉); 重试中 → 状态文案 + 最近时间;
 * 未产生任务时按通知地址与订单终态区分「未配置」「无需通知」「未通知」。
 */
function buildPayNoticeStep(d: PayOrderView, payClosed: boolean): DetailStep {
  const step: DetailStep = { key: 'notice', name: $t('payment.order.detail.steps.notice') };
  if (!paySections(d).includes('notice')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.steps.noPermission') };
  }
  const payNotices = (d.notices ?? []).filter((row) => (row.event ?? '').startsWith('pay.'));
  const notice = latestNoticeOf(payNotices);
  const noticeSuccess = notice?.success === true;
  const noticeExhausted = !!notice && !noticeSuccess && (notice.delayCount ?? 0) >= MAX_NOTICE_RETRY;
  const noticeRetrying = !!notice && !noticeSuccess && !noticeExhausted && (notice.sendCount ?? 0) > 0;
  return {
    ...step,
    done: noticeSuccess,
    error: noticeExhausted,
    na: !notice && (!d.notifyUrl || payClosed),
    pendingText: noticeSuccess
      ? undefined
      : noticeExhausted
        ? $t('payment.order.detail.steps.noticeFailed')
        : noticeRetrying
          ? $t('payment.order.detail.steps.noticeRetrying', { count: Math.max(notice?.delayCount ?? 0, 1) })
          : !notice && !d.notifyUrl
            ? $t('payment.order.detail.steps.idleNotConfigured')
            : !notice && payClosed
              ? $t('payment.order.detail.steps.noticeNotNeeded')
              : $t('payment.order.detail.steps.idleNotNotified'),
    time: notice ? (notice.latestTime ?? notice.createTime) : undefined,
  };
}

/** 支付详情头部操作矩阵(已支付→退款/分账; 待支付→同步/关闭; 收尾项入更多) */
export function buildPayActions(input: {
  canAlloc: boolean;
  canClose: boolean;
  canFinishAlloc: boolean;
  canRefund: boolean;
  canSync: boolean;
  isPaid: boolean;
  orderStatus?: string;
}): { moreActions: HeaderAction[]; primaryActions: HeaderAction[] } {
  const primaryActions: HeaderAction[] = [];
  const moreActions: HeaderAction[] = [];
  if (input.isPaid) {
    if (input.canRefund) {
      primaryActions.push({ key: 'refund', label: $t('payment.order.detail.action.refund') });
    }
    if (input.canAlloc) {
      primaryActions.push({ key: 'alloc', label: $t('payment.order.detail.action.alloc') });
    }
    if (input.canFinishAlloc) {
      // 完结分账解冻剩余资金后不可再分账, 归入不可逆危险操作
      moreActions.push({ danger: true, key: 'finish-alloc', label: $t('payment.order.alloc.finishAction') });
    }
  } else if (['failed', 'paying', 'wait_pay'].includes(input.orderStatus ?? '')) {
    if (input.canSync) {
      primaryActions.push({ key: 'sync', label: $t('payment.order.detail.action.sync') });
    }
    if (input.canClose) {
      primaryActions.push({ danger: true, key: 'close', label: $t('payment.order.detail.action.close') });
    }
  } else {
    if (input.canFinishAlloc) {
      moreActions.push({ danger: true, key: 'finish-alloc', label: $t('payment.order.alloc.finishAction') });
    }
    if (input.canSync) {
      moreActions.push({ key: 'sync', label: $t('payment.order.detail.action.sync') });
    }
    if (input.canClose) {
      moreActions.push({ danger: true, key: 'close', label: $t('payment.order.detail.action.close') });
    }
  }
  return { moreActions, primaryActions };
}

/** 退款详情头部状态标签(退款状态 + 部分/全额退款类型) */
export function buildRefundStatusTags(d: RefundOrderView): StatusTag[] {
  const tags: StatusTag[] = [];
  if (d.status) {
    tags.push({
      color: statusTagColor(REFUND_STATUS_TAG_COLOR, d.status),
      text: statusLabel('payment.order.refund.status.', d.status),
    });
  }
  const amount = d.amount ?? 0;
  const orderAmount = d.orderAmount ?? 0;
  if (amount > 0) {
    // 与运营端同口径: 全额退款中性色, 部分退款蓝色提示
    tags.push({
      color: orderAmount > 0 && amount >= orderAmount ? 'default' : 'blue',
      text:
        orderAmount > 0 && amount >= orderAmount
          ? $t('payment.order.detail.tag.refundFull')
          : $t('payment.order.detail.tag.refundPartial'),
    });
  }
  return tags;
}

/** 退款详情头部要素行(原支付回链由页面 meta-extra 插槽承载) */
export function buildRefundMetaItems(d: RefundOrderView): MetaItem[] {
  return [
    { label: $t('payment.order.field.refundNo'), mono: true, value: d.refundNo || undefined },
    { label: $t('payment.order.field.bizRefundNo'), mono: true, value: d.bizRefundNo || undefined },
  ].filter((item) => item.value);
}

/**
 * 退款回调节点: 表达「退款结果的确认方式」而不是「有没有收到回调」
 *
 * 成功回调 → 异步确认; 异常回调在退款已成功时视为重复/晚到(已确认), 未成功时才是回调异常(红叉);
 * 失败/未找到/关闭 → 回调异常(红叉); 仅忽略记录 → 已忽略(同步已确认);
 * 无回调但退款已有终态 → 同步确认(绿勾); 其余 → 等待回调/未收到。
 * 正常完成 / 重复回调 / 已忽略不显示时间, 仅回调异常保留发生时间。
 */
function buildRefundCallbackStep(d: RefundOrderView, resultDetermined: boolean): DetailStep {
  const step: DetailStep = { key: 'callback', name: $t('payment.order.detail.steps.callbackConfirm') };
  if (!refundSections(d).includes('callback')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.steps.noPermission') };
  }
  const callbacks = d.callbacks ?? [];
  const success = latestByTime(
    callbacks.filter((row) => row.status === 'success'),
    (row) => row.createTime,
  );
  if (success) {
    // 正常完成(异步确认): 结果已确定, 不显示回调时间(时间语义由退款结果节点表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackAsync'), tone: 'muted' }],
    };
  }
  // 异常回调拆两态: 退款已成功时属终态后重复/晚到回调(已确认), 未成功时才是真异常
  const exception = latestByTime(
    callbacks.filter((row) => row.status === 'exception'),
    (row) => row.createTime,
  );
  if (exception) {
    if (d.status === 'success') {
      return {
        ...step,
        done: true,
        notes: [{ text: $t('payment.order.detail.steps.callbackDuplicate'), tone: 'muted' }],
      };
    }
    return {
      ...step,
      error: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackException'), tone: 'danger' }],
      time: exception.createTime ?? undefined,
    };
  }
  const failed = latestByTime(
    callbacks.filter((row) => ['close', 'fail', 'not_found'].includes(row.status ?? '')),
    (row) => row.createTime,
  );
  if (failed) {
    return {
      ...step,
      error: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackException'), tone: 'danger' }],
      time: failed.createTime ?? undefined,
    };
  }
  const ignored = latestByTime(
    callbacks.filter((row) => row.status === 'ignore'),
    (row) => row.createTime,
  );
  if (ignored) {
    // 已忽略: 同步已确认, 不显示回调时间(时间语义由退款结果节点表达)
    return {
      ...step,
      done: true,
      notes: [{ text: $t('payment.order.detail.steps.callbackIgnored'), tone: 'muted' }],
    };
  }
  if (resultDetermined) {
    // 无任何回调但退款已有终态: 结果由同步返回或主动查单确认, 回调链路以「同步确认」收尾
    return {
      ...step,
      done: true,
      name: $t('payment.order.detail.steps.callbackSync'),
      pendingText: $t('payment.order.detail.steps.callbackNoCallback'),
    };
  }
  return {
    ...step,
    pendingText:
      d.status === 'progress'
        ? $t('payment.order.detail.steps.callbackWaiting')
        : $t('payment.order.detail.steps.idleNotReceived'),
  };
}

/**
 * 商户通知节点: 表达最近一条退款通知任务的投递结果(口径与支付线一致)
 */
function buildRefundNoticeStep(d: RefundOrderView): DetailStep {
  const step: DetailStep = { key: 'notice', name: $t('payment.order.detail.steps.notice') };
  if (!refundSections(d).includes('notice')) {
    return { ...step, na: true, pendingText: $t('payment.order.detail.steps.noPermission') };
  }
  const refundNotices = (d.notices ?? []).filter((row) => (row.event ?? '').startsWith('refund.'));
  const notice = latestNoticeOf(refundNotices);
  const noticeSuccess = notice?.success === true;
  const noticeExhausted = !!notice && !noticeSuccess && (notice.delayCount ?? 0) >= MAX_NOTICE_RETRY;
  const noticeRetrying = !!notice && !noticeSuccess && !noticeExhausted && (notice.sendCount ?? 0) > 0;
  return {
    ...step,
    done: noticeSuccess,
    error: noticeExhausted,
    na: !notice && (!d.notifyUrl || d.status === 'close'),
    pendingText: noticeSuccess
      ? undefined
      : noticeExhausted
        ? $t('payment.order.detail.steps.noticeFailed')
        : noticeRetrying
          ? $t('payment.order.detail.steps.noticeRetrying', { count: Math.max(notice?.delayCount ?? 0, 1) })
          : !notice && !d.notifyUrl
            ? $t('payment.order.detail.steps.idleNotConfigured')
            : !notice && d.status === 'close'
              ? $t('payment.order.detail.steps.noticeNotNeeded')
              : $t('payment.order.detail.steps.idleNotNotified'),
    time: notice ? (notice.latestTime ?? notice.createTime) : undefined,
  };
}

/**
 * 退款详情生命周期步骤条(发起退款 / 回调确认 / 退款结果 / 商户通知)
 */
export function buildRefundSteps(d: RefundOrderView): DetailStep[] {
  const status = d.status;
  // 已有终态即视为结果已确定(不依赖完成时间: 通道失败可能不返回时间)
  const resultDetermined = !!status && status !== 'progress';
  return [
    {
      done: !!d.createTime,
      key: 'create',
      name: $t('payment.order.detail.steps.refundCreated'),
      time: d.createTime ?? undefined,
    },
    buildRefundCallbackStep(d, resultDetermined),
    {
      // 仅成功算完成; 失败/关闭是终态, 不再染绿(避免「已失败仍带对勾」)
      closed: status === 'close',
      done: status === 'success',
      error: status === 'fail',
      key: 'result',
      name: status ? statusLabel('payment.order.refund.status.', status) : $t('payment.order.detail.steps.refund'),
      pendingText: status === 'progress' ? $t('payment.order.detail.steps.idleProcessing') : undefined,
      time: d.finishTime ?? undefined,
    },
    buildRefundNoticeStep(d),
  ];
}

/** 退款详情头部操作(主操作同步; 手动关闭为危险收尾项) */
export function buildRefundActions(input: { canManualClose: boolean; canSync: boolean }): {
  moreActions: HeaderAction[];
  primaryActions: HeaderAction[];
} {
  const primaryActions: HeaderAction[] = [];
  const moreActions: HeaderAction[] = [];
  if (input.canSync) {
    primaryActions.push({ key: 'sync', label: $t('payment.order.detail.action.sync') });
  }
  if (input.canManualClose) {
    moreActions.push({ danger: true, key: 'manual-close', label: $t('payment.order.detail.action.manualClose') });
  }
  return { moreActions, primaryActions };
}
