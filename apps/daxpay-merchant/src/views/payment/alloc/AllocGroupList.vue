<script lang="ts" setup>
  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';

  /**
   * 分账组索引(商户端 · 只读台账)
   *
   * 公共页只读: 查询与成员查看、以及跳转到该组所属通道商户的工作台子页;
   * 新建/编辑/删除/成员维护统一从「通道商户工作台 → 分账组」子页完成。
   * 主体为共享组件 AllocGroupManage, 只读由 index-mode + readonly 控制, 不依赖权限码。
   * 页面主标题与菜单一致, 文案见词条 payment.allocGroup.title。
   */
  defineOptions({ name: 'AllocGroupList' });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage :adapter="allocGroupApiAdapter" index-mode readonly />
  </div>
</template>
