<script lang="ts" setup>
  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';

  /**
   * 分账组索引(运营端 · 全局只读台账)
   *
   * 运营端侧栏页为跨商户只读索引: 查询与成员查看保留, 新建/编辑/删除/成员维护
   * 全部不展示; 操作列的“去维护”跳转到该组所属通道商户的工作台分账组子页(写操作唯一入口)。
   * 主体为共享组件 AllocGroupManage, 只读由 index-mode + readonly 控制, 不依赖当前登录人的权限码。
   * 页面主标题与菜单一致, 文案见词条 payment.allocGroup.title(菜单侧 i18n_key 同名)。
   */
  defineOptions({ name: 'AllocGroupList' });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage :adapter="allocGroupApiAdapter" index-mode readonly show-merchant />
  </div>
</template>
