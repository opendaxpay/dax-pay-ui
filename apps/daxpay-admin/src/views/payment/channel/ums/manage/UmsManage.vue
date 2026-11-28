<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import { getProductConsole } from '#/views/payment/shared/productConsoleRegistry';

  /**
   * 银联商务产品工作台(ums_qrcode / ums_jsapi / ums_app / ums_mini / ums_h5 / ums_barcode)
   *
   * 银联商务 6 个产品同通道、共用同一套建档与商户工作台组件(按 product 区分),
   * 商户号/终端号/AppId/签名密钥均在通道商户维度维护, 产品级无平台配置;
   * 产品编码由详情页 query 带入, 通道商户入口按该产品预筛。
   */
  defineOptions({ name: 'UmsManage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 卡片跳转路由 */
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const route = useRoute();
  const router = useRouter();
  // 产品编码(六产品共用本工作台, 缺省回退二维码产品)
  const product = computed(() => String(route.query.product || ProductEnum.UMS_QRCODE));
  // 产品能力登记项: 决定通道商户详情/建档入口是否可用
  const entry = computed(() => getProductConsole(product.value));

  /**
   * 功能卡片配置
   * 该系列产品无平台级配置, 平台侧只有通道商户维度操作:
   * 查看通道商户(按产品预筛) + 新增通道商户(建档页按产品预选中)
   */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => {
    const cards: ChannelWorkbenchTile[] = [];
    if (entry.value.manageComponent) {
      cards.push({
        key: 'channelMerchant',
        title: $t('payment.constant.product.productConsole.enterMerchantList'),
        icon: 'ant-design:shop-outlined',
        description: $t('payment.constant.product.productConsole.enterMerchantListDesc'),
        route: `/payment/global/channel-merchants?product=${product.value}`,
      });
    }
    if (entry.value.createComponent) {
      cards.push({
        key: 'createMerchant',
        title: $t('payment.constant.product.productConsole.createMerchant'),
        icon: 'ant-design:plus-circle-outlined',
        description: $t('payment.constant.product.productConsole.createMerchantDesc'),
        route: `/payment/global/channel-merchant/create-global?product=${product.value}`,
      });
    }
    return [
      {
        // 国际化: 商户管理
        group: $t('payment.constant.product.productConsole.groupMerchant'),
        color: 'green',
        cards,
      },
    ];
  });

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由分发页调用; 本形态无平台级配置, sandbox 仅保留入参一致性) */
  function init(_sandbox: boolean) {
    // 通道商户入口按产品维度, 不区分沙箱/生产
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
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
  </div>
</template>
