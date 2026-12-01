import type { HeaderAction, PayOrderDetailResult } from '../types';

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
import { toAmount } from '../constants';
import {
  buildMetaItems,
  buildOverviewKeyInfo,
  buildRailInfo,
  buildStatusTags,
  buildSteps,
  buildTimelineEvents,
  type PayDetailViewContext,
} from './payDetailView';
import { useOwnRouteQuery } from './useOwnRouteQuery';

/** 本页路由 path(静态隐藏路由按入口分三条, 共用本组件, 见 router/routes/core.ts) */
const OWN_PATHS = ['/trade/order/detail', '/trade/pay-order/gateway/detail', '/trade/pay-trade/detail'];
/** 详情缺失/直接打开时的兜底列表(按入口 route.meta.activePath, 缺省普通支付订单) */
const FALLBACK_PATH = '/trade/pay-order/normal';

/** Tab 标识(与原型 ?tab= 取值一致) */
export type PayDetailTab = 'alloc' | 'complaint' | 'fund' | 'goods' | 'msg' | 'order' | 'overview' | 'raw';

/** Tab 项 */
export interface PayDetailTabItem {
  key: PayDetailTab;
  label: string;
  count?: number;
}

const TAB_KEYS = new Set<PayDetailTab>(['alloc', 'complaint', 'fund', 'goods', 'msg', 'order', 'overview', 'raw']);

/**
 * 支付详情页数据模型
 *
 * 负责聚合详情加载(普通/网关按类型选端点)、状态/金额/步骤条/时间线/左栏/头部等派生数据,
 * 以及 Tab 可见性裁剪; 页面只保留操作分发与模板。
 * query 读取用 useRequiredRouteQuery 校验 + useOwnRouteQuery 门控(缓存页安全)。
 */
export function usePayDetailData() {
  const route = useRoute();
  const router = useRouter();
  const { message } = useMessage();
  const { hasPermission } = usePermission();
  const { setTabObjectTitle } = useDynamicTabTitle($t('menu.trade.payDetail'));
  const { channelLabel, methodLabel, productLabel } = useOrderLabels();

  // 入口列表(route.meta.activePath 指向来源列表, 直接打开链接时兜底回对应列表)
  const entryFallbackPath = (route.meta.activePath as string | undefined) || FALLBACK_PATH;
  // 必填 query 校验(type + id), 缺失时兜底回入口列表
  const routeContext = useRequiredRouteQuery({
    keys: ['type', 'id'],
    messageKey: 'payment.order.detail.msg.missingContext',
    fallbackPath: entryFallbackPath,
  });

  // 详情聚合数据
  const detail = ref<PayOrderDetailResult>({});
  const loading = ref(false);
  // 当前 Tab
  const activeTab = ref<PayDetailTab>('overview');
  // 当前详情键(type:id), query 变化时判断是否需要重新加载
  const currentKey = ref('');

  /** 订单类型(以 query 为准, 后端返回体兜底) */
  const detailType = computed<'' | 'gateway' | 'normal'>(() => {
    const queryType = routeContext.query.value.type;
    if (queryType === 'normal' || queryType === 'gateway') {
      return queryType;
    }
    const responseType = detail.value.orderType;
    return responseType === 'gateway' || responseType === 'normal' ? responseType : '';
  });

  /** 路由参数是否有效(type 仅允许 normal/gateway) */
  const isValid = computed(() => routeContext.isValid.value && !!detailType.value);

  const orderType = computed(() => detailType.value);

  /** 普通订单 */
  const normalOrder = computed(() => detail.value.normalOrder);
  /** 网关订单 */
  const gatewayOrder = computed(() => detail.value.gatewayOrder);
  /** 当前订单(按类型取) */
  const order = computed(() => (orderType.value === 'gateway' ? gatewayOrder.value : normalOrder.value));
  /** 资金交易 */
  const trade = computed(() => detail.value.trade);
  /** 退款记录 */
  const refunds = computed(() => detail.value.refunds ?? []);
  /** 分账记录 */
  const allocs = computed(() => detail.value.allocs ?? []);
  /** 资金流水 */
  const fundFlows = computed(() => detail.value.fundFlows ?? []);
  /** 通道回调 */
  const callbacks = computed(() => detail.value.callbacks ?? []);
  /** 商户通知 */
  const notices = computed(() => detail.value.notices ?? []);
  /** 异常订单 */
  const abnormalOrders = computed(() => detail.value.abnormalOrders ?? []);
  /** 投诉工单(随详情聚合下发, 最多 50 条) */
  const complaints = computed(() => detail.value.complaints ?? []);

  /** 聚合区块(trade/refund/alloc/fundFlow/callback/notice/abnormal/complaint) */
  const sections = computed<string[]>(
    () =>
      detail.value.permittedSections ?? [
        'trade',
        'refund',
        'alloc',
        'fundFlow',
        'callback',
        'notice',
        'abnormal',
        'complaint',
      ],
  );

  /** 金额(分): 订单金额优先, 缺失回落到交易金额 */
  const orderAmount = computed(() => toAmount(order.value?.amount) ?? toAmount(trade.value?.amount));
  /** 已退金额(分, 仅统计成功退款) */
  const refundedAmount = computed(() => {
    let sum = 0;
    for (const item of refunds.value) {
      if (item.status === 'success') {
        sum += toAmount(item.amount) ?? 0;
      }
    }
    return sum;
  });
  /** 可退余额(分) */
  const refundableAmount = computed(() => toAmount(trade.value?.refundableBalance));
  /** 业务状态 */
  const orderStatus = computed(() => order.value?.status);
  /** 资金状态 */
  const tradeStatus = computed(() => trade.value?.status);
  /** 商户业务单号 */
  const bizOrderNo = computed(() => order.value?.bizOrderNo);
  /** 平台业务单号 */
  const orderNo = computed(() => order.value?.orderNo);
  /** 资金交易号 */
  const tradeNo = computed(() => trade.value?.tradeNo ?? order.value?.tradeNo);
  /** 支付成功时间 */
  const payTime = computed(() => trade.value?.payTime ?? order.value?.payTime);

  /** 已支付(资金成功) */
  const isPaid = computed(() => tradeStatus.value === 'success');

  /** 发起退款(退款权限 + 资金成功 + 可退余额 > 0) */
  const canRefund = computed(
    () => hasPermission(PermCodes.Trade.Refund.MANAGE) && isPaid.value && (refundableAmount.value ?? 0) > 0,
  );
  /** 发起分账(分账权限 + 资金成功 + 待分账) */
  const canAlloc = computed(
    () => hasPermission(PermCodes.Trade.Alloc.MANAGE) && isPaid.value && trade.value?.allocStatus === 'none',
  );
  /** 完结分账(分账权限 + 资金成功 + 待分账 none 或已分账未完结 allocated) */
  const canFinishAlloc = computed(
    () =>
      hasPermission(PermCodes.Trade.Alloc.MANAGE) &&
      isPaid.value &&
      ['allocated', 'none'].includes(trade.value?.allocStatus ?? ''),
  );
  /** 关闭订单(订单管理权限 + 待支付/支付中) */
  const canClose = computed(
    () => hasPermission(PermCodes.Trade.Order.MANAGE) && ['paying', 'wait_pay'].includes(orderStatus.value ?? ''),
  );
  /** 同步状态(订单管理权限 + 交易非终态) */
  const canSync = computed(
    () =>
      hasPermission(PermCodes.Trade.Order.MANAGE) &&
      !!trade.value &&
      !['cancel', 'close', 'fail'].includes(tradeStatus.value ?? ''),
  );

  /** 头部主操作(按状态矩阵收敛: 待支付→关闭/同步, 已支付→退款/分账) */
  const primaryActions = computed<HeaderAction[]>(() => {
    const actions: HeaderAction[] = [];
    if (isPaid.value) {
      if (canRefund.value) {
        actions.push({ key: 'refund', label: $t('payment.order.detail.action.refund') });
      }
      if (canAlloc.value) {
        actions.push({ key: 'alloc', label: $t('payment.order.action.alloc') });
      }
      return actions;
    }
    if (['failed', 'paying', 'wait_pay'].includes(orderStatus.value ?? '')) {
      if (canSync.value) {
        actions.push({ key: 'sync', label: $t('payment.order.action.sync') });
      }
      if (canClose.value) {
        actions.push({ danger: true, key: 'close', label: $t('payment.order.action.close') });
      }
    }
    return actions;
  });

  /** 头部更多操作(危险项恒居末位) */
  const moreActions = computed<HeaderAction[]>(() => {
    const primaryKeys = new Set(primaryActions.value.map((action) => action.key));
    const actions: HeaderAction[] = [];
    if (canSync.value && !primaryKeys.has('sync')) {
      actions.push({ key: 'sync', label: $t('payment.order.action.sync') });
    }
    // 完结分账: 待分账/已分账未完结时的收尾入口(解冻剩余冻结资金)
    if (canFinishAlloc.value && !primaryKeys.has('finish-alloc')) {
      actions.push({ key: 'finish-alloc', label: $t('payment.order.alloc.finish.action') });
    }
    actions.push({
      disabled: !tradeNo.value,
      key: 'copy-trade-no',
      label: $t('payment.order.detail.action.copyTradeNo'),
    });
    if (canClose.value && !primaryKeys.has('close')) {
      actions.push({ danger: true, key: 'close', label: $t('payment.order.action.close') });
    }
    return actions;
  });

  /** 视图模型上下文(聚合详情 → 头部/概览/步骤条/时间线/左栏) */
  const viewContext = computed<PayDetailViewContext>(() => ({
    allocs: allocs.value,
    bizOrderNo: bizOrderNo.value,
    callbacks: callbacks.value,
    labels: { channelLabel, methodLabel, productLabel },
    notices: notices.value,
    notifyUrl: order.value?.notifyUrl,
    order: order.value,
    orderAmount: orderAmount.value,
    orderNo: orderNo.value,
    orderStatus: orderStatus.value,
    orderType: orderType.value,
    payTime: payTime.value,
    refundedAmount: refundedAmount.value,
    refundableAmount: refundableAmount.value,
    refunds: refunds.value,
    sections: sections.value,
    trade: trade.value,
    tradeNo: tradeNo.value,
    tradeStatus: tradeStatus.value,
  }));

  /** 头部状态标签 */
  const statusTags = computed(() => buildStatusTags(viewContext.value));
  /** 头部要素行 */
  const metaItems = computed(() => buildMetaItems(viewContext.value));
  /** 概览关键信息 */
  const overviewKeyInfo = computed(() => buildOverviewKeyInfo(viewContext.value));
  /** 生命周期步骤条 */
  const steps = computed(() => buildSteps(viewContext.value));
  /** 最近动态时间线(订单/交易/退款/回调/通知/分账事件, 时间倒序) */
  const timelineEvents = computed(() => buildTimelineEvents(viewContext.value));

  /** 可见 Tab(按 permittedSections 裁剪, 概览/订单信息/商品/原始数据恒显示) */
  const visibleTabs = computed<PayDetailTabItem[]>(() => {
    const tabs: PayDetailTabItem[] = [
      { key: 'overview', label: $t('payment.order.detail.tab.overview') },
      { key: 'order', label: $t('payment.order.detail.tab.order') },
      // 商品明细: 恒显示, 无商品时页签内给空态(说明该单未提交商品快照)
      {
        count: order.value?.goodsDetail?.length ?? 0,
        key: 'goods',
        label: $t('payment.order.detail.tab.goods'),
      },
    ];
    if (sections.value.some((section) => ['fundFlow', 'refund', 'trade'].includes(section))) {
      tabs.push({ count: refunds.value.length, key: 'fund', label: $t('payment.order.detail.tab.fund') });
    }
    if (sections.value.includes('alloc')) {
      tabs.push({ count: allocs.value.length, key: 'alloc', label: $t('payment.order.detail.tab.alloc') });
    }
    if (sections.value.some((section) => ['abnormal', 'complaint'].includes(section))) {
      tabs.push({
        // 投诉与异常角标 = 投诉 + 异常单(与页签内分节一致)
        count: complaints.value.length + abnormalOrders.value.length,
        key: 'complaint',
        label: $t('payment.order.detail.tab.complaint'),
      });
    }
    if (sections.value.some((section) => ['callback', 'notice'].includes(section))) {
      tabs.push({
        // 消息角标 = 回调 + 通知
        count: callbacks.value.length + notices.value.length,
        key: 'msg',
        label: $t('payment.order.detail.tab.msg'),
      });
    }
    tabs.push({ key: 'raw', label: $t('payment.order.detail.tab.raw') });
    return tabs;
  });

  /** 左栏金额构成 */
  const railAmountInfo = computed(() => buildRailInfo(viewContext.value).amountInfo);
  /** 左栏通道信息 */
  const railChannelInfo = computed(() => buildRailInfo(viewContext.value).channelInfo);

  /**
   * 解析 Tab 标识
   */
  function parseTab(raw: unknown): PayDetailTab | undefined {
    const value = normalizeRouteQueryValue(raw) as PayDetailTab;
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
   * 切换 Tab(同步到 ?tab=, 供回调/通知等页面反向深链)
   */
  function selectTab(tab: string) {
    const next = parseTab(tab);
    if (!next) {
      return;
    }
    if (!visibleTabs.value.some((item) => item.key === next)) {
      message.warning($t('payment.order.detail.msg.tabUnsupported'));
      return;
    }
    activeTab.value = next;
    if (route.query.tab !== next) {
      router.replace({ path: route.path, query: { ...route.query, tab: next } });
    }
  }

  /**
   * Tab 点击(a-tabs change 入参)
   */
  function handleTabChange(key: number | string) {
    selectTab(String(key));
  }

  /**
   * 加载聚合详情(普通/网关按类型选端点)
   */
  function loadDetail() {
    if (!isValid.value) {
      return;
    }
    const id = routeContext.query.value.id;
    const type = detailType.value;
    if (!id || !type) {
      return;
    }
    loading.value = true;
    const request = type === 'gateway' ? OrderDetailApi.getGatewayDetail(id) : OrderDetailApi.getNormalDetail(id);
    request
      .then(({ data }) => {
        detail.value = data || {};
        // 页签标题动态化(仅本页激活时; 缓存态下不覆盖当前激活页签)
        if (OWN_PATHS.includes(route.path) && orderNo.value) {
          setTabObjectTitle(orderNo.value);
        }
        reconcileTab();
      })
      .finally(() => {
        loading.value = false;
      });
  }

  // 仅响应本页路由: query 变化(type/id)重载详情, tab 变化同步激活页
  watch(
    useOwnRouteQuery(OWN_PATHS),
    (query) => {
      if (!query) {
        return;
      }
      const type = normalizeRouteQueryValue(query.type);
      const id = normalizeRouteQueryValue(query.id);
      if (!id || (type !== 'normal' && type !== 'gateway')) {
        return;
      }
      const key = `${type}:${id}`;
      const changed = key !== currentKey.value;
      currentKey.value = key;
      const requested = parseTab(query.tab);
      activeTab.value = requested && visibleTabs.value.some((tab) => tab.key === requested) ? requested : 'overview';
      if (changed) {
        loadDetail();
      }
    },
    { immediate: true },
  );

  return {
    abnormalOrders,
    activeTab,
    allocs,
    bizOrderNo,
    callbacks,
    canAlloc,
    canFinishAlloc,
    canRefund,
    complaints,
    fundFlows,
    gatewayOrder,
    handleTabChange,
    isValid,
    loadDetail,
    loading,
    metaItems,
    moreActions,
    normalOrder,
    notices,
    order,
    orderAmount,
    orderNo,
    orderStatus,
    orderType,
    overviewKeyInfo,
    payTime,
    primaryActions,
    railAmountInfo,
    railChannelInfo,
    refundedAmount,
    refundableAmount,
    refunds,
    routeContext,
    sections,
    selectTab,
    statusTags,
    steps,
    timelineEvents,
    trade,
    tradeNo,
    tradeStatus,
    visibleTabs,
  };
}
