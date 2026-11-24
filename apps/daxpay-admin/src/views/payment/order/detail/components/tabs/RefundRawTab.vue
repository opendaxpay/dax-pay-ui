<script lang="ts" setup>
  import { $t } from '@vben/locales';

  import DetailEmpty from '../DetailEmpty.vue';
  import DetailSection from '../DetailSection.vue';

  defineOptions({ name: 'RefundRawTab' });

  /**
   * 退款详情 · 原始数据 Tab
   *
   * 退款错误信息 + 原支付下单报文(来自原资金交易的 payBody, 脱敏由后端保证);
   * 退款发起/完成时间已在步骤条展示, 本 Tab 不再重复。
   */
  defineProps<{
    /** 退款错误信息 */
    errorMsg?: string;
    /** 支付参数体(原支付下单报文) */
    payBody?: string;
    /** 支付参数体类型(JSON 等) */
    payBodyType?: string;
  }>();

  /**
   * 报文美化(JSON 缩进; 非 JSON 原样展示)
   */
  function prettyPayload(text?: string): string {
    if (!text) {
      return '-';
    }
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      return text;
    }
  }
</script>

<template>
  <div>
    <DetailSection :title="$t('payment.order.detail.raw.errorTitle')">
      <a-alert v-if="errorMsg" type="error" show-icon :message="errorMsg" />
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noRefundError')" />
    </DetailSection>

    <DetailSection
      :title="$t('payment.order.detail.raw.refundPayBodyTitle')"
      :hint="$t('payment.order.detail.raw.payloadHint')"
    >
      <details v-if="payBody" class="mb-2 rounded-md border border-gray-100 dark:border-gray-500/30" open>
        <summary class="cursor-pointer px-3 py-2 text-xs font-medium">
          {{ $t('payment.order.detail.raw.refundPayBody') }}{{ payBodyType ? `(${payBodyType})` : '' }}
        </summary>
        <pre class="max-h-[420px] overflow-auto whitespace-pre-wrap break-all px-3 pb-3 text-xs">{{
          prettyPayload(payBody)
        }}</pre>
      </details>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noPayBody')" />
    </DetailSection>
  </div>
</template>
