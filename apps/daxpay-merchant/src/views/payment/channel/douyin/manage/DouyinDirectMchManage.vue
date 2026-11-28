<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  // 分账接收方管理抽屉(通道侧绑定)
  import AllocReceiverDrawer from '#/views/payment/channel-merchant/detail/AllocReceiverDrawer.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import DyChannelAppCapability from '#/views/payment/douyin/channel/DyChannelAppCapability.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';

  import DouyinDirectChannelMerchantBasicInfo from './DouyinDirectChannelMerchantBasicInfo.vue';
  import DouyinDirectKeyConfigEdit from './DouyinDirectKeyConfigEdit.vue';

  defineOptions({ name: 'DouyinDirectMchManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const router = useRouter();

  const loading = ref(false);
  const channelMchNo = ref('');
  // 分账接收方抽屉
  const allocReceiverRef = ref<InstanceType<typeof AllocReceiverDrawer>>();
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof DouyinDirectChannelMerchantBasicInfo>>();
  const keyConfigRef = ref<InstanceType<typeof DouyinDirectKeyConfigEdit>>();
  const capabilityRef = ref<InstanceType<typeof DyChannelAppCapability>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();

  /** 通道商户工作台磁贴: 通用磁贴 + 配置角标字段集 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 角标字段集: 与行级缺失字段求交集, 不配则本卡不展示角标 */
    checkFields?: string[];
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  /** 功能卡片配置（按组分组的卡片布局） */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.merchant.channelMerchant.groupBasic'),
      color: 'blue',
      cards: [
        {
          key: 'basicInfo',
          title: $t('payment.merchant.channelMerchant.cardBasicInfo'),
          icon: 'ant-design:info-circle-outlined',
          description: $t('payment.merchant.channelMerchant.cardBasicInfoDesc'),
        },
        {
          key: 'keyConfig',
          title: $t('payment.channel.douyinManage.cardDirectKeyConfig'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.douyinManage.cardDirectKeyConfigDesc'),
          // 对接配置角标检查字段: 商户号 + 密钥对
          checkFields: ['mchNo', 'privateKey', 'serialNumber', 'encryptKey'],
        },
        {
          key: 'editMerchantName',
          title: $t('payment.merchant.channelMerchant.cardEditMerchantName'),
          icon: 'ant-design:edit-outlined',
          description: $t('payment.merchant.channelMerchant.cardEditMerchantNameDesc'),
        },
      ],
    },
    {
      // 交易配置: 通道侧业务能力配置(分账接收方/分账组)
      group: $t('payment.merchant.channelMerchant.groupTrade'),
      color: 'purple',
      cards: [
        {
          key: 'allocReceiver',
          title: $t('payment.channel.allocReceiver.cardTitle'),
          icon: 'ant-design:group-outlined',
          description: $t('payment.channel.allocReceiver.cardDesc'),
        },
        {
          key: 'allocGroup',
          title: $t('payment.merchant.channelMerchant.cardAllocGroup'),
          icon: 'lucide:pie-chart',
          description: $t('payment.merchant.channelMerchant.cardAllocGroupDesc'),
        },
      ],
    },
    {
      group: $t('payment.merchant.channelMerchant.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'appManage',
          title: $t('payment.merchant.channelMerchant.cardApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.merchant.channelMerchant.cardAppDesc'),
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.channel.douyinManage.cardCapabilityBinding'),
          icon: 'ant-design:link-outlined',
          description: $t('payment.channel.douyinManage.cardCapabilityBindingDesc'),
        },
      ],
    },
  ]);

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards.value));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化（商户端 mchNo 由后端上下文取，仅传通道商户号与摘要） */
  function init(mchChannelNo: string, summary: ChannelMerchantResult) {
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    // 分账接收方(商户端登录态绑定商户, 仅传通道商户号与产品)
    if (card.key === 'allocReceiver') {
      allocReceiverRef.value?.open(channelMchNo.value, channelMerchant.value.product || 'douyin_pay');
      return;
    }
    // 分账组(跳转分账组管理页, 按当前通道商户锁定筛选)
    if (card.key === 'allocGroup') {
      router.push({ path: '/alloc/group', query: { channelMchNo: channelMchNo.value } });
      return;
    }
    if (card.key === 'basicInfo') {
      basicInfoRef.value?.open();
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
    }
    if (card.key === 'keyConfig') {
      keyConfigRef.value?.init();
    }
    if (card.key === 'appManage') {
      // 应用管理: 跳转抖音应用Hub（跨通道主数据，对齐微信模式）
      router.push({ path: '/mch/douyin-app' });
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(channelMchNo.value, channelMerchant.value.product || 'douyin_pay');
    }
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <a-spin :spinning="loading">
      <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
      <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
        <!-- 卡片配置完整性角标: 行级 missingFields 与卡片字段集求交集(该卡未配 checkFields 则不渲染) -->
        <template #badge="{ card }">
          <ConfigStatusBadge
            :configured="badgeByKey[card.key]?.configured"
            :missing-fields="badgeByKey[card.key]?.missing ?? []"
          />
        </template>
      </WorkbenchTileGrid>
    </a-spin>

    <DouyinDirectChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <DouyinDirectKeyConfigEdit ref="keyConfigRef" :channel-mch-no="channelMchNo" />

    <DyChannelAppCapability ref="capabilityRef" />
    <AllocReceiverDrawer ref="allocReceiverRef" />
  </div>
</template>
