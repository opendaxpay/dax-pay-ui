<script lang="ts" setup>
  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';

  /**
   * 分账组索引(运营端 · 全局只读台账)
   *
   * 平台级公共页只读: 跨商户/跨通道查询、成员查看与「去维护」跳转,
   * 新建/编辑/删除/成员维护统一在通道商户工作台子页完成, 本页不提供添加与编辑入口。
   * 主体为共享组件 AllocGroupManage, 只读由 index-mode + readonly 控制, 不依赖权限码。
   * 页面主标题与菜单一致, 文案见词条 payment.allocGroup.title。
   */
  defineOptions({ name: 'AllocGroupList' });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage :adapter="allocGroupApiAdapter" index-mode readonly show-merchant />
  </div>
</template>
