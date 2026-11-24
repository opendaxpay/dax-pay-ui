<script lang="ts" setup>
  import type { RailRow } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { formatMoney, formatNegativeMoney, formatTime } from '../constants';
  import DetailRailGroup from './DetailRailGroup.vue';

  defineOptions({ name: 'RefundDetailRail' });

  /**
   * 退款详情左栏(金额构成 / 原支付 / 通道信息, 一张卡细线分组)
   *
   * 「原支付」区的资金交易号可点击回跳支付详情, 形成支付→退款的双向闭环。
   */
  const props = defineProps<{
    /** 金额构成 */
    amountInfo: {
      orderAmount?: number | string;
      refundableAmount?: number | string;
      refundAmount?: number | string;
    };
    /** 通道信息(展示名由父页解析) */
    channelInfo: {
      channelAppId?: string;
      channelLabel?: string;
      channelMchNo?: string;
      outRefundNo?: string;
      productLabel?: string;
    };
    /** 原支付 */
    payInfo: {
      bizOrderNo?: string;
      outOrderNo?: string;
      payMethodLabel?: string;
      payTime?: string;
      tradeNo?: string;
    };
  }>();

  const emit = defineEmits<{
    /** 点击原支付回跳支付详情 */
    openPay: [];
  }>();

  /** 金额构成行 */
  const amountRows = computed<RailRow[]>(() => [
    {
      danger: true,
      key: 'refund',
      label: $t('payment.order.detail.rail.refundAmount'),
      mono: true,
      value: formatNegativeMoney(props.amountInfo.refundAmount),
    },
    {
      key: 'order',
      label: $t('payment.order.detail.rail.orderAmount'),
      mono: true,
      value: formatMoney(props.amountInfo.orderAmount),
    },
    {
      key: 'refundable',
      label: $t('payment.order.detail.rail.remainingRefundable'),
      mono: true,
      strong: true,
      value: formatMoney(props.amountInfo.refundableAmount),
    },
  ]);

  /** 原支付行 */
  const payRows = computed<RailRow[]>(() => [
    { key: 'tradeNo', label: $t('payment.order.field.tradeNo'), link: true, mono: true, value: props.payInfo.tradeNo },
    { key: 'bizOrderNo', label: $t('payment.order.field.bizOrderNo'), mono: true, value: props.payInfo.bizOrderNo },
    { key: 'outOrderNo', label: $t('payment.order.field.outOrderNo'), mono: true, value: props.payInfo.outOrderNo },
    { key: 'method', label: $t('payment.order.field.method'), value: props.payInfo.payMethodLabel },
    { key: 'payTime', label: $t('payment.order.field.payTime'), mono: true, value: formatTime(props.payInfo.payTime) },
  ]);

  /** 通道信息行 */
  const channelRows = computed<RailRow[]>(() => [
    { key: 'product', label: $t('payment.order.field.product'), value: props.channelInfo.productLabel },
    { key: 'channel', label: $t('payment.order.field.channel'), value: props.channelInfo.channelLabel },
    {
      key: 'channelMchNo',
      label: $t('payment.order.field.channelMchNo'),
      mono: true,
      value: props.channelInfo.channelMchNo,
    },
    {
      key: 'channelAppId',
      label: $t('payment.order.field.channelAppId'),
      mono: true,
      value: props.channelInfo.channelAppId,
    },
    {
      key: 'outRefundNo',
      label: $t('payment.order.field.outRefundNo'),
      mono: true,
      value: props.channelInfo.outRefundNo,
    },
  ]);
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <DetailRailGroup :title="$t('payment.order.detail.rail.amount')" :rows="amountRows" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.originalPay')" :rows="payRows" @select="emit('openPay')" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.channel')" :rows="channelRows" />
  </a-card>
</template>
