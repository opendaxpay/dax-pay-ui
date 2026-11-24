<script lang="ts" setup>
  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { formatJsonBody } from '../detailDictionaries';
  import DetailEmpty from './DetailEmpty.vue';
  import DetailSection from './DetailSection.vue';

  defineOptions({ name: 'PayRawTab' });

  /**
   * 支付详情 · 原始数据(订单/交易的支付参数体与通道错误信息)
   *
   * 开源版无独立风控/报文页签, 本页签只保留排障需要的两段原文:
   * payBody(优先订单, 缺省取资金交易)与 errorMsg; 原值为空时写事实句, 不摆占位符。
   */
  const props = defineProps<{ detail: PayOrderView }>();

  // 支付参数体(订单侧优先, 缺省回落资金交易)
  const payBody = computed(() => formatJsonBody(props.detail.payBody || props.detail.trade?.payBody));

  // 参数体类型(json/url/jsonp 等), 仅在存在参数体时展示
  const payBodyType = computed(() => props.detail.payBodyType || props.detail.trade?.payBodyType || '');

  // 错误信息(订单侧优先, 缺省回落资金交易)
  const errorMsg = computed(() => props.detail.errorMsg || props.detail.trade?.errorMsg || '');
</script>

<template>
  <div class="flex flex-col gap-6">
    <DetailSection :title="$t('payment.order.detail.raw.payBodyTitle')">
      <template v-if="payBody">
        <div v-if="payBodyType" class="mb-2 text-xs text-muted-foreground">{{ payBodyType }}</div>
        <pre class="m-0 overflow-auto rounded-lg bg-slate-900 p-3.5 font-mono text-xs leading-relaxed text-slate-300">{{
          payBody
        }}</pre>
      </template>
      <DetailEmpty v-else :text="$t('payment.order.detail.raw.noPayBody')" />
    </DetailSection>

    <DetailSection :title="$t('payment.order.detail.raw.errorTitle')">
      <a-alert v-if="errorMsg" type="error" show-icon :message="errorMsg" />
      <DetailEmpty v-else :text="$t('payment.order.detail.raw.noError')" />
    </DetailSection>
  </div>
</template>
