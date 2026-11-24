<script lang="ts" setup>
  import type { RailRow } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { formatMoney, toAmount } from '../constants';
  import DetailRailGroup from './DetailRailGroup.vue';

  defineOptions({ name: 'PayDetailRail' });

  /**
   * 支付详情左栏(金额构成 / 通道信息, 一张卡细线分组)
   *
   * 切 Tab 时保持可见, 与右侧 Tab 内容形成「摘要 + 明细」结构;
   * 金额统一由后端分转为元展示, 退款占比按已退/订单金额计算。
   */
  const props = defineProps<{
    /** 金额构成 */
    amountInfo: {
      orderAmount?: number | string;
      postedAmount?: number | string;
      refundableAmount?: number | string;
      refundCount?: number;
      refundedAmount?: number | string;
    };
    /** 通道信息(展示名由父页用 useOrderLabels 解析) */
    channelInfo: {
      channelLabel?: string;
      channelMchNo?: string;
      methodLabel?: string;
      outOrderNo?: string;
      productLabel?: string;
    };
  }>();

  /** 退款占比(百分比, 保留 1 位小数) */
  const refundPercent = computed(() => {
    const orderAmount = toAmount(props.amountInfo.orderAmount) ?? 0;
    const refunded = toAmount(props.amountInfo.refundedAmount) ?? 0;
    if (orderAmount <= 0 || refunded <= 0) {
      return 0;
    }
    return Math.min(100, (refunded / orderAmount) * 100);
  });

  /** 已退款备注(有退款时为「N 笔 · xx.x%」, 没有退款不展示) */
  const refundedNote = computed(() => {
    if (!toAmount(props.amountInfo.refundedAmount)) {
      return '';
    }
    const count = props.amountInfo.refundCount ?? 0;
    const percent = refundPercent.value > 0 ? `${refundPercent.value.toFixed(1)}%` : '';
    const countText = count > 0 ? $t('payment.order.detail.rail.refundCount', { count }) : '';
    return [countText, percent].filter(Boolean).join(' · ');
  });

  /** 金额构成行 */
  const amountRows = computed<RailRow[]>(() => [
    {
      key: 'order',
      label: $t('payment.order.detail.rail.orderAmount'),
      mono: true,
      value: formatMoney(props.amountInfo.orderAmount),
    },
    {
      key: 'posted',
      label: $t('payment.order.detail.rail.postedAmount'),
      mono: true,
      value: formatMoney(props.amountInfo.postedAmount),
    },
    {
      key: 'refunded',
      label: $t('payment.order.detail.rail.refunded'),
      mono: true,
      note: refundedNote.value,
      value: formatMoney(props.amountInfo.refundedAmount),
    },
    {
      key: 'refundable',
      label: $t('payment.order.detail.rail.refundable'),
      mono: true,
      strong: true,
      value: formatMoney(props.amountInfo.refundableAmount),
    },
  ]);

  /** 通道信息行 */
  const channelRows = computed<RailRow[]>(() => [
    { key: 'channel', label: $t('payment.order.field.channel'), value: props.channelInfo.channelLabel },
    { key: 'product', label: $t('payment.order.field.product'), value: props.channelInfo.productLabel },
    { key: 'method', label: $t('payment.order.field.method'), value: props.channelInfo.methodLabel },
    {
      key: 'channelMchNo',
      label: $t('payment.order.field.channelMchNo'),
      mono: true,
      value: props.channelInfo.channelMchNo,
    },
    {
      key: 'outOrderNo',
      label: $t('payment.order.field.outOrderNo'),
      mono: true,
      value: props.channelInfo.outOrderNo,
    },
  ]);
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <DetailRailGroup :title="$t('payment.order.detail.rail.amount')" :rows="amountRows" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.channel')" :rows="channelRows" />
  </a-card>
</template>
