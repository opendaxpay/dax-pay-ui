<script lang="ts" setup>
  import { AllocGroupManage } from '@daxpay/ui-biz/components/alloc-group-manage';

  import { allocGroupApiAdapter } from '#/api/payment/global/alloc-group/alloc-group.api';

  /**
   * 分账组管理(商户端)
   *
   * 商户端为分账配置的唯一写入口: 商户自行维护本商户通道商户下的分账组与成员比例;
   * 主体为共享组件 AllocGroupManage, readonly=false 开放新建/编辑/删除/设默认/成员维护。
   * 从通道商户工作台「分账组」磁贴带 channelMchNo 跳入时由组件按上下文作用域锁定筛选。
   * 页面主标题与菜单一致, 文案见词条 payment.allocGroup.title(菜单侧 i18n_key 同名)。
   */
  defineOptions({ name: 'AllocGroupList' });
</script>

<template>
  <div class="m-3 p-3 bg-background rounded-lg list-page-compact">
    <AllocGroupManage :adapter="allocGroupApiAdapter" :readonly="false" />
  </div>
</template>
