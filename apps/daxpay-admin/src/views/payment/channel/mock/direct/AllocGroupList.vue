<script lang="ts" setup>
  import { computed } from 'vue';

  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 分账组管理(运营端 · 模拟通道)
   *
   * 模拟通道一通道双产品(直连 mock_pay / 服务商 mock_isv), 两产品共用本子页,
   * 通道商户候选保留两项; 从通道商户工作台带 mchNo/channelMchNo 进入并锁定筛选。
   */
  defineOptions({ name: 'MockDirectAllocGroupList' });

  const { hasPermission } = usePermission();

  // 维护动作走分账权限码(trade:alloc:manage), 仅持 view 码时降级只读
  const canManage = computed(() => hasPermission(PermCodes.Trade.Alloc.MANAGE));
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage
      :channel-context="{ channel: 'mock', allocSupported: true }"
      :adapter="allocGroupApiAdapter"
      back-path="/payment/global/channel-merchant"
      :fixed-products="['mock_pay', 'mock_isv']"
      :readonly="!canManage"
      show-merchant
    />
  </div>
</template>
