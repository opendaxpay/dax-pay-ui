<script lang="ts" setup>
  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';

  /**
   * 分账组管理(运营端 · 全局台账)
   *
   * 运营端侧栏页为跨商户只读台账: 查询与成员查看保留, 新建/编辑/删除/设默认/成员维护
   * 全部不展示; 分账配置的写入口唯一在商户端, 运营端代配从「通道商户工作台 → 分账组」磁贴进入通道子页。
   * 主体为共享组件 AllocGroupManage, 只读由 readonly 控制, 不依赖当前登录人的权限码。
   * 页面主标题与菜单一致, 文案见词条 payment.allocGroup.title(菜单侧 i18n_key 同名)。
   */
  defineOptions({ name: 'AllocGroupList' });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage :adapter="allocGroupApiAdapter" readonly show-merchant />
  </div>
</template>
