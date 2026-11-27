<script lang="ts" setup>
  import type { TimelineEvent } from './types';

  import type { MchNoticeTaskResult } from '#/api/payment/notice/mch-notice.api';

  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { useClipboard } from '@vueuse/core';

  import { MchNoticeApi } from '#/api/payment/notice/mch-notice.api';
  import { RefundOrderApi } from '#/api/payment/order/refund-order.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { useMessage } from '#/hooks/useMessage';

  import DetailSteps from './components/DetailSteps.vue';
  import PayDetailHeader from './components/PayDetailHeader.vue';
  import RefundDetailRail from './components/RefundDetailRail.vue';
  // 概览 Tab 与支付详情同构(关键信息 + 最近动态), 直接复用
  import RefundOverviewTab from './components/tabs/PayOverviewTab.vue';
  import RefundInfoTab from './components/tabs/RefundInfoTab.vue';
  import RefundMessageTab from './components/tabs/RefundMessageTab.vue';
  import RefundRawTab from './components/tabs/RefundRawTab.vue';
  import { useRefundDetailData } from './composables/useRefundDetailData';
  import { formatNegativeMoney } from './constants';

  defineOptions({ name: 'RefundOrderDetail' });

  /** 详情缺失时的兜底列表 */
  const FALLBACK_PATH = '/trade/refund-order';
  /** 支付详情路由(原支付回跳; 按订单类型分入口路径) */
  const PAY_DETAIL_PATH = '/trade/order/detail';
  /** 支付详情·网关订单入口 */
  const GATEWAY_PAY_DETAIL_PATH = '/trade/pay-order/gateway/detail';

  const router = useRouter();
  const { confirm, message } = useMessage();
  const { copy } = useClipboard();

  // 详情数据模型(聚合加载/派生数据/Tab 裁剪)
  const {
    activeTab,
    callbacks,
    canResendNotice,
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
    relatedOrder,
    routeContext,
    selectTab,
    statusTags,
    steps,
    timelineEvents,
    trade,
    visibleTabs,
  } = useRefundDetailData();

  /**
   * 时间线事件点击
   */
  function handleEventSelect(event: TimelineEvent) {
    if (event.tab) {
      selectTab(event.tab);
    }
  }

  /**
   * 回跳原支付详情
   */
  function openPayDetail() {
    const orderId = relatedOrder.value?.id;
    if (!orderId || !orderType.value) {
      message.warning($t('payment.order.detail.msg.missingRelatedOrder'));
      return;
    }
    router.push({
      path: orderType.value === 'gateway' ? GATEWAY_PAY_DETAIL_PATH : PAY_DETAIL_PATH,
      query: { id: orderId, type: orderType.value },
    });
  }

  /**
   * 同步退款状态(主动向通道查询)
   */
  function handleSync() {
    const id = refund.value?.id;
    if (!id) {
      message.warning($t('payment.order.detail.msg.missingRefundId'));
      return;
    }
    confirm({
      content: $t('payment.order.detail.msg.refundSyncConfirmContent'),
      onOk() {
        return RefundOrderApi.sync(id).then(() => {
          message.success($t('payment.order.action.syncSuccess'));
          loadDetail();
        });
      },
      title: $t('payment.order.action.syncConfirmTitle'),
    });
  }

  /**
   * 手动关闭异常退款单(仅退款中且创建超 7 天)
   */
  function handleManualClose() {
    const id = refund.value?.id;
    if (!id) {
      return;
    }
    confirm({
      content: $t('payment.order.action.manualCloseConfirmContent'),
      okText: $t('payment.order.action.manualClose'),
      okType: 'danger',
      onOk() {
        return RefundOrderApi.manualClose(id).then(() => {
          message.success($t('payment.order.action.manualCloseSuccess'));
          loadDetail();
        });
      },
      title: $t('payment.order.action.manualCloseConfirmTitle'),
    });
  }

  /**
   * 重发商户通知(成功后刷新聚合详情看投递次数)
   */
  function handleResendNotice(notice: MchNoticeTaskResult) {
    if (!notice.id) {
      return;
    }
    confirm({
      content: $t('payment.order.detail.msg.resendConfirmContent'),
      onOk() {
        return MchNoticeApi.resend(notice.id!).then(() => {
          message.success($t('payment.order.detail.msg.resendSuccess'));
          loadDetail();
        });
      },
      title: $t('payment.order.detail.msg.resendConfirmTitle'),
    });
  }

  /**
   * 复制退款号
   */
  function copyRefundNo() {
    if (!refund.value?.refundNo) {
      return;
    }
    copy(refund.value.refundNo);
    message.success($t('common.copySuccess'));
  }

  /**
   * 头部操作分发
   */
  function handleAction(key: string) {
    switch (key) {
      case 'copy-refund-no': {
        copyRefundNo();
        break;
      }
      case 'manual-close': {
        handleManualClose();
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
    router.push(FALLBACK_PATH);
  }
</script>

<template>
  <RouteQueryMissingState
    v-if="!isValid"
    :description="$t('payment.order.detail.msg.missingRefundContext')"
    :back-text="$t('payment.order.detail.action.back')"
    @back="routeContext.goFallback"
  />
  <div v-else class="m-3">
    <PayDetailHeader
      :amount-text="formatNegativeMoney(refund?.amount)"
      amount-tone="danger"
      :back-text="$t('payment.order.detail.action.back')"
      :loading="loading"
      :meta-items="metaItems"
      :more-actions="moreActions"
      :page-title="$t('payment.order.detail.page.refund')"
      :primary-actions="primaryActions"
      :subject="refund?.title"
      :tags="statusTags"
      @action="handleAction"
      @back="goBack"
    >
      <template #meta-extra>
        <span v-if="relatedOrder?.orderNo || railPayInfo.tradeNo">
          {{ $t('payment.order.detail.meta.relatedPay') }}
          <a-button type="link" size="small" class="h-auto px-0! py-0! font-mono text-xs" @click="openPayDetail">
            {{ railPayInfo.tradeNo || relatedOrder?.orderNo }} →
          </a-button>
        </span>
      </template>
      <!-- 退款进度步骤条(并入头部卡) -->
      <template #steps>
        <DetailSteps :steps="steps" />
      </template>
    </PayDetailHeader>

    <!-- 主体: 右卡随行高拉伸(内容短时与左栏底边对齐, 内容长时由它撑开行高); 左栏保持自然高度并吸顶 -->
    <div class="mt-4 flex flex-col gap-4 xl:flex-row">
      <!-- 左栏摘要 -->
      <aside class="w-full shrink-0 self-start xl:sticky xl:top-3 xl:w-[296px]">
        <RefundDetailRail
          :amount-info="railAmountInfo"
          :channel-info="railChannelInfo"
          :pay-info="railPayInfo"
          @open-pay="openPayDetail"
        />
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
            <RefundOverviewTab
              v-if="activeTab === 'overview'"
              :events="timelineEvents"
              :key-info="overviewKeyInfo"
              @select="handleEventSelect"
            />
            <RefundInfoTab v-else-if="activeTab === 'info'" :refund="refund" :related-order="relatedOrder" />
            <RefundMessageTab
              v-else-if="activeTab === 'msg'"
              :callbacks="callbacks"
              :can-resend="canResendNotice"
              :notices="notices"
              @resend="handleResendNotice"
            />
            <RefundRawTab
              v-else-if="activeTab === 'raw'"
              :error-msg="refund?.errorMsg"
              :pay-body="trade?.payBody"
              :pay-body-type="trade?.payBodyType"
            />
          </div>
        </a-card>
      </div>
    </div>
  </div>
</template>
