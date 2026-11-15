<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import HmpayIsvConfigEdit from '#/views/payment/channel/hmpay/config/HmpayIsvConfigEdit.vue';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'HmpayManage' });

  /** 通道商户工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 卡片跳转路由(不带时由 key 分支处理) */
    route?: string;
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const mchKeyEditRef = ref<InstanceType<typeof HmpayIsvConfigEdit> | null>(null);
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);
  // 当前环境(由分发页传入)
  const sandbox = ref(false);

  /**
   * 功能卡片配置
   * 河马付(杉德)为聚合服务商模式, 密钥全局唯一;
   * 产品级提供微信服务商应用入口与平台默认能力绑定(微信 JSAPI/小程序)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.hmpayIsv.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'mchKey',
          title: $t('payment.channel.hmpayIsv.cardMchKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.hmpayIsv.cardMchKeyDesc'),
        },
      ],
    },
    {
      // 微信应用关联(JSAPI/小程序)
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

  /** 初始化（由分发页调用, 平台为唯一服务商, 无需服务商号） */
  function init(isSandbox: boolean) {
    sandbox.value = isSandbox;
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'mchKey') {
      mchKeyEditRef.value?.init(sandbox.value);
      return;
    }
    if (card.key === 'capabilityBinding') {
      // 产品级平台默认能力绑(微信应用), 通道商户未单独配置时兜底
      capabilityRef.value?.show('hm_pay');
      return;
    }
    if (card.route) {
      // 支持带 query 的完整 path
      router.push(card.route);
    }
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />

    <HmpayIsvConfigEdit ref="mchKeyEditRef" />
    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>
