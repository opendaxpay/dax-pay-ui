<script lang="ts" setup>
  import { computed } from 'vue';

  import { AllocReceiverManage } from '@daxpay/ui-biz/components/alloc-receiver-manage';

  import { allocReceiverApiAdapter } from '#/api/payment/global/alloc-receiver/alloc-receiver-manage.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 分账接收方管理(运营端 · 模拟通道)
   *
   * 模拟通道直连/服务商共用同一台账, 本子页固定 mock_pay + mock_isv 两个产品:
   * 通道商户候选只保留这两个产品, 产品仍按选中通道商户反解(两者端点相同, 配置亦一致);
   * 从通道商户工作台磁贴带 mchNo/channelMchNo 进入并锁定筛选, 侧栏共享页保留为跨通道总览。
   */
  defineOptions({ name: 'MockAllocReceiverList' });

  const { hasPermission } = usePermission();

  // 维护动作走分账权限码(接收方控制器挂 trade:alloc, 与共享页同码)
  const canManage = computed(() => hasPermission(PermCodes.Trade.Alloc.MANAGE));
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocReceiverManage
      :channel-context="{ channel: 'mock' }"
      :adapter="allocReceiverApiAdapter"
      back-path="/payment/global/channel-merchant"
      :fixed-products="['mock_pay', 'mock_isv']"
      :readonly="!canManage"
      show-merchant
    />
  </div>
</template>
