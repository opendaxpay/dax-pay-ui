<script lang="ts" setup>
  import type { DescItem, RefundRelatedOrder } from '../../types';

  import type { RefundOrderResult } from '#/api/payment/order/refund-order.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import DescGrid from '#/components/detail/DescGrid.vue';
  import DetailSection from '#/components/detail/DetailSection.vue';

  import { formatTime, hasVisibleItem } from '../../constants';

  defineOptions({ name: 'RefundInfoTab' });

  /**
   * 退款详情 · 退款信息 Tab
   *
   * 退款信息 / 通知与审计 / 原支付订单三组字段; 头部 / 左栏 / 步骤条已展示的事实
   * (退款号、金额、状态、时间、通道等)不在此重复。空值字段不渲染, 整组没有有值项则整组不渲染。
   */
  const props = defineProps<{
    /** 退款单 */
    refund?: RefundOrderResult;
    /** 原支付订单摘要 */
    relatedOrder?: RefundRelatedOrder;
  }>();

  /** 退款信息 */
  const refundItems = computed<DescItem[]>(() => {
    const refund = props.refund;
    return [
      { label: $t('payment.order.field.reason'), span: 2, value: refund?.reason },
      { label: $t('payment.order.field.clientIp'), value: refund?.clientIp, mono: true },
      { label: $t('payment.order.field.relationOrderNo'), value: refund?.relationOrderNo, mono: true },
    ];
  });

  /** 通知与审计 */
  const notifyItems = computed<DescItem[]>(() => [
    { label: $t('payment.order.field.notifyUrl'), value: props.refund?.notifyUrl, mono: true, span: 3 },
    { label: $t('payment.order.field.attach'), value: props.refund?.attach, mono: true, span: 3 },
    { label: $t('payment.order.field.storeNo'), value: props.refund?.storeNo, mono: true },
    { label: $t('payment.order.field.errorMsg'), value: props.refund?.errorMsg, span: 3 },
  ]);

  /** 原支付订单摘要 */
  const relatedItems = computed<DescItem[]>(() => [
    { label: $t('payment.order.field.orderNo'), value: props.relatedOrder?.orderNo, mono: true },
    { label: $t('payment.order.field.title'), value: props.relatedOrder?.title },
    { label: $t('payment.order.field.createTime'), value: formatTime(props.relatedOrder?.createTime), mono: true },
  ]);
</script>

<template>
  <div>
    <DetailSection v-if="hasVisibleItem(refundItems)" :title="$t('payment.order.detail.section.refundInfo')">
      <DescGrid :items="refundItems" />
    </DetailSection>
    <DetailSection v-if="hasVisibleItem(notifyItems)" :title="$t('payment.order.detail.section.notifyAudit')">
      <DescGrid :items="notifyItems" />
    </DetailSection>
    <DetailSection v-if="hasVisibleItem(relatedItems)" :title="$t('payment.order.detail.section.relatedOrder')">
      <DescGrid :items="relatedItems" />
    </DetailSection>
  </div>
</template>
