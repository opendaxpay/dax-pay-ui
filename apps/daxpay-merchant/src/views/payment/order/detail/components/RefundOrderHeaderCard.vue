<script lang="ts" setup>
  import type { RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { REFUND_STATUS_TAG_COLOR } from '@daxpay/ui-biz/enums/payment';

  import { moneyText, statusDotClassOf, statusLabel, statusTagColor } from '../detailDictionaries';

  defineOptions({ name: 'RefundOrderHeaderCard' });

  /**
   * 退款详情头部卡: 行一(返回 + 标题 + 操作) / 行二(金额 + 状态 + 要素) / 步骤条(经 #steps 插槽并入)
   *
   * 行一左侧为返回入口与页面标题(页面名 + 订单标题, 单行省略);
   * 退款状态以「圆点 + 文字」呈现, 退款类型(部分/全额)保留标签;
   * 要素行给出原支付回链; 商户端不展示商户维度。
   */
  const props = withDefaults(
    defineProps<{
      /** 返回按钮文案(为空则不渲染返回区) */
      backText?: string;
      /** 是否可手动关闭(超 7 天未确认的退款中单) */
      canManualClose: boolean;
      /** 是否可同步退款状态 */
      canSync: boolean;
      detail: RefundOrderView;
      /** 是否加载中(返回区右侧显示小 spin) */
      loading?: boolean;
    }>(),
    {
      backText: '',
      loading: false,
    },
  );

  const emit = defineEmits<{
    back: [];
    manualClose: [];
    sync: [];
    viewPay: [];
  }>();

  // 退款状态文字
  const statusTextValue = computed(() => statusLabel('payment.order.refund.status.', props.detail.status));

  // 退款状态圆点颜色(沿用状态标签颜色映射)
  const statusDotClass = computed(() => statusDotClassOf(statusTagColor(REFUND_STATUS_TAG_COLOR, props.detail.status)));

  // 退款金额文本(带负号, 与流水表退款行一致)
  const amountValue = computed(() => {
    const text = moneyText(props.detail.amount);
    return text === undefined ? '-' : `-${text}`;
  });

  // 部分退款 / 全额退款(按退款金额与原订单金额比较)
  const refundTypeLabel = computed(() => {
    const amount = props.detail.amount ?? 0;
    const orderAmount = props.detail.orderAmount ?? 0;
    return orderAmount > 0 && amount >= orderAmount
      ? $t('payment.order.detail.tag.refundFull')
      : $t('payment.order.detail.tag.refundPartial');
  });

  // 原支付单展示号(平台业务单号优先, 缺省用资金交易号)
  const payOrderLabel = computed(() => props.detail.payOrderNo || props.detail.tradeNo || '');

  // 页面名 + 订单标题(单行省略, 标题为空时只显示页面名)
  const pageTitle = computed(() => $t('payment.order.detail.refundPageTitle'));
  const subjectText = computed(() => props.detail.title?.trim() ?? '');
  const fullTitle = computed(() => [pageTitle.value, subjectText.value].filter(Boolean).join(' · '));
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <!-- 行一: 返回 + 标题 + 操作 -->
    <div class="flex items-center justify-between gap-4">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <a-tooltip v-if="backText" :title="backText">
          <a-button type="text" class="px-1.5!" :aria-label="backText" @click="emit('back')">
            <IconifyIcon icon="ant-design:arrow-left-outlined" class="text-base" />
          </a-button>
        </a-tooltip>
        <span class="min-w-0 truncate text-base font-semibold text-foreground" :title="fullTitle"
          >{{ pageTitle
          }}<template v-if="subjectText"
            ><span class="mx-1.5 font-normal text-gray-300 dark:text-gray-600">·</span
            ><span class="text-sm font-normal">{{ subjectText }}</span></template
          ></span
        >
        <a-spin v-if="loading" size="small" />
      </div>
      <div class="flex flex-none items-center gap-2">
        <a-button v-if="canSync" @click="emit('sync')">{{ $t('payment.order.detail.action.sync') }}</a-button>
        <a-button v-if="canManualClose" danger @click="emit('manualClose')">
          {{ $t('payment.order.detail.action.manualClose') }}
        </a-button>
      </div>
    </div>

    <!-- 行二: 退款金额 + 退款状态 + 类型 + 要素(同一行, 窄屏换行) -->
    <div class="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
      <span class="text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">{{ amountValue }}</span>
      <span v-if="detail.status" class="inline-flex items-center gap-1.5 text-sm font-medium">
        <span class="h-2 w-2 flex-none rounded-full" :class="statusDotClass"></span>
        {{ statusTextValue }}
      </span>
      <a-tag color="orange">{{ refundTypeLabel }}</a-tag>
      <span v-if="detail.refundNo" class="text-xs text-muted-foreground">
        {{ $t('payment.order.field.refundNo') }}
        <b class="font-mono font-normal text-foreground">{{ detail.refundNo }}</b>
      </span>
      <span v-if="detail.bizRefundNo" class="text-xs text-muted-foreground">
        {{ $t('payment.order.field.bizRefundNo') }}
        <b class="font-mono font-normal text-foreground">{{ detail.bizRefundNo }}</b>
      </span>
      <span v-if="payOrderLabel" class="text-xs text-muted-foreground">
        {{ $t('payment.order.detail.meta.payOrder') }}
        <a v-if="detail.orderId" class="vben-link font-mono" @click="emit('viewPay')">{{ payOrderLabel }} →</a>
        <b v-else class="font-mono font-normal text-foreground">{{ payOrderLabel }}</b>
      </span>
    </div>

    <!-- 步骤条 -->
    <div class="mt-3 border-t border-gray-100 pt-4 dark:border-gray-500/30">
      <slot name="steps"></slot>
    </div>
  </a-card>
</template>
