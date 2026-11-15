<script lang="ts" setup>
  import type { WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ShengIsvChannelMerchantResult } from '#/api/payment/channel/sheng/isv.api';
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ShengIsvChannelMerchantApi } from '#/api/payment/channel/sheng/isv.api';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/global/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';

  defineOptions({ name: 'ShengIsvMchManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const isvBinding = ref<ShengIsvChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof CommonChannelMerchantBasicInfo>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();

  /** 通道专属字段(基本信息抽屉展示: 子商户号/应用ID; 通道商户号由公共组件展示) */
  const extraFields = computed(() => [
    { label: $t('payment.channel.shengIsv.subMchId'), value: isvBinding.value.subMchId || '-' },
    { label: $t('payment.channel.shengIsv.sdpAppId'), value: isvBinding.value.sdpAppId || '-' },
  ]);

  /**
   * 功能卡片配置
   * 盛付通(服务商): 签名密钥为产品级全局配置(挂产品详情页), 通道商户维度仅维护子商户绑定身份与名称
   */
  const functionCards = computed<WorkbenchTileGroup[]>(() => [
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
          key: 'editMerchantName',
          title: $t('payment.merchant.channelMerchant.cardEditMerchantName'),
          icon: 'ant-design:edit-outlined',
          description: $t('payment.merchant.channelMerchant.cardEditMerchantNameDesc'),
        },
      ],
    },
    {
      // 终端台账分组(通道侧终端登记/手动调整/绑定维护)
      group: $t('payment.merchant.channelMerchant.groupTerminal'),
      color: 'gray',
      extra: true,
      cards: [],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由 DetailDispatch 调用) */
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
      // 先加载子商户绑定信息(子商户号/应用ID), 再打开基本信息抽屉
      ShengIsvChannelMerchantApi.findByChannelMchNo(channelMchNo.value).then(({ data }) => {
        isvBinding.value = data || {};
        basicInfoRef.value?.open();
      });
      return;
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
    }
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <!-- 国际化：服务商模式通道暂未对接提示(通道子应用侧未实施, 配置仅作预留) -->
    <a-alert
      show-icon
      type="warning"
      class="sheng-isv-tip"
      :message="$t('payment.channel.shengIsv.isvNotConnectedTip')"
    />
    <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
      <!-- 终端台账卡: 挂在「终端台账」分组末尾(该组无普通磁贴) -->
      <template #extra>
        <TerminalManageCard :mch-no="mchNo" :channel-mch-no="channelMchNo" />
      </template>
    </WorkbenchTileGrid>

    <CommonChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
      :extra-fields="extraFields"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />
  </div>
</template>

<style scoped>
  /* 警示条紧凑化: 默认上下 8px 内边距使单行提示偏高显空, 收紧后内容更居中饱满;
     下边距与首个分组标题拉开节奏 */
  .sheng-isv-tip {
    padding-block: 5px;
    margin-bottom: 12px;
  }

  /* 行高与 14px 字号贴合, 消除 CJK 墨迹相对图标偏低的观感, 图标与文字光学对齐 */
  .sheng-isv-tip :deep(.ant-alert-title) {
    line-height: 20px;
  }
</style>
