<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import { getProductConsole } from '#/views/payment/shared/productConsoleRegistry';

  /**
   * 富友 H5 聚合收银台产品工作台(fuyou_h5)
   *
   * H5 收银台为商户直连档(与服务商档 fuyou_pay 区分), 走富友 rsa 建档与密钥接口:
   * 富友商户号与商户私钥/富友公钥均在通道商户维度维护, 产品级无平台配置,
   * 且该产品不绑定微信应用(wxAppRequiredCapabilities 为空), 因此工作台只出通道商户入口。
   */
  defineOptions({ name: 'FuyouH5Manage' });

  /** 工作台磁贴: 通用磁贴 + 跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 卡片跳转路由 */
    route?: string;
  }

  /** 工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  // 本产品编码(通道商户入口按产品预筛)
  const product = ProductEnum.FUYOU_H5;
  // 产品能力登记项: 决定通道商户详情/建档入口是否可用
  const entry = computed(() => getProductConsole(product));

  /**
   * 功能卡片配置
   * 该产品无平台级配置, 平台侧只有通道商户维度操作:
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
        route: `/payment/global/channel-merchants?product=${product}`,
      });
    }
    if (entry.value.createComponent) {
      cards.push({
        key: 'createMerchant',
        title: $t('payment.constant.product.productConsole.createMerchant'),
        icon: 'ant-design:plus-circle-outlined',
        description: $t('payment.constant.product.productConsole.createMerchantDesc'),
        route: `/payment/global/channel-merchant/create-global?product=${product}`,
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
