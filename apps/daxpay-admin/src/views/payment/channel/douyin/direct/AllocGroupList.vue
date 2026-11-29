<script lang="ts" setup>
  import { computed } from 'vue';

  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 分账组管理(运营端 · 抖音直连)
   *
   * 本通道子页固定抖音直连产品(douyin_pay): 通道商户候选只保留该产品,
   * 从通道商户工作台带 mchNo/channelMchNo 进入并锁定筛选; 侧栏共享页保留为跨商户只读台账。
   */
  defineOptions({ name: 'DouyinDirectAllocGroupList' });

  const { hasPermission } = usePermission();

  // 维护动作走分账权限码(trade:alloc:manage), 仅持 view 码时降级只读
  const canManage = computed(() => hasPermission(PermCodes.Trade.Alloc.MANAGE));
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage
      :channel-context="{ channel: 'douyin', allocSupported: true }"
      :adapter="allocGroupApiAdapter"
      back-path="/payment/global/channel-merchant"
      :fixed-products="['douyin_pay']"
      :readonly="!canManage"
      show-merchant
    />
  </div>
</template>
