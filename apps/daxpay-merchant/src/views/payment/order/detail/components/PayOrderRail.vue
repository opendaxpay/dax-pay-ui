<script lang="ts" setup>
  import type { RailRow } from '@daxpay/ui-biz/components/order-detail';

  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { DetailRailGroup } from '@daxpay/ui-biz/components/order-detail';

  import { channelText, methodText, moneyText, productText } from '../detailDictionaries';

  defineOptions({ name: 'PayOrderRail' });

  /**
   * 支付详情左栏摘要
   *
   * 一张卡细线分两组: 金额构成 / 通道信息; 头部与页签已有的信息不在此重复,
   * 空值行不渲染; 商户端不展示商户维度。
   */
  const props = defineProps<{
    detail: PayOrderView;
    /** 已退款金额(分) */
    refundedAmount: number;
  }>();

  // 入账金额(优先取资金凭证内联值)
  const postedAmount = computed(
    () => props.detail.postedAmount ?? props.detail.trade?.postedAmount ?? props.detail.amount,
  );

  // 已退款备注「N 笔 · xx.x%」: 成功退款笔数 / 已退占订单金额比例(1 位小数, 封顶 100)
  const refundNote = computed(() => {
    if (props.refundedAmount <= 0) {
      return '';
    }
    const count = (props.detail.refunds ?? []).filter((row) => row.status === 'success').length;
    const amount = props.detail.amount ?? 0;
    if (amount <= 0) {
      return $t('payment.order.detail.rail.refundNoteCount', { count });
    }
    const percent = Math.min(100, (props.refundedAmount / amount) * 100).toFixed(1);
    return $t('payment.order.detail.rail.refundNote', { count, percent });
  });

  // 金额构成行
  const amountRows = computed<RailRow[]>(() => [
    {
      key: 'order',
      label: $t('payment.order.detail.rail.orderAmount'),
      mono: true,
      value: moneyText(props.detail.amount),
    },
    {
      key: 'posted',
      label: $t('payment.order.detail.rail.postedAmount'),
      mono: true,
      value: moneyText(postedAmount.value),
    },
    {
      key: 'refunded',
      label: $t('payment.order.detail.rail.refunded'),
      mono: true,
      note: refundNote.value,
      value: moneyText(props.refundedAmount),
    },
    {
      key: 'refundable',
      label: $t('payment.order.detail.rail.refundable'),
      mono: true,
      strong: true,
      value: moneyText(props.detail.refundableBalance),
    },
  ]);

  // 通道信息行
  const channelRows = computed<RailRow[]>(() => [
    { key: 'channel', label: $t('payment.order.detail.rail.channel'), value: channelText(props.detail.channel) },
    { key: 'product', label: $t('payment.order.detail.rail.product'), value: productText(props.detail.product) },
    { key: 'method', label: $t('payment.order.detail.rail.method'), value: methodText(props.detail.method) },
    {
      key: 'channelMchNo',
      label: $t('payment.order.detail.rail.channelMchNo'),
      mono: true,
      value: props.detail.channelMchNo || undefined,
    },
    {
      key: 'outOrderNo',
      label: $t('payment.order.detail.rail.outOrderNo'),
      mono: true,
      value: props.detail.outOrderNo || undefined,
    },
  ]);
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <DetailRailGroup :title="$t('payment.order.detail.rail.amountTitle')" :rows="amountRows" />
    <DetailRailGroup :title="$t('payment.order.detail.rail.channelTitle')" :rows="channelRows" />
  </a-card>
</template>
