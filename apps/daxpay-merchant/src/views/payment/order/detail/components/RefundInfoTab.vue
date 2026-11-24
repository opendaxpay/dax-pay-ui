<script lang="ts" setup>
  import type { DetailField, RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { statusText } from '../detailDictionaries';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'RefundInfoTab' });

  /**
   * 退款详情 · 退款信息(退款单字段 + 通知与审计)
   *
   * 只放头部(退款号/商户退款号/状态/金额/退款类型)、左栏(原订单金额/通道退款流水号)、
   * 步骤条(创建/完成时间)没有的字段; 空值行不渲染, 分组内全部为空则整组隐藏。
   */
  const props = defineProps<{ detail: RefundOrderView }>();

  // 退款信息
  const refundFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.relationOrderNo'), value: d.relationOrderNo || undefined, mono: true },
      { label: $t('payment.order.field.tradeType'), value: statusText('payment.order.tradeType.', d.tradeType) },
      { label: $t('payment.order.field.reason'), value: d.reason || undefined },
      { label: $t('payment.order.field.clientIp'), value: d.clientIp || undefined, mono: true },
      { label: $t('payment.order.field.errorMsg'), value: d.errorMsg || undefined, wide: true },
    ];
  });

  // 通知与审计
  const auditFields = computed<DetailField[]>(() => {
    const d = props.detail;
    return [
      { label: $t('payment.order.field.notifyUrl'), value: d.notifyUrl || undefined, mono: true, wide: true },
      { label: $t('payment.order.field.attach'), value: d.attach || undefined, mono: true, wide: true },
      { label: $t('payment.order.field.appId'), value: d.appName || d.appId || undefined },
      { label: $t('payment.order.field.storeNo'), value: d.storeNo || undefined, mono: true },
      { label: $t('payment.order.field.title'), value: d.title || undefined, wide: true },
    ];
  });
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.tab.info')" :fields="refundFields" />
    <DetailSection :title="$t('payment.order.detail.info.auditTitle')" :fields="auditFields" />
  </div>
</template>
