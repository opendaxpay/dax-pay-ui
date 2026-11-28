<script lang="ts" setup>
  import type { WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductEnum } from '#/enums/payment';
  import DougongIsvConfigEdit from '#/views/payment/channel/dougong/config/DougongIsvConfigEdit.vue';

  defineOptions({ name: 'HuifuEcnyManage' });

  const keyEditRef = ref<InstanceType<typeof DougongIsvConfigEdit> | null>(null);

  /**
   * 功能卡片配置
   * 汇付数字人民币(经斗拱)与斗拱聚合共用服务商密钥表, 密钥按产品维度独立建行;
   * 数字人民币不涉及微信应用能力绑定, 因此仅提供密钥一张卡
   */
  const functionCards = computed<WorkbenchTileGroup[]>(() => [
    {
      group: $t('payment.channel.dougongIsv.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'isvKey',
          title: $t('payment.channel.dougongIsv.cardMchKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.dougongIsv.cardMchKeyDesc'),
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由分发页调用; 汇付不区分沙箱环境, sandbox 参数忽略) */
  function init(_sandbox: boolean) {
    // 汇付数字人民币无沙箱网关, 无需按环境处理
  }

  /** 卡片点击 */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'isvKey') {
      // 复用斗拱密钥表单, 传入数字人民币产品编码以定位独立的密钥行
      keyEditRef.value?.init(ProductEnum.HUIFU_ECNY);
    }
  }

  defineExpose({ init });
</script>

<template>
  <div class="py-4">
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect" />
    <DougongIsvConfigEdit ref="keyEditRef" />
  </div>
</template>
