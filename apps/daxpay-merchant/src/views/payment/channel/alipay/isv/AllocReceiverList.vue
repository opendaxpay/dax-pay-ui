<script lang="ts" setup>
  import { computed } from 'vue';

  import { AllocReceiverManage } from '@daxpay/ui-biz/components/alloc-receiver-manage';

  import { allocReceiverApiAdapter } from '#/api/payment/global/alloc-receiver/alloc-receiver-manage.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 分账接收方管理(商户端 · 支付宝服务商)
   *
   * 本通道子页固定支付宝服务商产品(alipay_isv): 通道商户候选只保留该产品, 接收方端点不再依赖选中通道商户反解;
   * 从通道商户工作台磁贴带 channelMchNo 进入并锁定筛选, 商户号由登录上下文强制;
   * 侧栏共享页保留为跨通道总览。
   */
  defineOptions({ name: 'MchAlipayIsvAllocReceiverList' });

  const { hasPermission } = usePermission();

  // 维护动作走分账权限码(接收方控制器挂 trade:alloc, 与共享页同码)
  const canManage = computed(() => hasPermission(PermCodes.Trade.Alloc.MANAGE));
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocReceiverManage
      :adapter="allocReceiverApiAdapter"
      back-path="/mch/channel-merchant"
      :channel-context="{ channel: 'alipay' }"
      fixed-product="alipay_isv"
      :readonly="!canManage"
    />
  </div>
</template>
