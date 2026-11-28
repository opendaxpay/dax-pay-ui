<script lang="ts" setup>
  import type { PayProductResult } from '#/api/payment/masterdata/product.api';
  import type { ProductConsoleEntry } from '#/views/payment/shared/productConsoleRegistry';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import MerchantEntryLinks from './MerchantEntryLinks.vue';
  import ProductOverviewPanel from './ProductOverviewPanel.vue';

  defineOptions({ name: 'MerchantOnlyConsole' });

  const props = defineProps<{
    /** 所属通道编码 */
    channel?: string;
    /** 产品详情(分发页统一加载) */
    detail?: PayProductResult;
    /** 产品能力登记项 */
    entry: ProductConsoleEntry;
    /** 产品编码 */
    product: string;
    /** 是否沙箱环境入口 */
    sandbox?: boolean;
  }>();

  /** 商户侧参数分组(去重保序) */
  const paramGroups = computed(() => [...new Set(props.entry.merchantParamGroups || [])]);

  /**
   * 平台级配置提示文案
   * 无平台级配置 = 信息提示; 有平台级配置但未接入专属工作台 = 警告(兜底, 正常不应出现)
   */
  const alertType = computed(() => (props.entry.platformConfig === 'none' ? 'info' : 'warning'));

  const alertTitle = computed(() =>
    props.entry.platformConfig === 'none'
      ? $t('payment.constant.product.productConsole.noPlatformConfig')
      : $t('payment.constant.product.productConsole.platformConfigPending'),
  );

  const alertDesc = computed(() =>
    props.entry.platformConfig === 'none'
      ? $t('payment.constant.product.productConsole.noPlatformConfigDesc')
      : $t('payment.constant.product.productConsole.platformConfigPendingDesc'),
  );
</script>

<template>
  <div class="space-y-4">
    <!-- 平台级配置形态说明: 无平台级配置时明确告知参数归属, 不再以空态终止 -->
    <a-alert :type="alertType" show-icon :message="alertTitle" :description="alertDesc" />

    <a-row :gutter="16">
      <!-- 左: 产品概览 -->
      <a-col :xs="24" :lg="10">
        <ProductOverviewPanel :product="product" :channel="channel" :sandbox="sandbox" :detail="detail" />
      </a-col>

      <!-- 右: 配置入口 + 通道参数指引 -->
      <a-col :xs="24" :lg="14">
        <a-card variant="borderless" class="rounded-xl shadow-sm">
          <template #title>
            {{ $t('payment.constant.product.productConsole.configEntry') }}
          </template>
          <MerchantEntryLinks
            :product="product"
            :can-create="!!entry.createComponent"
            :can-manage="!!entry.manageComponent"
          />
        </a-card>

        <!-- 通道参数指引: 该产品需在通道商户中维护的参数分组 -->
        <a-card v-if="paramGroups.length > 0" variant="borderless" class="rounded-xl shadow-sm mt-4">
          <template #title>
            {{ $t('payment.constant.product.productConsole.paramGuide') }}
          </template>
          <template #extra>
            <span class="text-xs text-muted-foreground">
              {{ $t('payment.constant.product.productConsole.paramGuideDesc') }}
            </span>
          </template>
          <div class="flex flex-wrap gap-2">
            <a-tag v-for="group in paramGroups" :key="group" color="default" class="!px-3 !py-1 !text-sm">
              {{ $t(`payment.constant.product.productConsole.param.${group}`) }}
            </a-tag>
          </div>
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>
