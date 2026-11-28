<script lang="ts" setup>
  import { computed } from 'vue';

  import { AllocReceiverManage } from '@daxpay/ui-biz/components/alloc-receiver-manage';

  import { allocReceiverApiAdapter } from '#/api/payment/global/alloc-receiver/alloc-receiver-manage.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 分账接收方管理(商户端)
   *
   * 主体为共享组件 AllocReceiverManage(列表 + 筛选 + 新增/重新绑定/解绑/删除/别名 + 扫码授权);
   * 商户号由登录上下文强制, 不展示商户筛选; 从通道商户工作台带 channelMchNo 跳入时锁定通道商户筛选。
   * 维护动作挂分账权限码 trade:alloc:manage, 仅持 view 码时降级只读, 避免按钮可见但接口 403。
   */
  defineOptions({ name: 'AllocReceiverList' });

  const { hasPermission } = usePermission();

  // 维护动作走分账权限码(接收方控制器挂 trade:alloc, 2026-11-26 从 channel:merchant 解耦)
  const canManage = computed(() => hasPermission(PermCodes.Trade.Alloc.MANAGE));
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocReceiverManage :adapter="allocReceiverApiAdapter" :readonly="!canManage" />
  </div>
</template>
