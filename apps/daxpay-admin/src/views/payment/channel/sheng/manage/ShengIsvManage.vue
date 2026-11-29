<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import ShengIsvConfigEdit from '#/views/payment/channel/sheng/manage/ShengIsvConfigEdit.vue';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'ShengIsvManage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const isvKeyEditRef = ref<InstanceType<typeof ShengIsvConfigEdit> | null>(null);
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);

  /**
   * 功能卡片配置
   * 盛付通为服务商模式, 服务商密钥产品级全局唯一(不区分通道商户);
   * 产品级另提供微信服务商应用入口与平台默认能力绑定(JSAPI/小程序)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.shengIsv.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'isvKey',
          title: $t('payment.channel.shengIsv.cardIsvKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.shengIsv.cardIsvKeyDesc'),
        },
      ],
    },
    {
      group: $t('payment.merchant.channelMerchant.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'isvApp',
          title: $t('payment.channel.wechatManage.cardIsvApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.wx.app.isvAppEntryDesc'),
          route: '/payment/wx/app?tab=platform',
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.wx.app.productCapabilityTitle'),
          icon: 'ant-design:api-outlined',
          description: $t('payment.wx.app.productCapabilityDesc'),
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由分发页调用, 盛付通无沙箱环境, sandbox 参数忽略) */
  function init(_sandbox: boolean) {
    // 盛付通不区分沙箱/生产, 服务商密钥全局一份, 无需按环境处理
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'isvKey') {
      isvKeyEditRef.value?.init();
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(ProductEnum.SHENG_ISV);
      return;
    }
    if (card.route) {
      router.push(card.route);
    }
  }

  defineExpose({ init });
</script>

<template>
  <div class="py-4">
    <!-- 国际化：服务商模式通道暂未对接提示(通道子应用侧未实施, 配置仅作预留) -->
    <a-alert
      show-icon
      type="warning"
      class="sheng-isv-tip"
      :message="$t('payment.channel.shengIsv.isvNotConnectedTip')"
    />
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />
    <ShengIsvConfigEdit ref="isvKeyEditRef" />
    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>

<style scoped>
  /* 警示条紧凑化: 默认上下 8px 内边距使单行提示偏高显空, 收紧后内容更居中饱满;
     下边距与「配置管理」标题拉开节奏 */
  .sheng-isv-tip {
    padding-block: 5px;
    margin-bottom: 12px;
  }

  /* 行高与 14px 字号贴合, 消除 CJK 墨迹相对图标偏低的观感, 图标与文字光学对齐 */
  .sheng-isv-tip :deep(.ant-alert-title) {
    line-height: 20px;
  }
</style>
