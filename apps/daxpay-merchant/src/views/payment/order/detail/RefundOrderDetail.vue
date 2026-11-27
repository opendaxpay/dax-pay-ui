<script lang="ts" setup>
  import type { RefundOrderView } from './types';

  import type { RefundOrderDetailResult } from '#/views/payment/order/detail/types';

  import { computed, ref, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';

  import { MchNoticeApi } from '#/api/payment/notice/mch-notice.api';
  import { OrderDetailApi } from '#/api/payment/order/order-detail.api';
  import { RefundOrderApi } from '#/api/payment/order/refund-order.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';

  import RefundInfoTab from './components/RefundInfoTab.vue';
  import RefundLifecycleSteps from './components/RefundLifecycleSteps.vue';
  import RefundMessageTab from './components/RefundMessageTab.vue';
  import RefundOrderHeaderCard from './components/RefundOrderHeaderCard.vue';
  import RefundOrderRail from './components/RefundOrderRail.vue';
  import RefundOverviewTab from './components/RefundOverviewTab.vue';
  import RefundRawTab from './components/RefundRawTab.vue';
  import { toAmount } from './detailDictionaries';

  defineOptions({ name: 'RefundOrderDetail' });

  /**
   * 退款详情(商户端独立路由页)
   *
   * 与支付详情同一骨架; 核心是「原支付可回跳」与「退款进度可追踪」。
   * 深链约定 `/trade/refund-order/detail?id={退款单主键}`;
   * 关联分节(原支付交易/回调/通知)按后端 permittedSections 裁剪。
   */
  const route = useRoute();
  const router = useRouter();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  const DETAIL_PATH = '/trade/refund-order/detail';

  const {
    query: routeQuery,
    isValid,
    isRouteActive,
    goFallback,
  } = useRequiredRouteQuery({
    keys: ['id'],
    matchPath: DETAIL_PATH,
    messageKey: 'payment.order.detail.missingRefundContext',
    fallbackPath: '/trade/refund-order',
  });

  // 本页激活态 query 门控(缓存页安全)
  const ownedQuery = computed(() => (isRouteActive.value ? routeQuery.value : undefined));

  // 动态页签标题「退款号 · 退款详情」
  const { setTabObjectTitle } = useDynamicTabTitle($t('payment.order.detail.refundPageTitle'));

  const loading = ref(false);
  const detail = ref<RefundOrderDetailResult>({});
  const activeTab = ref('overview');
  const loadedKey = ref('');
  const actionLoading = ref(false);

  // 聚合分节(未下发时按全量展示)
  const sections = computed<string[]>(() => detail.value.permittedSections ?? ['trade', 'callback', 'notice']);

  /**
   * 归一视图: 退款单 + 原支付交易/订单摘要合并
   */
  const view = computed<RefundOrderView>(() => {
    const r = detail.value.refund ?? {};
    const t = detail.value.trade;
    const related = detail.value.order;
    return {
      ...r,
      // 金额字段归一为数字(后端 Long 序列化为字符串)
      amount: toAmount(r.amount),
      orderAmount: toAmount(r.orderAmount),
      orderId: related?.id,
      payOrderNo: related?.orderNo,
      payStatus: related?.status,
      payTradeType: related?.orderType ?? r.tradeType,
      payTime: related?.payTime ?? t?.payTime,
      payMethod: t?.method,
      payProduct: t?.product,
      refundableBalance: toAmount(t?.refundableBalance),
      payBody: t?.payBody,
      payBodyType: t?.payBodyType,
      callbacks: detail.value.callbacks ?? [],
      notices: detail.value.notices ?? [],
      permittedSections: sections.value,
    };
  });

  // 消息条数(Tab 角标)
  const messageCount = computed(() => (view.value.callbacks?.length ?? 0) + (view.value.notices?.length ?? 0));

  // 可见 Tab 键集合
  const tabKeys = computed(() => ['overview', 'info', 'msg', 'raw']);

  // Tab 文案(存在消息时追加数量)
  const msgTabText = computed(() =>
    messageCount.value > 0
      ? $t('payment.order.detail.tabWithCount', { count: messageCount.value, name: $t('payment.order.detail.tab.msg') })
      : $t('payment.order.detail.tab.msg'),
  );

  // 同步/手动关闭权限(与列表页同码)
  const canManageRefund = computed(() => hasPermission(PermCodes.Trade.Refund.MANAGE));
  const canSync = computed(() => canManageRefund.value);
  const canResendNotice = computed(() => hasPermission(PermCodes.Trade.Notice.MANAGE));

  // 超 7 天未确认的退款中单可手动关闭(与列表页口径一致)
  const canManualClose = computed(() => {
    if (!canManageRefund.value || view.value.status !== 'progress' || !view.value.createTime) {
      return false;
    }
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return new Date(view.value.createTime).getTime() < sevenDaysAgo;
  });

  /**
   * 加载退款详情聚合
   */
  function loadDetail() {
    const id = routeQuery.value.id;
    if (!id) {
      return;
    }
    loading.value = true;
    OrderDetailApi.getRefundDetail(id)
      .then(({ data }) => {
        detail.value = data ?? {};
        updateTabTitle();
      })
      .finally(() => {
        loading.value = false;
      });
  }

  /**
   * 动态页签标题(仅本页激活时改)
   */
  function updateTabTitle() {
    if (!isRouteActive.value) {
      return;
    }
    if (view.value.refundNo) {
      setTabObjectTitle(view.value.refundNo);
    }
  }

  // 数据加载门控(缓存页安全)
  watch(
    ownedQuery,
    (query) => {
      if (!query) {
        loadedKey.value = '';
        return;
      }
      // Tab 深链同步(非法值回落概览); tab 不在必填键内, 已由激活态门控可直接读当前路由 query
      const tab = String(route.query.tab ?? '');
      activeTab.value = tabKeys.value.includes(tab) ? tab : 'overview';
      const id = String(query.id ?? '');
      if (id && id !== loadedKey.value) {
        loadedKey.value = id;
        loadDetail();
      }
    },
    { immediate: true },
  );

  /** 返回退款列表 */
  function goBack() {
    router.push('/trade/refund-order');
  }

  /** 回跳原支付详情 */
  function viewPayOrder() {
    const orderId = view.value.orderId;
    if (!orderId) {
      message.warning($t('payment.order.detail.originPayMissing'));
      return;
    }
    const type = view.value.payTradeType === 'gateway' ? 'gateway' : 'normal';
    router.push({
      path: type === 'gateway' ? '/trade/pay-order/gateway/detail' : '/trade/order/detail',
      query: { id: orderId, type },
    });
  }

  /** 切换 Tab 并写回路由 query */
  function handleTabChange(key: number | string) {
    const next = String(key);
    activeTab.value = next;
    router.replace({ path: DETAIL_PATH, query: { ...route.query, tab: next } });
  }

  /** 同步退款状态 */
  function syncStatus() {
    if (!view.value.id) {
      return;
    }
    confirm({
      title: $t('payment.order.action.syncConfirmTitle'),
      content: $t('payment.order.action.syncConfirmContent'),
      onOk() {
        actionLoading.value = true;
        return RefundOrderApi.sync(view.value.id!)
          .then(() => {
            message.success($t('payment.order.action.syncSuccess'));
            loadDetail();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
  }

  /** 手动关闭异常退款单 */
  function manualClose() {
    if (!view.value.id) {
      return;
    }
    confirm({
      title: $t('payment.order.action.manualCloseConfirmTitle'),
      content: $t('payment.order.action.manualCloseConfirmContent'),
      okType: 'danger',
      okText: $t('payment.order.detail.action.manualClose'),
      onOk() {
        actionLoading.value = true;
        return RefundOrderApi.manualClose(view.value.id!)
          .then(() => {
            message.success($t('payment.order.action.manualCloseSuccess'));
            loadDetail();
          })
          .finally(() => {
            actionLoading.value = false;
          });
      },
    });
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
</script>

<template>
  <RouteQueryMissingState
    v-if="!isValid"
    :description="$t('payment.order.detail.missingRefundContext')"
    :back-text="$t('payment.order.detail.back')"
    @back="goFallback"
  />
  <div v-else class="m-3">
    <!-- 头部卡: 返回区 / 退款金额 + 状态 + 主操作 / 要素行(含原支付回链) / 生命周期步骤条 -->
    <RefundOrderHeaderCard
      :detail="view"
      :can-sync="canSync"
      :can-manual-close="canManualClose"
      :loading="loading || actionLoading"
      :back-text="$t('payment.order.detail.back')"
      @back="goBack"
      @sync="syncStatus"
      @manual-close="manualClose"
      @view-pay="viewPayOrder"
    >
      <template #steps>
        <RefundLifecycleSteps :detail="view" />
      </template>
    </RefundOrderHeaderCard>

    <!-- 左栏摘要(吸顶) + 右侧 Tab -->
    <div class="mt-4 flex flex-col gap-4 xl:flex-row">
      <div class="w-full shrink-0 self-start xl:sticky xl:top-3 xl:w-[296px]">
        <RefundOrderRail :detail="view" @view-pay="viewPayOrder" />
      </div>
      <div class="min-w-0 flex-1">
        <a-card variant="borderless" class="h-full rounded-xl shadow-sm">
          <a-tabs :active-key="activeTab" @change="handleTabChange">
            <a-tab-pane key="overview" :tab="$t('payment.order.detail.tab.overview')">
              <RefundOverviewTab :detail="view" @view-tab="handleTabChange" />
            </a-tab-pane>
            <a-tab-pane key="info" :tab="$t('payment.order.detail.tab.info')">
              <RefundInfoTab :detail="view" />
            </a-tab-pane>
            <a-tab-pane key="msg" :tab="msgTabText">
              <RefundMessageTab :detail="view" :can-resend-notice="canResendNotice" @resend-notice="resendNotice" />
            </a-tab-pane>
            <a-tab-pane key="raw" :tab="$t('payment.order.detail.tab.raw')">
              <RefundRawTab :detail="view" />
            </a-tab-pane>
          </a-tabs>
        </a-card>
      </div>
    </div>
  </div>
</template>
