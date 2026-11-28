<script lang="ts" setup>
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  defineOptions({ name: 'MerchantEntryLinks' });

  const props = withDefaults(
    defineProps<{
      /** 是否支持在线建档(缺省视为支持, 由调用方按产品能力登记项传入) */
      canCreate?: boolean;
      /** 是否有通道商户工作台(缺省视为支持) */
      canManage?: boolean;
      /** 产品编码 */
      product: string;
    }>(),
    { canCreate: true, canManage: true },
  );

  const router = useRouter();

  /** 查看通道商户: 全局通道商户列表按产品预筛 */
  function handleViewMerchants() {
    if (!props.canManage) return;
    router.push({
      path: '/payment/global/channel-merchants',
      query: { product: props.product },
    });
  }

  /** 新增通道商户: 独立发起(无商户上下文), 产品预选中由建档页按 product 查询参数处理 */
  function handleCreateMerchant() {
    if (!props.canCreate) return;
    router.push({
      path: '/payment/global/channel-merchant/create-global',
      query: { product: props.product },
    });
  }

  const manageDesc = computed(() =>
    props.canManage
      ? $t('payment.constant.product.productConsole.enterMerchantListDesc')
      : $t('payment.constant.product.productConsole.manageNotImplemented'),
  );

  const createDesc = computed(() =>
    props.canCreate
      ? $t('payment.constant.product.productConsole.createMerchantDesc')
      : $t('payment.constant.product.productConsole.notImplemented'),
  );
</script>

<template>
  <div class="space-y-3">
    <!-- 通道商户管理入口 -->
    <div class="entry-row" :class="canManage ? 'entry-row-active' : 'entry-row-disabled'" @click="handleViewMerchants">
      <div class="entry-icon">
        <IconifyIcon icon="ant-design:shop-outlined" />
      </div>
      <div class="flex-1">
        <div class="entry-title">{{ $t('payment.constant.product.productConsole.enterMerchantList') }}</div>
        <div class="entry-desc">{{ manageDesc }}</div>
      </div>
      <IconifyIcon v-if="canManage" icon="ant-design:right-outlined" class="text-muted-foreground" />
    </div>

    <!-- 新增通道商户入口 -->
    <div class="entry-row" :class="canCreate ? 'entry-row-active' : 'entry-row-disabled'" @click="handleCreateMerchant">
      <div class="entry-icon">
        <IconifyIcon icon="ant-design:plus-circle-outlined" />
      </div>
      <div class="flex-1">
        <div class="entry-title">{{ $t('payment.constant.product.productConsole.createMerchant') }}</div>
        <div class="entry-desc">{{ createDesc }}</div>
      </div>
      <IconifyIcon v-if="canCreate" icon="ant-design:right-outlined" class="text-muted-foreground" />
    </div>
  </div>
</template>

<style scoped>
  .entry-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border: 1px solid hsl(var(--border));
    border-radius: 8px;
    transition: all 0.2s;
  }

  .entry-row-active {
    cursor: pointer;
  }

  .entry-row-active:hover {
    border-color: hsl(var(--primary));
    background-color: hsl(var(--muted) / 0.4);
  }

  .entry-row-disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }

  .entry-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: hsl(var(--primary) / 0.1);
    color: hsl(var(--primary));
    font-size: 18px;
    flex-shrink: 0;
  }

  .entry-title {
    font-size: 14px;
    font-weight: 600;
    color: hsl(var(--foreground));
  }

  .entry-desc {
    font-size: 12px;
    color: hsl(var(--muted-foreground));
  }
</style>
