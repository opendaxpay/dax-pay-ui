<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';

  import UmsDirectChannelMerchantBasicInfo from './UmsDirectChannelMerchantBasicInfo.vue';
  import UmsDirectKeyConfigEdit from './UmsDirectKeyConfigEdit.vue';

  defineOptions({ name: 'UmsDirectMchManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  /** 通道商户工作台磁贴: 通用磁贴 + 配置角标字段集 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 角标字段集: 与行级缺失字段求交集, 不配则本卡不展示角标 */
    checkFields?: string[];
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型(extra=true 的组末尾走 #extra 插槽) */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const loading = ref(false);
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof UmsDirectChannelMerchantBasicInfo>>();
  const keyConfigRef = ref<InstanceType<typeof UmsDirectKeyConfigEdit>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();

  /** 功能卡片配置(银联商务首期仅基本信息与密钥配置, 无应用管理) */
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
          title: $t('payment.channel.umsManage.cardDirectKeyConfig'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.umsManage.cardDirectKeyConfigDesc'),
          // 密钥配置判定字段码全集
          checkFields: ['mchNo', 'termNo', 'appId', 'apiKey', 'appSecret'],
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
      // 终端台账分组(通道侧终端登记/手动调整/绑定维护): 组内无普通磁贴, 末尾由 #extra 插槽挂终端台账卡
      group: $t('payment.merchant.channelMerchant.groupTerminal'),
      color: 'gray',
      extra: true,
      cards: [],
    },
  ]);

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards.value));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  function init(no: string, cMchNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = cMchNo;
    channelMerchant.value = summary;
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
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
          <CredentialStatusTag
            v-if="badgeByKey[card.key]?.configured === false"
            compact
            :configured="badgeByKey[card.key]?.configured"
            :missing-fields="badgeByKey[card.key]?.missing ?? []"
          />
        </template>
        <!-- 终端台账卡: 挂在「终端台账」分组末尾(该组无普通磁贴) -->
        <template #extra>
          <TerminalManageCard :mch-no="mchNo" :channel-mch-no="channelMchNo" />
        </template>
      </WorkbenchTileGrid>
    </a-spin>

    <UmsDirectChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <UmsDirectKeyConfigEdit
      ref="keyConfigRef"
      :channel-mch-no="channelMchNo"
      :product="channelMerchant.product"
      :sandbox="channelMerchant.sandbox"
    />
  </div>
</template>
