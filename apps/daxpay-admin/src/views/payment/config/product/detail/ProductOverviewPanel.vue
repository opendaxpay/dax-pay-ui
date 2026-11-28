<script lang="ts" setup>
  import type { PayProductResult } from '#/api/payment/masterdata/product.api';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import ChannelLogo from '#/components/channel/ChannelLogo.vue';
  import { productI18nMap, productNameMap } from '#/enums/payment';

  defineOptions({ name: 'ProductOverviewPanel' });

  const props = defineProps<{
    /** 所属通道编码 */
    channel?: string;
    /** 产品详情(由分发页统一加载, 避免重复请求) */
    detail?: PayProductResult;
    /** 产品编码 */
    product: string;
    /** 是否沙箱环境入口 */
    sandbox?: boolean;
  }>();

  /** 产品展示名称: 优先国际化映射, 兜底数据库名称/内置名称 */
  const productName = computed(() => {
    const i18nKey = productI18nMap[props.product];
    if (i18nKey) {
      return $t(i18nKey);
    }
    return props.detail?.name || productNameMap[props.product] || props.product;
  });

  /** 所属通道展示名称 */
  const channelName = computed(() => props.detail?.channelName || props.channel || '-');

  /** 商户模式: 服务商 / 直连 */
  const modeLabel = computed(() =>
    props.detail?.isv
      ? $t('payment.constant.product.productConfig.modeIsv')
      : $t('payment.constant.product.productConfig.modeDirect'),
  );

  /** 当前入口环境 */
  const envLabel = computed(() =>
    props.sandbox
      ? $t('payment.constant.product.productConfig.sandboxLabel')
      : $t('payment.constant.product.productConfig.prodLabel'),
  );

  /** 产品启停状态 */
  const enabledLabel = computed(() => (props.detail?.enabled ? $t('common.enable') : $t('common.disable')));

  /** 已挂载支付能力 */
  const capabilities = computed(() => props.detail?.capabilities || []);
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <template #title>
      <div class="flex items-center gap-2">
        <ChannelLogo :product="product" :channel="channel || ''" :size="28" />
        <span>{{ $t('payment.constant.product.productConsole.overview') }}</span>
      </div>
    </template>
    <a-descriptions bordered :column="1" size="small">
      <!-- 国际化: 产品编码 -->
      <a-descriptions-item :label="$t('payment.constant.product.field.code')">
        <span class="font-mono">{{ product || '-' }}</span>
      </a-descriptions-item>
      <!-- 国际化: 产品名称 -->
      <a-descriptions-item :label="$t('payment.constant.product.field.name')">
        {{ productName }}
      </a-descriptions-item>
      <!-- 国际化: 所属通道 -->
      <a-descriptions-item :label="$t('payment.constant.product.field.channel')">
        {{ channelName }}
      </a-descriptions-item>
      <!-- 国际化: 商户模式(服务商/直连) -->
      <a-descriptions-item :label="$t('payment.constant.product.productConsole.mode')">
        {{ modeLabel }}
      </a-descriptions-item>
      <!-- 国际化: 当前入口环境 -->
      <a-descriptions-item :label="$t('payment.constant.product.productConsole.env')">
        {{ envLabel }}
      </a-descriptions-item>
      <!-- 国际化: 产品状态 -->
      <a-descriptions-item :label="$t('payment.constant.product.productConfig.statusLabel')">
        <a-tag :color="detail?.enabled ? 'success' : 'default'">{{ enabledLabel }}</a-tag>
      </a-descriptions-item>
      <!-- 国际化: 支付能力 -->
      <a-descriptions-item :label="$t('payment.constant.product.field.capabilities')">
        <div v-if="capabilities.length > 0" class="flex flex-wrap gap-1">
          <a-tag v-for="cap in capabilities" :key="cap.code" color="blue">
            {{ cap.name || cap.code }}
          </a-tag>
        </div>
        <span v-else>-</span>
      </a-descriptions-item>
    </a-descriptions>
  </a-card>
</template>
