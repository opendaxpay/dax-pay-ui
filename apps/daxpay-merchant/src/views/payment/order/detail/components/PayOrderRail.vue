<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { channelText, methodText, moneyText, productText } from '../detailDictionaries';
  import DetailRailRow from './DetailRailRow.vue';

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
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <div class="pb-3.5">
      <div class="mb-2 text-sm font-semibold leading-5">{{ $t('payment.order.detail.rail.amountTitle') }}</div>
      <DetailRailRow :label="$t('payment.order.detail.rail.orderAmount')" :value="moneyText(detail.amount)" mono />
      <DetailRailRow :label="$t('payment.order.detail.rail.postedAmount')" :value="moneyText(postedAmount)" mono />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.refunded')"
        :value="moneyText(refundedAmount)"
        :note="refundNote"
        mono
      />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.refundable')"
        :value="moneyText(detail.refundableBalance)"
        mono
        strong
      />
    </div>

    <div class="border-t border-gray-100 pt-3.5 dark:border-gray-500/30">
      <div class="mb-2 text-sm font-semibold leading-5">{{ $t('payment.order.detail.rail.channelTitle') }}</div>
      <DetailRailRow :label="$t('payment.order.detail.rail.channel')" :value="channelText(detail.channel)" />
      <DetailRailRow :label="$t('payment.order.detail.rail.product')" :value="productText(detail.product)" />
      <DetailRailRow :label="$t('payment.order.detail.rail.method')" :value="methodText(detail.method)" />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.channelMchNo')"
        :value="detail.channelMchNo || undefined"
        mono
      />
      <DetailRailRow :label="$t('payment.order.detail.rail.outOrderNo')" :value="detail.outOrderNo || undefined" mono />
    </div>
  </a-card>
</template>
