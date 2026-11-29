<script lang="ts" setup>
  import type { DetailStepNote, TimelineEvent } from './types';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { useClipboard } from '@vueuse/core';

  import { AllocOrderApi, genFinishBizAllocNo } from '#/api/payment/order/alloc-order.api';
  import { OrderCloseApi } from '#/api/payment/order/close.api';
  import { PayTradeApi } from '#/api/payment/order/pay-trade.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { useMessage } from '#/hooks/useMessage';

  import AllocDrawer from '../components/AllocDrawer.vue';
  import RefundModal from '../components/RefundModal.vue';
  import DetailSteps from './components/DetailSteps.vue';
  import PayDetailHeader from './components/PayDetailHeader.vue';
  import PayDetailRail from './components/PayDetailRail.vue';
  import PayAllocTab from './components/tabs/PayAllocTab.vue';
  import PayFundTab from './components/tabs/PayFundTab.vue';
  import PayGoodsTab from './components/tabs/PayGoodsTab.vue';
  import PayMessageTab from './components/tabs/PayMessageTab.vue';
  import PayOrderInfoTab from './components/tabs/PayOrderInfoTab.vue';
  import PayOverviewTab from './components/tabs/PayOverviewTab.vue';
  import PayRawTab from './components/tabs/PayRawTab.vue';
  import { usePayDetailData } from './composables/usePayDetailData';
  import { formatMoney } from './constants';

  defineOptions({ name: 'PayOrderDetail' });

  /** 退款详情路由 */
  const REFUND_DETAIL_PATH = '/trade/refund-order/detail';

  const router = useRouter();
  const { confirm, message } = useMessage();
  const { copy } = useClipboard();

  // 详情数据模型(聚合加载/派生数据/Tab 裁剪)
  const {
    abnormalOrders,
    activeTab,
    allocs,
    callbacks,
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
    orderType,
    overviewKeyInfo,
    primaryActions,
    railAmountInfo,
    railChannelInfo,
    refunds,
    routeContext,
    selectTab,
    statusTags,
    steps,
    timelineEvents,
    trade,
    visibleTabs,
  } = usePayDetailData();

  // 退款弹窗 / 分账抽屉
  const refundModalRef = ref();
  const allocDrawerRef = ref();

  /**
   * 是否存在待处理异常单(存在时正文顶部警示, 引导到异常订单页处置)
   */
  const pendingAbnormal = computed(() => abnormalOrders.value.some((item) => item.handleStatus === 'pending'));

  /**
   * 跳转异常订单列表并按资金交易号预填查询
   */
  function goAbnormalOrder() {
    const tradeNo = abnormalOrders.value.find((item) => item.handleStatus === 'pending')?.tradeNo;
    router.push({ path: '/trade/abnormal-order', query: tradeNo ? { tradeNo } : {} });
  }

  /**
   * 打开退款详情
   */
  function openRefundDetail(id?: string) {
    if (!id) {
      message.warning($t('payment.order.detail.msg.missingRefundId'));
      return;
    }
    router.push({ path: REFUND_DETAIL_PATH, query: { id } });
  }

  /**
   * 步骤副行补充项点击(如退款状态, 统一切对应 Tab)
   */
  function handleNoteSelect(note: DetailStepNote) {
    if (note.tab) {
      selectTab(note.tab);
    }
  }

  /**
   * 时间线事件点击(退款事件跳退款详情, 其余切 Tab)
   */
  function handleEventSelect(event: TimelineEvent) {
    if (event.refundId) {
      openRefundDetail(event.refundId);
      return;
    }
    if (event.tab) {
      selectTab(event.tab);
    }
  }

  /**
   * 退款弹窗/分账抽屉共用取详情: 命中当前聚合交易时直接用, 否则回查交易详情
   */
  function fetchTradeDetail(id: string) {
    if (trade.value?.id === id) {
      return Promise.resolve(trade.value);
    }
    return PayTradeApi.getById(id).then((res) => res.data);
  }

  /**
   * 发起退款
   */
  function openRefund() {
    const tradeId = trade.value?.id;
    if (!tradeId) {
      message.warning($t('payment.order.detail.msg.missingTrade'));
      return;
    }
    refundModalRef.value?.open({ id: tradeId });
  }

  /**
   * 发起分账
   */
  function openAlloc() {
    const tradeId = trade.value?.id;
    if (!tradeId) {
      message.warning($t('payment.order.detail.msg.missingTrade'));
      return;
    }
    allocDrawerRef.value?.open({ id: tradeId });
  }

  /**
   * 关闭订单(按订单主键 + 类型调用统一关单入口)
   */
  function handleClose() {
    const containerId = order.value?.id;
    if (!containerId) {
      message.warning($t('payment.order.detail.msg.missingOrderId'));
      return;
    }
    confirm({
      content: $t('payment.order.action.closeConfirmContent'),
      okType: 'danger',
      onOk() {
        return OrderCloseApi.close(containerId, orderType.value).then(() => {
          message.success($t('payment.order.action.closeSuccess'));
          loadDetail();
        });
      },
      title: $t('payment.order.action.closeConfirmTitle'),
    });
  }

  /**
   * 同步支付状态(主动向通道查询)
   */
  function handleSync() {
    const tradeId = trade.value?.id;
    if (!tradeId) {
      message.warning($t('payment.order.detail.msg.missingTrade'));
      return;
    }
    confirm({
      content: $t('payment.order.action.syncConfirmContent'),
      onOk() {
        return PayTradeApi.sync(tradeId).then(() => {
          message.success($t('payment.order.action.syncSuccess'));
          loadDetail();
        });
      },
      title: $t('payment.order.action.syncConfirmTitle'),
    });
  }

  /**
   * 完结分账(多次分账收尾: 解冻剩余冻结资金给商户, 完结后不可再分账)
   */
  function handleFinishAlloc() {
    const currentTrade = trade.value;
    if (!currentTrade?.tradeNo) {
      message.warning($t('payment.order.detail.msg.missingTrade'));
      return;
    }
    confirm({
      title: $t('payment.order.alloc.finish.confirmTitle'),
      content: $t('payment.order.alloc.finish.confirmContent'),
      onOk() {
        return AllocOrderApi.finish({
          mchNo: currentTrade.mchNo,
          bizAllocNo: genFinishBizAllocNo(),
          tradeNo: currentTrade.tradeNo,
          bizOrderNo: currentTrade.bizOrderNo,
          description: $t('payment.order.alloc.finish.description'),
        }).then(() => {
          message.success($t('payment.order.alloc.finish.success'));
          loadDetail();
        });
      },
    });
  }

  /**
   * 复制资金交易号
   */
  function copyTradeNo() {
    const tradeNo = trade.value?.tradeNo ?? order.value?.tradeNo;
    if (!tradeNo) {
      return;
    }
    copy(tradeNo);
    message.success($t('common.copySuccess'));
  }

  /**
   * 头部操作分发
   */
  function handleAction(key: string) {
    switch (key) {
      case 'alloc': {
        openAlloc();
        break;
      }
      case 'close': {
        handleClose();
        break;
      }
      case 'copy-trade-no': {
        copyTradeNo();
        break;
      }
      case 'finish-alloc': {
        handleFinishAlloc();
        break;
      }
      case 'refund': {
        openRefund();
        break;
      }
      case 'sync': {
        handleSync();
        break;
      }
    }
  }

  /**
   * 返回列表(有历史记录时后退以保留筛选条件与页码, 直接进入时回列表; 由头部卡的返回区触发)
   */
  function goBack() {
    if (window.history.state?.back) {
      router.back();
      return;
    }
    // 直接打开链接(无历史)时回入口列表(路由 meta.activePath, 普通/网关/支付交易各回各的)
    routeContext.goFallback();
  }
</script>

<template>
  <RouteQueryMissingState
    v-if="!isValid"
    :description="$t('payment.order.detail.msg.missingContext')"
    :back-text="$t('payment.order.detail.action.back')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3">
    <!-- 待处理异常单警示: 点击跳异常订单页并带资金交易号预填 -->
    <div v-if="pendingAbnormal" class="mb-3">
      <a-alert type="error" show-icon :message="$t('payment.order.abnormalOrder.pendingTip')">
        <template #action>
          <a-button type="link" size="small" @click="goAbnormalOrder">
            {{ $t('payment.order.abnormalOrder.jumpHandle') }}
          </a-button>
        </template>
      </a-alert>
    </div>

    <PayDetailHeader
      :amount-text="formatMoney(orderAmount)"
      :back-text="$t('payment.order.detail.action.back')"
      :loading="loading"
      :meta-items="metaItems"
      :more-actions="moreActions"
      :page-title="$t('payment.order.detail.page.pay')"
      :primary-actions="primaryActions"
      :subject="order?.title"
      :tags="statusTags"
      @action="handleAction"
      @back="goBack"
    >
      <!-- 生命周期步骤条(并入头部卡) -->
      <template #steps>
        <DetailSteps :steps="steps" @select-note="handleNoteSelect" />
      </template>
    </PayDetailHeader>

    <!-- 主体: 右卡随行高拉伸(内容短时与左栏底边对齐, 内容长时由它撑开行高); 左栏保持自然高度并吸顶 -->
    <div class="mt-4 flex flex-col gap-4 xl:flex-row">
      <!-- 左栏摘要 -->
      <aside class="w-full shrink-0 self-start xl:sticky xl:top-3 xl:w-[296px]">
        <PayDetailRail :amount-info="railAmountInfo" :channel-info="railChannelInfo" />
      </aside>

      <!-- 右侧 Tab -->
      <div class="min-w-0 flex-1">
        <a-card variant="borderless" class="h-full rounded-xl shadow-sm">
          <a-tabs :active-key="activeTab" :animated="{ inkBar: true, tabPane: false }" @change="handleTabChange">
            <a-tab-pane v-for="tab in visibleTabs" :key="tab.key">
              <template #tab>
                <span class="inline-flex items-center gap-1">
                  {{ tab.label }}
                  <!-- 纯条数统计用中性灰, 红色留给异常语义; 不用 a-badge: 无子元素时容器零宽, 角标绝对定位会压住标题文字 -->
                  <span
                    v-if="tab.count"
                    class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#8c8c8c] px-1 text-[10px] font-normal leading-none text-white"
                  >
                    {{ tab.count }}
                  </span>
                </span>
              </template>
            </a-tab-pane>
          </a-tabs>

          <div class="pt-2">
            <PayOverviewTab
              v-if="activeTab === 'overview'"
              :events="timelineEvents"
              :key-info="overviewKeyInfo"
              @select="handleEventSelect"
            />
            <PayOrderInfoTab
              v-else-if="activeTab === 'order'"
              :gateway-order="gatewayOrder"
              :normal-order="normalOrder"
              :order-type="orderType"
            />
            <PayGoodsTab
              v-else-if="activeTab === 'goods'"
              :gateway-order="gatewayOrder"
              :normal-order="normalOrder"
              :order-type="orderType"
            />
            <PayFundTab
              v-else-if="activeTab === 'fund'"
              :fund-flows="fundFlows"
              :refunds="refunds"
              :trade="trade"
              @view-refund="(refund) => openRefundDetail(refund.id ?? undefined)"
            />
            <PayAllocTab v-else-if="activeTab === 'alloc'" :alloc-status="trade?.allocStatus" :allocs="allocs" />
            <PayMessageTab
              v-else-if="activeTab === 'msg'"
              :abnormal-orders="abnormalOrders"
              :callbacks="callbacks"
              :notices="notices"
            />
            <PayRawTab
              v-else-if="activeTab === 'raw'"
              :order-error-msg="order?.errorMsg"
              :order-pay-body="order?.payBody"
              :order-pay-body-type="order?.payBodyType"
              :trade-error-msg="trade?.errorMsg"
              :trade-pay-body="trade?.payBody"
              :trade-pay-body-type="trade?.payBodyType"
            />
          </div>
        </a-card>
      </div>
    </div>

    <!-- 退款弹窗 -->
    <RefundModal ref="refundModalRef" :fetch-detail="fetchTradeDetail" @success="loadDetail" />
    <!-- 发起分账抽屉 -->
    <AllocDrawer ref="allocDrawerRef" :fetch-detail="fetchTradeDetail" @success="loadDetail" />
  </div>
</template>
