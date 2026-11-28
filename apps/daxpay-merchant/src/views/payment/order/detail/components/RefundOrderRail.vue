<script lang="ts" setup>
  import type { RailRow } from '@daxpay/ui-biz/components/order-detail';

  import type { RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { DetailRailGroup } from '@daxpay/ui-biz/components/order-detail';

  import { channelText, dateTimeText, methodText, moneyText, productText } from '../detailDictionaries';

  defineOptions({ name: 'RefundOrderRail' });

  /**
   * 退款详情左栏摘要
   *
   * 一张卡细线分三组: 金额构成 / 原支付(回链支付详情) / 通道信息; 空值行不渲染;
   * 商户端不展示商户维度。
   */
  const props = defineProps<{ detail: RefundOrderView }>();

  const emit = defineEmits<{ viewPay: [] }>();

  // 剩余可退(优先后端回填的原支付可退余额, 缺省按原订单金额-本次退款估算)
  const remainRefundable = computed(() => {
    if (props.detail.refundableBalance !== null && props.detail.refundableBalance !== undefined) {
      return props.detail.refundableBalance;
    }
    return Math.max(0, (props.detail.orderAmount ?? 0) - (props.detail.amount ?? 0));
  });

  // 支付产品(退款单自身的支付产品优先, 缺省回落原支付交易的产品)
  const productValue = computed(() => productText(props.detail.product || props.detail.payProduct));

  // 退款金额文本(带负号, 与流水表退款行一致)
  const refundAmountText = computed(() => {
    const text = moneyText(props.detail.amount);
    return text === undefined ? undefined : `-${text}`;
  });

  // 金额构成行
  const amountRows = computed<RailRow[]>(() => [
    {
      danger: true,
      key: 'refund',
      label: $t('payment.order.detail.rail.refundAmount'),
      mono: true,
      value: refundAmountText.value,
    },
    {
      key: 'order',
      label: $t('payment.order.detail.rail.orderAmountOrigin'),
      mono: true,
      value: moneyText(props.detail.orderAmount),
    },
    {
      key: 'refundable',
      label: $t('payment.order.detail.rail.remainingRefundable'),
      mono: true,
      strong: true,
      value: moneyText(remainRefundable.value),
    },
  ]);

  // 原支付行(交易号可点击回跳支付详情)
  const payRows = computed<RailRow[]>(() => [
    {
      key: 'tradeNo',
      label: $t('payment.order.detail.rail.tradeNo'),
      link: true,
      mono: true,
      value: props.detail.tradeNo || undefined,
    },
    {
      key: 'orderNo',
      label: $t('payment.order.detail.rail.orderNo'),
      mono: true,
      value: props.detail.payOrderNo || undefined,
    },
    {
      key: 'bizOrderNo',
      label: $t('payment.order.detail.rail.bizOrderNo'),
      mono: true,
      value: props.detail.bizOrderNo || undefined,
    },
    {
      key: 'outOrderNo',
      label: $t('payment.order.detail.rail.outOrderNo'),
      mono: true,
      value: props.detail.outOrderNo || undefined,
    },
    { key: 'method', label: $t('payment.order.detail.rail.method'), value: methodText(props.detail.payMethod) },
    { key: 'payTime', label: $t('payment.order.detail.rail.payTime'), value: dateTimeText(props.detail.payTime) },
  ]);

  // 通道信息行
  const channelRows = computed<RailRow[]>(() => [
    { key: 'channel', label: $t('payment.order.detail.rail.channel'), value: channelText(props.detail.channel) },
    { key: 'product', label: $t('payment.order.detail.rail.product'), value: productValue.value },
    {
      key: 'channelMchNo',
      label: $t('payment.order.detail.rail.channelMchNo'),
      mono: true,
      value: props.detail.channelMchNo || undefined,
    },
    {
      key: 'channelAppId',
      label: $t('payment.order.detail.rail.channelAppId'),
      mono: true,
      value: props.detail.channelAppId || undefined,
    },
    {
      key: 'outRefundNo',
      label: $t('payment.order.detail.rail.outRefundNo'),
      mono: true,
      value: props.detail.outRefundNo || undefined,
    },
  ]);

  /**
   * 点击可点击行(当前仅原支付交易号)
   */
  function handleSelect(row: RailRow) {
    if (row.key === 'tradeNo') {
      emit('viewPay');
    }
  }
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <DetailRailGroup :title="$t('payment.order.detail.rail.amountTitle')" :rows="amountRows" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.originPayTitle')" :rows="payRows" @select="handleSelect" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.channelTitle')" :rows="channelRows" />
  </a-card>
</template>
