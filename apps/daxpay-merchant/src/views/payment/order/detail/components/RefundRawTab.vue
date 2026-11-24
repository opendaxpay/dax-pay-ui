<script lang="ts" setup>
  import type { RefundOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { formatJsonBody } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'RefundRawTab' });

  /**
   * 退款详情 · 原始数据(退款错误信息 + 原支付参数体)
   *
   * 退款单当前未持久化通道请求/响应原文, 无报文可展示;
   * 通道标识(通道退款流水号/通道订单号/通道商户号/通道应用)左栏已有、完成时间步骤条已有, 本区不重复,
   * 只保留异常信息与原资金交易留存的 payBody。
   */
  const props = defineProps<{ detail: RefundOrderView }>();

  // 原支付参数体(来自原资金交易)
  const payBody = computed(() => formatJsonBody(props.detail.payBody));

  // 原支付参数体类型
  const payBodyType = computed(() => props.detail.payBodyType || '');
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.raw.refundErrorTitle')">
      <a-alert v-if="detail.errorMsg" type="error" show-icon :message="detail.errorMsg" />
      <DetailEmpty v-else :text="$t('payment.order.detail.raw.noRefundError')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.raw.originPayBodyTitle')">
      <template v-if="payBody">
        <div v-if="payBodyType" class="mb-2 text-xs text-muted-foreground">{{ payBodyType }}</div>
        <pre class="m-0 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-300">{{
          payBody
        }}</pre>
      </template>
      <DetailEmpty v-else :text="$t('payment.order.detail.raw.noOriginPayBody')" />
    </DetailSection>
  </div>
</template>
