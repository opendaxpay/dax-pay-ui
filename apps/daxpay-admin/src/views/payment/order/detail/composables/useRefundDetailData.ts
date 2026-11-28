import type {
  DescItem,
  DetailStep,
  HeaderAction,
  MetaItem,
  RefundOrderDetailResult,
  StatusTag,
  TimelineEvent,
} from '../types';

import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';

import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { $t } from '@vben/locales';

import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

import { OrderDetailApi } from '#/api/payment/order/order-detail.api';
import { PermCodes } from '#/constants/perm-codes';
import { useMessage } from '#/hooks/useMessage';
import { usePermission } from '#/hooks/usePermission';
import { normalizeRouteQueryValue, useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

import { useOrderLabels } from '../../composables/useOrderLabels';
import {
  callbackStatusText,
  callbackTypeText,
  formatMoney,
  noticeEventText,
  refundStatusColorMap,
  refundStatusText,
  toAmount,
  tradeTypeText,
} from '../constants';
import { useOwnRouteQuery } from './useOwnRouteQuery';

/** 本页路由 path(静态隐藏路由, 见 router/routes/core.ts) */
const OWN_PATH = '/trade/refund-order/detail';
/** 详情缺失时的兜底列表 */
const FALLBACK_PATH = '/trade/refund-order';

/** Tab 标识 */
export type RefundTab = 'info' | 'msg' | 'overview' | 'raw';

/** Tab 项 */
export interface RefundTabItem {
  key: RefundTab;
  label: string;
  count?: number;
}

const TAB_KEYS = new Set<RefundTab>(['info', 'msg', 'overview', 'raw']);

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

/**
 * 退款详情页数据模型
 *
 * 负责退款聚合详情加载(退款单 + 原支付交易 + 原订单摘要 + 回调/通知)、
 * 退款进度/动态/左栏/头部派生数据与 Tab 裁剪; 页面只保留操作分发与模板。
 * query 读取用 useRequiredRouteQuery 校验 + useOwnRouteQuery 门控(缓存页安全)。
 */
export function useRefundDetailData() {
  const route = useRoute();
  const router = useRouter();
  const { message } = useMessage();
  const { hasPermission } = usePermission();
  const { setTabObjectTitle } = useDynamicTabTitle($t('menu.trade.refundDetail'));
  const { channelLabel, productLabel } = useOrderLabels();

  // 必填 query 校验(id)
  const routeContext = useRequiredRouteQuery({
    keys: ['id'],
    messageKey: 'payment.order.detail.msg.missingRefundContext',
    fallbackPath: FALLBACK_PATH,
  });

  // 退款聚合详情
  const detail = ref<RefundOrderDetailResult>({});
  const loading = ref(false);
  const activeTab = ref<RefundTab>('overview');
  const currentId = ref('');

  /** 退款单 */
  const refund = computed(() => detail.value.refund);
  /** 原支付交易 */
  const trade = computed(() => detail.value.trade);
  /** 原支付订单摘要 */
  const relatedOrder = computed(() => detail.value.order);
  /** 通道回调 */
  const callbacks = computed(() => detail.value.callbacks ?? []);
  /** 商户通知 */
  const notices = computed(() => detail.value.notices ?? []);

  /** 路由参数是否有效 */
  const isValid = computed(() => routeContext.isValid.value);

  /** 订单类型(normal/gateway, 用于回跳支付详情) */
  const orderType = computed(() => relatedOrder.value?.orderType ?? refund.value?.tradeType ?? '');

  /** 聚合区块(未下发时按全量展示) */
  const sections = computed<string[]>(() => detail.value.permittedSections ?? ['trade', 'callback', 'notice']);

  /** 退款同步权限(与列表页同步/手动关闭同码) */
  const canManageRefund = computed(() => hasPermission(PermCodes.Trade.Refund.MANAGE));

  /** 退款状态 */
  const refundStatus = computed(() => refund.value?.status);

  /** 是否部分退款(退款金额小于原订单金额) */
  const isPartialRefund = computed(() => {
    const amount = toAmount(refund.value?.amount) ?? 0;
    const orderAmount = toAmount(refund.value?.orderAmount) ?? toAmount(relatedOrder.value?.amount) ?? 0;
    return orderAmount > 0 && amount > 0 && amount < orderAmount;
  });

  /** 头部状态标签(首项为退款状态, 其后为部分/全额退款; 交易形态在要素行展示) */
  const statusTags = computed<StatusTag[]>(() => {
    const tags: StatusTag[] = [];
    if (refundStatus.value) {
      tags.push({
        color: refundStatusColorMap[refundStatus.value] ?? 'default',
        text: refundStatusText(refundStatus.value),
      });
    }
    tags.push({
      color: isPartialRefund.value ? 'blue' : 'default',
      text: isPartialRefund.value
        ? $t('payment.order.detail.tag.partialRefund')
        : $t('payment.order.detail.tag.fullRefund'),
    });
    return tags;
  });

  /**
   * 头部要素行(交易形态 / 商户 / 退款号 / 商户退款号)
   *
   * 资金交易号不单列: 与要素行末尾「原支付单」回跳链接是同一个号码, 由该链接展示。
   */
  const metaItems = computed<MetaItem[]>(() => [
    {
      label: $t('payment.order.field.tradeType'),
      value: orderType.value ? tradeTypeText(orderType.value) : undefined,
    },
    {
      label: $t('payment.order.field.merchant'),
      value: refund.value?.mchName
        ? `${refund.value.mchName}${refund.value.mchNo ? ` (${refund.value.mchNo})` : ''}`
        : refund.value?.mchNo,
    },
    { label: $t('payment.order.field.refundNo'), mono: true, value: refund.value?.refundNo },
    { label: $t('payment.order.field.bizRefundNo'), mono: true, value: refund.value?.bizRefundNo },
  ]);

  /** 是否超 7 天未确认的退款中订单(可手动关闭) */
  const canManualClose = computed(() => {
    if (!canManageRefund.value || refundStatus.value !== 'progress') {
      return false;
    }
    if (!refund.value?.createTime) {
      return false;
    }
    return new Date(refund.value.createTime).getTime() < Date.now() - 7 * 24 * 60 * 60 * 1000;
  });

  /** 头部主操作 */
  const primaryActions = computed<HeaderAction[]>(() => {
    if (!canManageRefund.value) {
      return [];
    }
    return [{ key: 'sync', label: $t('payment.order.action.sync') }];
  });

  /** 头部更多操作(危险项恒居末位) */
  const moreActions = computed<HeaderAction[]>(() => {
    const actions: HeaderAction[] = [
      {
        disabled: !refund.value?.refundNo,
        key: 'copy-refund-no',
        label: $t('payment.order.detail.action.copyRefundNo'),
      },
    ];
    if (canManualClose.value) {
      actions.push({ danger: true, key: 'manual-close', label: $t('payment.order.action.manualClose') });
    }
    return actions;
  });

  /**
   * 回调节点: 表达「退款结果的确认方式」而不是「有没有收到回调」
   *
   * 成功回调 → 异步确认; 异常回调在退款已成功时视为重复/晚到(已确认), 未成功时才是回调异常(红叉);
   * 失败/未找到/关闭 → 回调异常(红叉); 仅忽略记录 → 已忽略(同步已确认);
   * 无回调但退款已有终态 → 同步确认(绿勾); 其余 → 等待回调。
   * 正常完成 / 重复回调 / 已忽略不显示时间, 仅回调异常保留发生时间。
   */
  function buildCallbackStep(resultDetermined: boolean): DetailStep {
    const step: DetailStep = { key: 'callback', name: $t('payment.order.detail.step.callbackConfirm') };
    if (!sections.value.includes('callback')) {
      return { ...step, na: true, pendingText: $t('payment.order.detail.step.noPermission') };
    }
    const successCallback = callbacks.value.findLast((item) => item.status === 'success');
    if (successCallback) {
      // 正常完成(异步确认): 结果已确定, 不显示回调时间(时间语义由退款结果节点表达)
      return {
        ...step,
        done: true,
        notes: [{ text: $t('payment.order.detail.step.callbackAsync'), tone: 'muted' }],
      };
    }
    // 异常回调拆两态: 退款已成功时属终态后重复/晚到回调(已确认), 未成功时才是真异常
    const exceptionCallback = callbacks.value.findLast((item) => item.status === 'exception');
    if (exceptionCallback) {
      if (refundStatus.value === 'success') {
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
    const failedCallback = callbacks.value.findLast((item) =>
      ['close', 'fail', 'not_found'].includes(item.status ?? ''),
    );
    if (failedCallback) {
      return {
        ...step,
        error: true,
        time: failedCallback.createTime,
        notes: [{ text: $t('payment.order.detail.step.callbackException'), tone: 'danger' }],
      };
    }
    const ignoredCallback = callbacks.value.findLast((item) => item.status === 'ignore');
    if (ignoredCallback) {
      // 已忽略: 同步已确认, 不显示回调时间(时间语义由退款结果节点表达)
      return {
        ...step,
        done: true,
        notes: [{ text: $t('payment.order.detail.step.callbackIgnored'), tone: 'muted' }],
      };
    }
    // 无任何回调但结果已确定: 由同步返回或主动查单确认, 回调链路以「同步确认」收尾
    if (resultDetermined) {
      return {
        ...step,
        done: true,
        name: $t('payment.order.detail.step.callbackSync'),
        pendingText: $t('payment.order.detail.step.callbackNoCallback'),
      };
    }
    return {
      ...step,
      pendingText:
        refundStatus.value === 'progress'
          ? $t('payment.order.detail.step.callbackWaiting')
          : $t('payment.order.detail.step.pendingReceived'),
    };
  }

  /**
   * 商户通知节点: 表达最近一条退款通知任务的投递结果
   *
   * 成功 → 已完成; 重试耗尽 → 失败(红叉); 重试中 → 状态文案 + 最近时间;
   * 未产生任务时按通知地址与退款终态区分「未配置」「无需通知」「未通知」。
   */
  function buildNoticeStep(refundClosed: boolean): DetailStep {
    const step: DetailStep = { key: 'notice', name: $t('payment.order.detail.step.notice') };
    if (!sections.value.includes('notice')) {
      return { ...step, na: true, pendingText: $t('payment.order.detail.step.noPermission') };
    }
    const refundNotices = notices.value.filter((item) => (item.event ?? '').startsWith('refund.'));
    const refundNotice = latestNoticeOf(refundNotices);
    const noticeSuccess = refundNotice?.success === true;
    const noticeExhausted = !!refundNotice && !noticeSuccess && (refundNotice.delayCount ?? 0) >= MAX_NOTICE_RETRY;
    const noticeRetrying = !!refundNotice && !noticeSuccess && !noticeExhausted && (refundNotice.sendCount ?? 0) > 0;
    return {
      ...step,
      done: noticeSuccess,
      error: noticeExhausted,
      na: !refundNotice && (!refund.value?.notifyUrl || refundClosed),
      pendingText: noticeSuccess
        ? undefined
        : noticeExhausted
          ? $t('payment.order.detail.step.noticeFailed')
          : noticeRetrying
            ? $t('payment.order.detail.step.noticeRetrying', { count: Math.max(refundNotice?.delayCount ?? 0, 1) })
            : !refundNotice && !refund.value?.notifyUrl
              ? $t('payment.order.detail.step.pendingNotConfigured')
              : !refundNotice && refundClosed
                ? $t('payment.order.detail.step.noticeNotNeeded')
                : $t('payment.order.detail.step.pendingNotNotified'),
      time: refundNotice ? (refundNotice.latestTime ?? refundNotice.createTime) : undefined,
    };
  }

  /**
   * 退款进度步骤条
   *
   * 已发生节点带时间; 未发生节点用 pendingText 写事实(未通知 / 未配置 / 退款中),
   * 失败节点带 error 标记(红色叉号, 第二行只保留通道回传的完成时间), 关闭节点用 closed 表达流程终止。
   */
  const steps = computed<DetailStep[]>(() => {
    const status = refundStatus.value;
    const finishTime = refund.value?.finishTime ?? undefined;
    // 已有终态即视为结果已确定(不依赖完成时间: 通道失败可能不返回时间)
    const resultDetermined = !!status && status !== 'progress';
    return [
      {
        done: !!refund.value?.createTime,
        key: 'create',
        name: $t('payment.order.detail.step.raiseRefund'),
        time: refund.value?.createTime ?? undefined,
      },
      buildCallbackStep(resultDetermined),
      {
        // 仅成功算完成; 失败/关闭是终态, 不再染绿(避免「已失败仍带对勾」)
        done: status === 'success' || (!status && !!finishTime),
        closed: status === 'close',
        error: status === 'fail',
        key: 'finish',
        name: status ? refundStatusText(status) : $t('payment.order.detail.step.refundResult'),
        pendingText:
          !finishTime && status === 'progress' ? $t('payment.order.detail.step.pendingRefunding') : undefined,
        time: finishTime,
      },
      buildNoticeStep(status === 'close'),
    ];
  });

  /** 退款动态(发起/回调/通知/结果, 时间倒序) */
  const timelineEvents = computed<TimelineEvent[]>(() => {
    const events: TimelineEvent[] = [];
    if (refund.value?.createTime) {
      events.push({
        key: 'create',
        linkText: $t('payment.order.detail.link.refundInfo'),
        sub: refund.value.reason,
        tab: 'info',
        time: refund.value.createTime,
        title: $t('payment.order.detail.timeline.refundCreated', {
          amount: formatMoney(refund.value.amount),
        }),
      });
    }
    for (const callback of callbacks.value) {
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
    for (const notice of notices.value) {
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
    if (refund.value?.finishTime) {
      events.push({
        key: 'finish',
        tab: 'raw',
        time: refund.value.finishTime,
        title: refund.value.outRefundNo
          ? $t('payment.order.detail.timeline.refundFinishedWithChannelNo', {
              status: refundStatusText(refundStatus.value),
              no: refund.value.outRefundNo,
            })
          : $t('payment.order.detail.timeline.refundFinished', {
              status: refundStatusText(refundStatus.value),
            }),
      });
    }
    return events.toSorted((a, b) => b.time.localeCompare(a.time));
  });

  /** 概览关键信息(只放头部 / 左栏 / 步骤条没有覆盖的事实, 其余不在页签内重复) */
  const overviewKeyInfo = computed<DescItem[]>(() => [
    { label: $t('payment.order.field.reason'), span: 2, value: refund.value?.reason },
    { label: $t('payment.order.detail.field.relatedOrderNo'), mono: true, value: relatedOrder.value?.orderNo },
    {
      label: $t('payment.order.detail.field.relatedBizOrderNo'),
      mono: true,
      value: relatedOrder.value?.bizOrderNo ?? refund.value?.bizOrderNo,
    },
  ]);

  /** 左栏金额构成 */
  const railAmountInfo = computed(() => ({
    orderAmount: toAmount(refund.value?.orderAmount) ?? toAmount(relatedOrder.value?.amount),
    refundAmount: toAmount(refund.value?.amount),
    refundableAmount: toAmount(trade.value?.refundableBalance),
  }));

  /** 左栏原支付 */
  const railPayInfo = computed(() => ({
    bizOrderNo: relatedOrder.value?.bizOrderNo ?? refund.value?.bizOrderNo,
    outOrderNo: refund.value?.outOrderNo ?? trade.value?.outOrderNo,
    payMethodLabel: [
      channelLabel(refund.value?.channel ?? trade.value?.channel),
      productLabel(refund.value?.product ?? trade.value?.product),
    ]
      .filter((item) => item && item !== '-')
      .join(' / '),
    payTime: relatedOrder.value?.payTime ?? trade.value?.payTime,
    tradeNo: refund.value?.tradeNo ?? trade.value?.tradeNo,
  }));

  /** 左栏通道信息 */
  const railChannelInfo = computed(() => ({
    channelAppId: refund.value?.channelAppId ?? trade.value?.channelAppId,
    channelLabel: channelLabel(refund.value?.channel ?? trade.value?.channel),
    channelMchNo: refund.value?.channelMchNo ?? trade.value?.channelMchNo,
    outRefundNo: refund.value?.outRefundNo,
    productLabel: productLabel(refund.value?.product ?? trade.value?.product),
  }));

  /** 可见 Tab(消息与回调按聚合区块裁剪) */
  const visibleTabs = computed<RefundTabItem[]>(() => {
    const tabs: RefundTabItem[] = [
      { key: 'overview', label: $t('payment.order.detail.tab.overview') },
      { key: 'info', label: $t('payment.order.detail.tab.info') },
    ];
    const hasCallback = sections.value.includes('callback');
    const hasNotice = sections.value.includes('notice');
    if (hasCallback || hasNotice) {
      tabs.push({
        count: callbacks.value.length + notices.value.length,
        key: 'msg',
        label: $t('payment.order.detail.tab.msg'),
      });
    }
    tabs.push({ key: 'raw', label: $t('payment.order.detail.tab.raw') });
    return tabs;
  });

  /**
   * 解析 Tab 标识
   */
  function parseTab(raw: unknown): RefundTab | undefined {
    const value = normalizeRouteQueryValue(raw) as RefundTab;
    return TAB_KEYS.has(value) ? value : undefined;
  }

  /**
   * Tab 落点校验(不可见/非法时回落到概览)
   */
  function reconcileTab() {
    if (!visibleTabs.value.some((tab) => tab.key === activeTab.value)) {
      activeTab.value = 'overview';
    }
  }

  /**
   * 切换 Tab(同步到 ?tab=)
   */
  function selectTab(tab: string) {
    const next = parseTab(tab);
    if (!next) {
      return;
    }
    if (!visibleTabs.value.some((item) => item.key === next)) {
      message.warning($t('payment.order.detail.msg.refundTabUnsupported'));
      return;
    }
    activeTab.value = next;
    if (route.query.tab !== next) {
      router.replace({ path: OWN_PATH, query: { ...route.query, tab: next } });
    }
  }

  /**
   * Tab 点击(a-tabs change 入参)
   */
  function handleTabChange(key: number | string) {
    selectTab(String(key));
  }

  /**
   * 加载退款聚合详情
   */
  function loadDetail() {
    if (!isValid.value) {
      return;
    }
    const id = routeContext.query.value.id;
    if (!id) {
      return;
    }
    loading.value = true;
    OrderDetailApi.getRefundDetail(id)
      .then(({ data }) => {
        detail.value = data || {};
        // 页签标题动态化(仅本页激活时; 缓存态下不覆盖当前激活页签)
        if (route.path === OWN_PATH && refund.value?.refundNo) {
          setTabObjectTitle(refund.value.refundNo);
        }
        reconcileTab();
      })
      .finally(() => {
        loading.value = false;
      });
  }

  // 仅响应本页路由: id 变化重载详情, tab 变化同步激活页
  watch(
    useOwnRouteQuery(OWN_PATH),
    (query) => {
      if (!query) {
        return;
      }
      const id = normalizeRouteQueryValue(query.id);
      if (!id) {
        return;
      }
      const changed = id !== currentId.value;
      currentId.value = id;
      const requested = parseTab(query.tab);
      activeTab.value = requested && visibleTabs.value.some((tab) => tab.key === requested) ? requested : 'overview';
      if (changed) {
        loadDetail();
      }
    },
    { immediate: true },
  );

  return {
    activeTab,
    callbacks,
    handleTabChange,
    isValid,
    loadDetail,
    loading,
    metaItems,
    moreActions,
    notices,
    orderType,
    overviewKeyInfo,
    primaryActions,
    railAmountInfo,
    railChannelInfo,
    railPayInfo,
    refund,
    refundStatus,
    relatedOrder,
    routeContext,
    selectTab,
    statusTags,
    steps,
    timelineEvents,
    trade,
    visibleTabs,
  };
}
