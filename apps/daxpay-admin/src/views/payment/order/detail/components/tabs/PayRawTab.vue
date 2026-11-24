<script lang="ts" setup>
  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import DetailEmpty from '../DetailEmpty.vue';
  import DetailSection from '../DetailSection.vue';

  defineOptions({ name: 'PayRawTab' });

  /**
   * 支付详情 · 原始数据 Tab
   *
   * 订单与资金交易的支付参数报文(payBody) + 通道错误信息;
   * 报文只做只读展示(脱敏由后端保证), 不在此发起任何操作。
   */
  const props = defineProps<{
    /** 订单侧错误信息 */
    orderErrorMsg?: string;
    /** 订单侧支付参数体 */
    orderPayBody?: string;
    /** 订单侧支付参数体类型 */
    orderPayBodyType?: string;
    /** 交易侧错误信息 */
    tradeErrorMsg?: string;
    /** 交易侧支付参数体 */
    tradePayBody?: string;
    /** 交易侧支付参数体类型 */
    tradePayBodyType?: string;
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

  /** 有值的报文块(订单报文与交易报文可能同时存在) */
  const payloadBlocks = computed(() =>
    [
      {
        body: props.orderPayBody,
        key: 'order',
        title: $t('payment.order.detail.raw.orderPayBody'),
        type: props.orderPayBodyType,
      },
      {
        body: props.tradePayBody,
        key: 'trade',
        title: $t('payment.order.detail.raw.tradePayBody'),
        type: props.tradePayBodyType,
      },
    ].filter((block) => !!block.body),
  );

  /** 错误信息(订单与交易两侧任一存在即展示, 两行都有关键信息时不合并丢失) */
  const errorMessages = computed(() => [
    ...new Set([props.orderErrorMsg, props.tradeErrorMsg].filter((item): item is string => !!item)),
  ]);
</script>

<template>
  <div>
    <DetailSection
      :title="$t('payment.order.detail.raw.payloadTitle')"
      :hint="$t('payment.order.detail.raw.payloadHint')"
    >
      <template v-if="payloadBlocks.length > 0">
        <details
          v-for="block in payloadBlocks"
          :key="block.key"
          class="mb-2 rounded-md border border-gray-100 dark:border-gray-500/30"
          open
        >
          <summary class="cursor-pointer px-3 py-2 text-xs font-medium">
            {{ block.title }}{{ block.type ? `(${block.type})` : '' }}
          </summary>
          <pre class="max-h-[420px] overflow-auto whitespace-pre-wrap break-all px-3 pb-3 text-xs">{{
            prettyPayload(block.body)
          }}</pre>
        </details>
      </template>
      <DetailEmpty v-else :text="$t('payment.order.detail.empty.noPayBody')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.raw.errorTitle')">
      <a-alert v-for="(message, index) in errorMessages" :key="index" type="error" show-icon :message="message" />
      <DetailEmpty v-if="errorMessages.length === 0" :text="$t('payment.order.detail.empty.noError')" />
    </DetailSection>
  </div>
</template>
