<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  /**
   * 富友互联网直连产品工作台(fuyou_internet)
   *
   * 富友互联网直连走 rsa 专用接口(/admin/fuyou/rsa-channel-merchant),
   * 富友商户号与商户私钥/富友公钥均在通道商户维度维护, 产品级无平台密钥表,
   * 因此本工作台无「配置管理」分组, 平台侧只维护微信默认应用。
   */
  defineOptions({ name: 'FuyouInternetManage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 卡片跳转路由(不带时由 key 分支处理) */
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);

  /**
   * 功能卡片配置
   * 微信 JSAPI/小程序支付需要 appid, 解析顺序为「显式 channelAppId → 通道商户级能力绑 → 产品级平台默认绑」,
   * 平台侧在此维护服务商应用入口与产品级默认能力(通道商户未单独配置时兜底)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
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

  /** 初始化(由分发页调用; 产品级能力绑按产品维度唯一, 不区分沙箱/生产) */
  function init(_sandbox: boolean) {
    // rsa 密钥表不区分沙箱/生产, 平台默认能力绑亦不区分环境
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(ProductEnum.FUYOU_INTERNET);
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
  <div class="py-4">
    <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />

    <PlatformAppCapability ref="capabilityRef" />
  </div>
</template>
