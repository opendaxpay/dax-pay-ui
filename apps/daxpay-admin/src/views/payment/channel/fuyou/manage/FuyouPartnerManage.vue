<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import FuyouIsvConfigEdit from '#/views/payment/channel/fuyou/config/FuyouIsvConfigEdit.vue';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'FuyouPartnerManage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const keyEditRef = ref<InstanceType<typeof FuyouIsvConfigEdit> | null>(null);
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);
  // 当前环境(由分发页传入)
  const sandbox = ref(false);

  /**
   * 功能卡片配置
   * 富友合作方(scanpay)与富友支付共用 spay 凭证结构与产品级密钥表(按产品维度独立建行);
   * 产品级另提供微信服务商应用入口与平台默认能力绑定(JSAPI/小程序)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.fuyouIsv.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'mchKey',
          title: $t('payment.channel.fuyouIsv.cardMchKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.fuyouIsv.cardMchKeyDesc'),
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
      // 复用富友服务商密钥表单, 传入合作方产品编码以定位独立的密钥行
      keyEditRef.value?.init(sandbox.value, ProductEnum.FUYOU_PARTNER);
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(ProductEnum.FUYOU_PARTNER);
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
    <FuyouIsvConfigEdit ref="keyEditRef" />
    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>
