<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'ProductWxCapabilityConsole' });

  const props = defineProps<{
    /** 产品编码 */
    product: string;
  }>();

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);

  /**
   * 功能卡片配置(与各通道专属工作台同构: 统一磁贴墙, 不叠加概览/入口/参数指引等过渡性区块)
   * 该类产品无平台级密钥, 平台侧仅需维护「微信应用」维度配置:
   * 微信服务商应用(公众号/小程序) + 平台默认能力绑(通道商户未单独配置时兜底)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.merchant.channelMerchant.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'isvApp',
          // 跳转微信应用管理 Hub(平台档), 管理公众号/小程序等微信服务商应用
          title: $t('payment.channel.wechatManage.cardIsvApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.wx.app.isvAppEntryDesc'),
          route: '/payment/wx/app?tab=platform',
        },
        {
          key: 'capabilityBinding',
          // 本产品平台默认能力(微信 JSAPI/小程序), 通道商户未单独配置时兜底
          title: $t('payment.wx.app.productCapabilityTitle'),
          icon: 'ant-design:api-outlined',
          description: $t('payment.wx.app.productCapabilityDesc'),
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 卡片点击 */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(props.product);
      return;
    }
    if (card.route) {
      router.push(card.route);
    }
  }
</script>

<template>
  <!-- 标准产品工作台形态: 仅分组磁贴墙(组标题/卡片几何与通道专属工作台一致) -->
  <div class="py-4">
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />

    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>
