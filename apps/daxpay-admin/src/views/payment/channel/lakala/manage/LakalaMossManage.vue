<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import LakalaIsvConfigEdit from '#/views/payment/channel/lakala/config/LakalaIsvConfigEdit.vue';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'LakalaMossManage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const keyEditRef = ref<InstanceType<typeof LakalaIsvConfigEdit> | null>(null);
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);
  // 当前环境(由分发页传入)
  const sandbox = ref(false);

  /**
   * 功能卡片配置
   * 拉卡拉MOSS 与拉卡拉聚合共用服务商密钥表(按产品维度独立建行);
   * 产品级另提供微信服务商应用入口与平台默认能力绑定(微信 JSAPI)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.lakalaIsv.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'mchKey',
          title: $t('payment.channel.lakalaIsv.cardMchKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.lakalaIsv.cardMchKeyDesc'),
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

  /** 初始化(由分发页调用) */
  function init(isSandbox: boolean) {
    sandbox.value = isSandbox;
  }

  /** 卡片点击 */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'mchKey') {
      // 复用拉卡拉密钥表单, 传入 MOSS 产品编码以定位独立的密钥行
      keyEditRef.value?.init(sandbox.value, ProductEnum.LAKALA_MOSS);
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(ProductEnum.LAKALA_MOSS);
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
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />
    <LakalaIsvConfigEdit ref="keyEditRef" />
    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>
