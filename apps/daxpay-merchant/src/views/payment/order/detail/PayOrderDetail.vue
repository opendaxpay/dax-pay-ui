<script lang="ts" setup>
  import type { DetailStepNote } from '@daxpay/ui-biz/components/order-detail';

  import type { PayOrderView } from './types';

  import type { GatewayOrderResult } from '#/api/payment/order/gateway-order.api';
  import type { NormalOrderResult } from '#/api/payment/order/normal-order.api';
  import type { PayOrderDetailResult } from '#/views/payment/order/detail/types';

  import { computed, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { DetailSteps, PayDetailHeader } from '@daxpay/ui-biz/components/order-detail';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

  import { MchNoticeApi } from '#/api/payment/notice/mch-notice.api';
  import { AllocOrderApi } from '#/api/payment/order/alloc-order.api';
  import { OrderCloseApi } from '#/api/payment/order/close.api';
  import { OrderDetailApi } from '#/api/payment/order/order-detail.api';
  import { PayTradeApi } from '#/api/payment/order/pay-trade.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

  import AllocDrawer from '../components/AllocDrawer.vue';
  import RefundModal from '../components/RefundModal.vue';
  import { useTradeActions } from '../composables/useTradeActions';
  import PayAllocTab from './components/PayAllocTab.vue';
  import PayComplaintTab from './components/PayComplaintTab.vue';
  import PayFundTab from './components/PayFundTab.vue';
  import PayGoodsTab from './components/PayGoodsTab.vue';
  import PayMessageTab from './components/PayMessageTab.vue';
  import PayOrderInfoTab from './components/PayOrderInfoTab.vue';
  import PayOrderRail from './components/PayOrderRail.vue';
  import PayOverviewTab from './components/PayOverviewTab.vue';
  import PayRawTab from './components/PayRawTab.vue';
  import { moneyText, toAmount } from './detailDictionaries';
  import { buildPayActions, buildPayMetaItems, buildPayStatusTags, buildPaySteps } from './display';

  defineOptions({ name: 'PayOrderDetail' });

  /** 投诉详情路由 */
  const COMPLAINT_DETAIL_PATH = '/trade/complaint/detail';

  /**
   * 支付详情(商户端独立路由页)
   *
   * 以订单为锚、资金交易内联: 头部卡(金额行/要素行/步骤条) + 左栏摘要 + 业务 Tab。
   * 深链按入口分三条(普通 `/trade/order/detail` / 网关 `/trade/pay-order/gateway/detail` / 支付交易 `/trade/pay-trade/detail`), query 同为 type+id+tab;
   * 商户端为当前商户上下文, 不展示商户维度; 关联分节按后端 permittedSections 裁剪。
   */
  const route = useRoute();
  const router = useRouter();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  const ALL_SECTIONS = ['trade', 'refund', 'alloc', 'fundFlow', 'callback', 'notice', 'abnormal', 'complaint'];

  // 必填 query 校验(详情页非缓存页, 自身 path 即 setup 时的 route.path; 兜底列表按入口 meta.activePath)
  const {
    query: routeQuery,
    isValid,
    isRouteActive,
    goFallback,
  } = useRequiredRouteQuery({
    keys: ['type', 'id'],
    messageKey: 'payment.order.detail.missingPayContext',
    fallbackPath: (route.meta.activePath as string | undefined) ?? '/trade/pay-order/normal',
  });

  // 本页激活态 query 门控(缓存页安全: 仅当前路由为本页时产出, 离开缓存态为 undefined)
  const ownedQuery = computed(() => (isRouteActive.value ? routeQuery.value : undefined));

  // 动态页签标题「单号 · 支付详情」
  const { setTabObjectTitle } = useDynamicTabTitle($t('payment.order.detail.payPageTitle'));

  const loading = ref(false);
  const detail = ref<PayOrderDetailResult>({});
  const activeTab = ref('overview');
  const loadedKey = ref('');

  // 退款弹窗 / 发起分账抽屉
  const refundModalRef = ref<InstanceType<typeof RefundModal>>();
  const allocDrawerRef = ref<InstanceType<typeof AllocDrawer>>();

  // 交易形态(query 优先, 响应体兜底)
  const orderType = computed(() => {
    const queryType = routeQuery.value.type;
    if (queryType === 'normal' || queryType === 'gateway') {
      return queryType;
    }
    const responseType = detail.value.orderType;
    return responseType === 'gateway' || responseType === 'normal' ? responseType : '';
  });

  const normalOrder = computed<NormalOrderResult | undefined>(() => detail.value.normalOrder);
  const gatewayOrder = computed<GatewayOrderResult | undefined>(() => detail.value.gatewayOrder);
  // 当前订单(按类型取)
  const order = computed(() => (orderType.value === 'gateway' ? gatewayOrder.value : normalOrder.value));
  const trade = computed(() => detail.value.trade);

  // 聚合分节(未下发时按全量展示)
  const sections = computed<string[]>(() => detail.value.permittedSections ?? ALL_SECTIONS);

  /**
   * 归一视图: 订单(普通/网关)与资金交易字段合并, 子组件只消费一份扁平结构
   */
  const view = computed<PayOrderView>(() => {
    const o = order.value;
    const t = trade.value;
    const g = gatewayOrder.value;
    const n = normalOrder.value;
    return {
      id: o?.id,
      appId: o?.appId,
      appName: o?.appName,
      orderNo: o?.orderNo,
      bizOrderNo: o?.bizOrderNo,
      gatewayType: g?.gatewayType,
      source: o?.source,
      title: o?.title,
      description: o?.description,
      status: o?.status,
      notifyUrl: o?.notifyUrl,
      returnUrl: o?.returnUrl,
      attach: o?.attach,
      expiredTime: o?.expiredTime,
      amount: toAmount(o?.amount),
      channel: o?.channel ?? t?.channel,
      method: o?.method ?? t?.method,
      product: o?.product ?? t?.product,
      capability: o?.capability,
      provider: g?.provider ?? t?.provider,
      limitPay: g?.limitPay,
      clientEnv: g?.clientEnv,
      device: g?.device,
      payTime: o?.payTime ?? t?.payTime,
      closeTime: o?.closeTime ?? t?.closeTime,
      channelMchNo: o?.channelMchNo ?? t?.channelMchNo,
      channelAppId: o?.channelAppId ?? t?.channelAppId,
      clientIp: o?.clientIp,
      terminalNo: n?.terminalNo,
      outTerminalNo: n?.outTerminalNo,
      storeNo: o?.storeNo ?? t?.storeNo,
      qrCode: n?.qrCode,
      goodsDetail: o?.goodsDetail,
      buyerId: o?.buyerId ?? t?.buyerId,
      openid: o?.openid ?? t?.openid,
      authCode: t?.authCode,
      tradeProduct: o?.tradeProduct ?? t?.tradeProduct,
      tradeWay: o?.tradeWay ?? t?.tradeWay,
      bankType: o?.bankType ?? t?.bankType,
      promotionType: g?.promotionType ?? t?.promotionType,
      transOrderNo: g?.transOrderNo ?? t?.transOrderNo,
      relationOrderNo: g?.relationOrderNo ?? t?.relationOrderNo,
      payBody: o?.payBody ?? t?.payBody,
      payBodyType: o?.payBodyType ?? t?.payBodyType,
      extraParam: g?.extraParam,
      errorMsg: o?.errorMsg ?? t?.errorMsg,
      createTime: o?.createTime,
      // 资金交易归一
      tradeType: orderType.value,
      tradeNo: t?.tradeNo ?? o?.tradeNo,
      outOrderNo: t?.outOrderNo ?? o?.outOrderNo,
      fundStatus: t?.status ?? o?.fundStatus,
      postedAmount: toAmount(t?.postedAmount),
      refundableBalance: toAmount(t?.refundableBalance ?? o?.refundableBalance),
      allocStatus: t?.allocStatus,
      trade: t,
      // 关联资源
      refunds: detail.value.refunds ?? [],
      allocs: detail.value.allocs ?? [],
      fundFlows: detail.value.fundFlows ?? [],
      callbacks: detail.value.callbacks ?? [],
      notices: detail.value.notices ?? [],
      abnormalOrders: detail.value.abnormalOrders ?? [],
      complaints: detail.value.complaints ?? [],
      permittedSections: sections.value,
    };
  });

  // 已退款金额(分, 仅统计成功退款)
  const refundedAmount = computed(() =>
    (view.value.refunds ?? [])
      .filter((row) => row.status === 'success')
      .reduce((sum, row) => sum + (toAmount(row.amount) ?? 0), 0),
  );

  // 退款笔数/分账笔数/消息条数(用于 Tab 角标)
  const refundCount = computed(() => view.value.refunds?.length ?? 0);
  const allocCount = computed(() => view.value.allocs?.length ?? 0);
  const messageCount = computed(() => (view.value.callbacks?.length ?? 0) + (view.value.notices?.length ?? 0));

  // 未完结(待处理 + 处理中)投诉数: 概览警示使用
  const activeComplaintCount = computed(
    () => (view.value.complaints ?? []).filter((item) => ['pending', 'processing'].includes(item.status ?? '')).length,
  );
  /** 待处理投诉数(决定概览警示级别: 有待处理用 error, 仅处理中用 warning) */
  const pendingComplaintCount = computed(
    () => (view.value.complaints ?? []).filter((item) => item.status === 'pending').length,
  );
  /** 概览投诉警示级别 */
  const complaintAlertType = computed<'error' | 'warning'>(() =>
    pendingComplaintCount.value > 0 ? 'error' : 'warning',
  );

  /**
   * 去处理投诉: 仅 1 条未完结时直达投诉详情, 多条跳投诉列表并按交易号筛选
   */
  function goComplaintHandle() {
    const active = (view.value.complaints ?? []).filter((item) =>
      ['pending', 'processing'].includes(item.status ?? ''),
    );
    const only = active.length === 1 ? active[0] : undefined;
    if (only?.id) {
      router.push({ path: COMPLAINT_DETAIL_PATH, query: { id: only.id } });
      return;
    }
    router.push({ path: '/trade/complaint', query: view.value.tradeNo ? { tradeNo: view.value.tradeNo } : {} });
  }

  /** Tab 项(数量为 0 时不渲染角标) */
  interface PayTabItem {
    count?: number;
    key: string;
    label: string;
  }

  // 可见 Tab(按 permittedSections 裁剪: 资金/分账/消息无权限分节时不显示页签; 概览/订单信息/商品/原始数据恒显示)
  const visibleTabs = computed<PayTabItem[]>(() => {
    const tabs: PayTabItem[] = [
      { key: 'overview', label: $t('payment.order.detail.tab.overview') },
      { key: 'order', label: $t('payment.order.detail.tab.order') },
      // 商品明细: 恒显示, 无商品时页签内给空态(说明该单未提交商品快照)
      { count: view.value.goodsDetail?.length ?? 0, key: 'goods', label: $t('payment.order.detail.tab.goods') },
    ];
    if (sections.value.some((section) => ['fundFlow', 'refund', 'trade'].includes(section))) {
      tabs.push({ count: refundCount.value, key: 'fund', label: $t('payment.order.detail.tab.fund') });
    }
    if (sections.value.includes('alloc')) {
      tabs.push({ count: allocCount.value, key: 'alloc', label: $t('payment.order.detail.tab.alloc') });
    }
    if (sections.value.some((section) => ['abnormal', 'complaint'].includes(section))) {
      tabs.push({
        count: (view.value.complaints?.length ?? 0) + (view.value.abnormalOrders?.length ?? 0),
        key: 'complaint',
        label: $t('payment.order.detail.tab.complaint'),
      });
    }
    if (sections.value.some((section) => ['callback', 'notice'].includes(section))) {
      tabs.push({ count: messageCount.value, key: 'msg', label: $t('payment.order.detail.tab.msg') });
    }
    tabs.push({ key: 'raw', label: $t('payment.order.detail.tab.raw') });
    return tabs;
  });

  // 可见 Tab 键集合
  const tabKeys = computed(() => visibleTabs.value.map((tab) => tab.key));

  // 头部主操作可用性
  const isPaid = computed(() => view.value.fundStatus === 'success');
  const canRefund = computed(
    () => hasPermission(PermCodes.Trade.Refund.MANAGE) && isPaid.value && (view.value.refundableBalance ?? 0) > 0,
  );
  const canAlloc = computed(
    () =>
      hasPermission(PermCodes.Trade.Alloc.MANAGE) &&
      isPaid.value &&
      // 待分账可发起首笔分账, 已分账未完结(多次分账中间态)可继续分账
      ['allocated', 'none'].includes(view.value.allocStatus ?? ''),
  );
  // 完结分账入口: 待分账/已分账未完结时可用(完结单解冻剩余冻结资金, 完结后不可再分账)
  const canFinishAlloc = computed(
    () =>
      hasPermission(PermCodes.Trade.Alloc.MANAGE) &&
      isPaid.value &&
      ['allocated', 'none'].includes(view.value.allocStatus ?? '') &&
      !!view.value.tradeNo,
  );
  const canClose = computed(
    () => hasPermission(PermCodes.Trade.Order.MANAGE) && ['paying', 'wait_pay'].includes(view.value.status ?? ''),
  );
  // 同步以资金交易为锚(权限与商户端资金交易列表同码), 需已生成交易且非终态
  const canSync = computed(
    () =>
      hasPermission(PermCodes.Trade.Fund.MANAGE) &&
      !!view.value.trade?.id &&
      !['cancel', 'close', 'fail', 'success'].includes(view.value.fundStatus ?? ''),
  );
  const canResendNotice = computed(() => hasPermission(PermCodes.Trade.Notice.MANAGE));

  // 头部卡展示数据(状态标签/要素行/步骤条/操作矩阵, 与运营端共用展示组件契约)
  const statusTags = computed(() => buildPayStatusTags(view.value, refundedAmount.value));
  const metaItems = computed(() => buildPayMetaItems(view.value));
  const paySteps = computed(() => buildPaySteps(view.value));
  const amountText = computed(() => moneyText(view.value.amount) ?? '-');
  const headerActions = computed(() =>
    buildPayActions({
      canAlloc: canAlloc.value,
      canClose: canClose.value,
      canFinishAlloc: canFinishAlloc.value,
      canRefund: canRefund.value,
      canSync: canSync.value,
      isPaid: isPaid.value,
      orderStatus: view.value.status,
    }),
  );
  const primaryActions = computed(() => headerActions.value.primaryActions);
  const moreActions = computed(() => headerActions.value.moreActions);

  // 交易操作(同步/关闭)
  const { handleSync, handleClose } = useTradeActions({
    syncFn: (id) => PayTradeApi.sync(id),
    closeFn: (row) => OrderCloseApi.close(row.id!, row.tradeType || 'normal'),
    onSuccess: loadDetail,
  });

  /**
   * 按路由 query 加载聚合详情
   */
  function loadDetail() {
    const id = routeQuery.value.id;
    const type = String(routeQuery.value.type || '');
    if (!id || !type) {
      return;
    }
    if (type !== 'normal' && type !== 'gateway') {
      message.warning($t('payment.order.detail.invalidOrderType'));
      goFallback();
      return;
    }
    loading.value = true;
    const request = type === 'gateway' ? OrderDetailApi.getGatewayDetail(id) : OrderDetailApi.getNormalDetail(id);
    request
      .then(({ data }) => {
        detail.value = data ?? {};
        updateTabTitle();
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 动态页签标题(仅本页激活时改, 防止迟到回调改掉当前页签)
   */
  function updateTabTitle() {
    if (!isRouteActive.value) {
      return;
    }
    const no = view.value.orderNo || view.value.bizOrderNo;
    if (no) {
      setTabObjectTitle(no);
    }
  }

  /**
   * 从路由同步 Tab(非法值回落概览)
   */
  function syncTabFromQuery(tab: unknown) {
    const key = String(tab ?? '');
    activeTab.value = tabKeys.value.includes(key) ? key : 'overview';
  }

  /**
   * 切换 Tab 并写回路由 query(浏览器后退可回到上一个 Tab)
   */
  function handleTabChange(key: number | string) {
    const next = String(key);
    activeTab.value = next;
    router.replace({ path: route.path, query: { ...route.query, tab: next } });
  }

  /**
   * 步骤副行补充项点击(如退款状态, 统一切对应 Tab)
   */
  function handleNoteSelect(note: DetailStepNote) {
    if (note.tab) {
      handleTabChange(note.tab);
    }
  }

  // 数据加载门控: 仅本页激活时按 query 加载, 离开缓存态(query 为 undefined)跳过
  watch(
    ownedQuery,
    (query) => {
      if (!query) {
        loadedKey.value = '';
        return;
      }
      // tab 不在必填键内(仅校验 type/id), 本处已由激活态门控, 可直接读当前路由 query
      syncTabFromQuery(route.query.tab);
      const id = String(query.id ?? '');
      const type = String(query.type ?? '');
      const key = `${type}:${id}`;
      if (id && key !== loadedKey.value) {
        loadedKey.value = key;
        loadDetail();
      }
    },
    { immediate: true },
  );

  // 权限变化导致当前 Tab 不可见时回落概览
  watch(tabKeys, (keys) => {
    if (!keys.includes(activeTab.value)) {
      activeTab.value = 'overview';
    }
  });

  /** 返回入口列表(按路由 meta.activePath; 缺省按订单类型兜底) */
  function goBack() {
    const entryPath = route.meta.activePath as string | undefined;
    router.push(entryPath || (orderType.value === 'gateway' ? '/trade/pay-order/gateway' : '/trade/pay-order/normal'));
  }

  /** 打开退款弹窗(详情页已有资金数据, fetchDetail 直接回填) */
  function openRefund() {
    refundModalRef.value?.open({ id: view.value.id ?? undefined });
  }

  /** 打开发起分账抽屉 */
  function openAlloc() {
    allocDrawerRef.value?.open({ id: view.value.id ?? undefined });
  }

  /**
   * 生成完结分账单号(幂等键, 与分账单共用商户维度)
   */
  function genFinishBizAllocNo(): string {
    const ts = Date.now();
    const rand = Math.floor(Math.random() * 9000) + 1000;
    return `FINISH${ts}${rand}`;
  }

  /**
   * 完结分账(解冻剩余冻结资金, 完结后不可再分账)
   */
  function finishAlloc() {
    confirm({
      title: $t('payment.order.alloc.finishConfirmTitle'),
      content: $t('payment.order.alloc.finishConfirmContent'),
      onOk() {
        return AllocOrderApi.finish({
          bizAllocNo: genFinishBizAllocNo(),
          tradeNo: view.value.tradeNo,
          bizOrderNo: view.value.bizOrderNo,
          description: $t('payment.order.alloc.finishAction'),
        }).then(() => {
          message.success($t('payment.order.alloc.finishSuccess'));
          loadDetail();
        });
      },
    });
  }

  /** 退款弹窗复用的详情回填 */
  function fetchRefundDetail() {
    return Promise.resolve({
      amount: view.value.amount,
      bizOrderNo: view.value.bizOrderNo,
      refundableBalance: view.value.refundableBalance,
      title: view.value.title,
      tradeNo: view.value.tradeNo,
    });
  }

  /** 分账抽屉复用的详情回填 */
  function fetchAllocDetail() {
    return Promise.resolve({
      amount: view.value.amount,
      channel: view.value.channel,
      channelMchNo: view.value.channelMchNo,
      product: view.value.product,
      tradeNo: view.value.tradeNo,
    });
  }

  /** 同步状态(以资金交易主键为入参) */
  function syncStatus() {
    const tradeId = view.value.trade?.id;
    if (tradeId) {
      handleSync(tradeId);
    }
  }

  /** 关闭订单(容器主键 + 交易形态) */
  function closeOrder() {
    handleClose({ id: view.value.id, tradeType: view.value.tradeType || orderType.value });
  }

  /** 头部操作分发(主操作与「更多」菜单共用) */
  function handleAction(key: string) {
    switch (key) {
      case 'alloc': {
        openAlloc();
        break;
      }
      case 'close': {
        closeOrder();
        break;
      }
      case 'finish-alloc': {
        finishAlloc();
        break;
      }
      case 'refund': {
        openRefund();
        break;
      }
      case 'sync': {
        syncStatus();
        break;
      }
    }
  }

  /** 重发商户通知 */
  function resendNotice(taskId?: string) {
    if (!taskId) {
      return;
    }
    confirm({
      title: $t('payment.order.detail.msg.resendConfirmTitle'),
      content: $t('payment.order.detail.msg.resendConfirmContent'),
      onOk() {
        return MchNoticeApi.resend(taskId).then(() => {
          message.success($t('payment.order.detail.msg.resendSuccess'));
          loadDetail();
        });
      },
    });
  }

  /** 跳转退款详情 */
  function viewRefund(refundId?: string) {
    if (!refundId) {
      return;
    }
    router.push({ path: '/trade/refund-order/detail', query: { id: refundId } });
  }

  /** 退款/分账成功后刷新详情 */
  function refreshDetail() {
    loadDetail();
  }
</script>

<template>
  <RouteQueryMissingState
    v-if="!isValid"
    :description="$t('payment.order.detail.missingPayContext')"
    :back-text="$t('payment.order.detail.back')"
    @back="goFallback"
  />
  <div v-else class="m-3">
    <PayDetailHeader
      :amount-text="amountText"
      :back-text="$t('payment.order.detail.back')"
      :loading="loading"
      :meta-items="metaItems"
      :more-actions="moreActions"
      :page-title="$t('payment.order.detail.payPageTitle')"
      :primary-actions="primaryActions"
      :subject="view.title"
      :tags="statusTags"
      @action="handleAction"
      @back="goBack"
    >
      <!-- 生命周期步骤条(并入头部卡) -->
      <template #steps>
        <DetailSteps :steps="paySteps" @select-note="handleNoteSelect" />
      </template>
    </PayDetailHeader>

    <!-- 左栏摘要(吸顶) + 右侧 Tab -->
    <div class="mt-4 flex flex-col gap-4 xl:flex-row">
      <div class="w-full shrink-0 self-start xl:sticky xl:top-3 xl:w-[296px]">
        <PayOrderRail :detail="view" :refunded-amount="refundedAmount" />
      </div>
      <div class="min-w-0 flex-1">
        <a-card variant="borderless" class="h-full rounded-xl shadow-sm">
          <a-tabs :active-key="activeTab" :animated="{ inkBar: true, tabPane: false }" @change="handleTabChange">
            <a-tab-pane v-for="tab in visibleTabs" :key="tab.key">
              <template #tab>
                <span class="inline-flex items-center gap-1">
                  {{ tab.label }}
                  <!-- 投诉与异常角标用红色警示, 其余纯条数统计用中性灰; 不用 a-badge: 无子元素时容器零宽, 角标绝对定位会压住标题文字 -->
                  <span
                    v-if="tab.count"
                    :class="tab.key === 'complaint' ? 'bg-[#ff4d4f]' : 'bg-[#8c8c8c]'"
                    class="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-normal leading-none text-white"
                  >
                    {{ tab.count }}
                  </span>
                </span>
              </template>
            </a-tab-pane>
          </a-tabs>

          <div class="pt-2">
            <!-- 概览页签顶部投诉警示(仅未完结投诉, 已完结不占概览; 点击直达投诉详情/投诉列表去处理; 间距类加在 wrapper 上) -->
            <div v-if="activeTab === 'overview' && activeComplaintCount > 0 && tabKeys.includes('msg')" class="mb-3">
              <a-alert
                :type="complaintAlertType"
                show-icon
                :message="
                  $t('payment.order.detail.overview.complaintWarning', {
                    count: activeComplaintCount,
                    pending: pendingComplaintCount,
                    processing: activeComplaintCount - pendingComplaintCount,
                  })
                "
              >
                <template #action>
                  <a-button type="link" size="small" @click="goComplaintHandle">
                    {{ $t('payment.order.detail.overview.complaintView') }}
                  </a-button>
                </template>
              </a-alert>
            </div>
            <PayOverviewTab
              v-if="activeTab === 'overview'"
              :detail="view"
              @view-tab="handleTabChange"
              @view-refund="viewRefund"
            />
            <PayOrderInfoTab v-else-if="activeTab === 'order'" :detail="view" />
            <PayGoodsTab v-else-if="activeTab === 'goods'" :detail="view" />
            <PayFundTab v-else-if="activeTab === 'fund'" :detail="view" @view-refund="viewRefund" />
            <PayAllocTab v-else-if="activeTab === 'alloc'" :detail="view" />
            <PayComplaintTab v-else-if="activeTab === 'complaint'" :detail="view" />
            <PayMessageTab
              v-else-if="activeTab === 'msg'"
              :detail="view"
              :can-resend-notice="canResendNotice"
              @resend-notice="resendNotice"
            />
            <PayRawTab v-else-if="activeTab === 'raw'" :detail="view" />
          </div>
        </a-card>
      </div>
    </div>

    <!-- 退款弹窗(复用商户端列表页组件) -->
    <RefundModal ref="refundModalRef" :fetch-detail="fetchRefundDetail" @success="refreshDetail" />
    <!-- 发起分账抽屉(复用商户端列表页组件) -->
    <AllocDrawer ref="allocDrawerRef" :fetch-detail="fetchAllocDetail" @success="refreshDetail" />
  </div>
</template>
