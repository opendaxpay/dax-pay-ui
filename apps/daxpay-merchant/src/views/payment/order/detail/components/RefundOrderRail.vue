<script lang="ts" setup>
  import type { RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { channelText, dateTimeText, methodText, moneyText, productText } from '../detailDictionaries';
  import DetailRailRow from './DetailRailRow.vue';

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
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <div class="pb-3.5">
      <div class="mb-2 text-sm font-semibold leading-5">{{ $t('payment.order.detail.rail.amountTitle') }}</div>
      <DetailRailRow
        :label="$t('payment.order.detail.rail.refundAmount')"
        :value="refundAmountText"
        value-class="text-red-600 dark:text-red-400"
        mono
      />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.orderAmountOrigin')"
        :value="moneyText(detail.orderAmount)"
        mono
      />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.remainingRefundable')"
        :value="moneyText(remainRefundable)"
        mono
        strong
      />
    </div>

    <div class="border-t border-gray-100 py-3.5 dark:border-gray-500/30">
      <div class="mb-2 text-sm font-semibold leading-5">{{ $t('payment.order.detail.rail.originPayTitle') }}</div>
      <DetailRailRow
        :label="$t('payment.order.detail.rail.tradeNo')"
        :value="detail.tradeNo || undefined"
        link
        mono
        @click="emit('viewPay')"
      />
      <DetailRailRow :label="$t('payment.order.detail.rail.orderNo')" :value="detail.payOrderNo || undefined" mono />
      <DetailRailRow :label="$t('payment.order.detail.rail.bizOrderNo')" :value="detail.bizOrderNo || undefined" mono />
      <DetailRailRow :label="$t('payment.order.detail.rail.outOrderNo')" :value="detail.outOrderNo || undefined" mono />
      <DetailRailRow :label="$t('payment.order.detail.rail.method')" :value="methodText(detail.payMethod)" />
      <DetailRailRow :label="$t('payment.order.detail.rail.payTime')" :value="dateTimeText(detail.payTime)" />
    </div>

    <div class="border-t border-gray-100 pt-3.5 dark:border-gray-500/30">
      <div class="mb-2 text-sm font-semibold leading-5">{{ $t('payment.order.detail.rail.channelTitle') }}</div>
      <DetailRailRow :label="$t('payment.order.detail.rail.channel')" :value="channelText(detail.channel)" />
      <DetailRailRow :label="$t('payment.order.detail.rail.product')" :value="productValue" />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.channelMchNo')"
        :value="detail.channelMchNo || undefined"
        mono
      />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.channelAppId')"
        :value="detail.channelAppId || undefined"
        mono
      />
      <DetailRailRow
        :label="$t('payment.order.detail.rail.outRefundNo')"
        :value="detail.outRefundNo || undefined"
        mono
      />
    </div>
  </a-card>
</template>
