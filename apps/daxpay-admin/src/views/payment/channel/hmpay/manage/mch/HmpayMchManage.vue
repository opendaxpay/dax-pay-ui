<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { HmpayIsvChannelMerchant } from '#/api/payment/channel/hmpay/channel-merchant.api';
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { HmpayChannelMerchantApi } from '#/api/payment/channel/hmpay/channel-merchant.api';
  import { WxMchAppApi } from '#/api/payment/wx/mch-app.api';
  import HmpayMchConfigEdit from '#/views/payment/channel/hmpay/config/HmpayMchConfigEdit.vue';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/global/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';
  import WxChannelAppCapability from '#/views/payment/wx/channel/WxChannelAppCapability.vue';

  defineOptions({ name: 'HmpayMchManage' });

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

  const router = useRouter();
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  // 应用管理磁贴应用数量(加载失败保持缺省不展示)
  const appCount = ref<number>();
  const channelConfig = ref<HmpayIsvChannelMerchant>({});
  const basicInfoRef = ref<InstanceType<typeof CommonChannelMerchantBasicInfo>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  const mchConfigRef = ref<InstanceType<typeof HmpayMchConfigEdit>>();
  const capabilityRef = ref<InstanceType<typeof WxChannelAppCapability>>();

  /** 通道专属字段(基本信息抽屉展示) */
  const extraFields = computed(() => [
    { label: $t('payment.channel.hmpayIsv.merchantNo'), value: channelConfig.value.merchantNo || '-' },
    { label: $t('payment.channel.hmpayIsv.storeId'), value: channelConfig.value.storeId || '-' },
  ]);

  /**
   * 功能卡片配置
   * 河马付(杉德)服务商模式, 商户配置(杉德商户号/门店号)与微信应用绑定(JSAPI/小程序)
   */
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
          key: 'mchConfig',
          title: $t('payment.channel.hmpayIsv.cardMchConfig'),
          icon: 'ant-design:profile-outlined',
          description: $t('payment.channel.hmpayIsv.cardMchConfigDesc'),
          // 商户配置判定字段码全集
          checkFields: ['mchNo', 'storeId', 'appId', 'privateKey', 'publicKey'],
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
      // 微信应用关联(JSAPI/小程序)
      group: $t('payment.merchant.channelMerchant.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'appManage',
          title: $t('payment.merchant.channelMerchant.cardApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.merchant.channelMerchant.cardAppDesc'),
          // 应用数量角标(0 常显)
          count: appCount.value,
          // 数量单位
          countUnit: $t('payment.merchant.channelMerchant.countUnitApp'),
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.channel.hmpayIsv.cardCapabilityBinding'),
          icon: 'ant-design:api-outlined',
          description: $t('payment.channel.hmpayIsv.cardCapabilityBindingDesc'),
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

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards.value));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由 DetailDispatch 调用) */
  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
    // 切换通道商户时先清空, 避免展示上一个商户的数量
    appCount.value = undefined;
    loadAppCount();
  }

  /** 加载河马付专属配置(刷新基本信息抽屉的 extraFields) */
  function loadChannelConfig() {
    return HmpayChannelMerchantApi.findByChannelMchNo(channelMchNo.value).then(({ data }) => {
      channelConfig.value = data || {};
    });
  }

  /** 商户配置编辑成功后刷新配置 */
  function handleMchConfigOk() {
    loadChannelConfig();
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'basicInfo') {
      // 先加载河马付专属配置, 再打开基本信息抽屉
      loadChannelConfig().then(() => {
        basicInfoRef.value?.open();
      });
      return;
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
      return;
    }
    if (card.key === 'mchConfig') {
      mchConfigRef.value?.init();
      return;
    }
    if (card.key === 'appManage') {
      // 跳转微信应用管理 Hub(商户档), 创建/管理该商户微信应用
      router.push({
        path: '/payment/wx/app',
        query: {
          tab: 'merchant',
          mchNo: mchNo.value,
        },
      });
    }
    if (card.key === 'capabilityBinding') {
      // 微信应用能力绑定(JSAPI/小程序), 未绑时走产品级默认/平台应用推导
      capabilityRef.value?.show(mchNo.value, channelMchNo.value, channelMerchant.value.product || 'hm_pay');
    }
  }

  /** 加载应用管理磁贴的应用数量(加载成功后数字含 0, 加载失败保持 undefined 不展示) */
  function loadAppCount() {
    if (!mchNo.value) {
      return;
    }
    WxMchAppApi.listByMchNo(mchNo.value)
      .then(({ data }) => {
        appCount.value = data?.length ?? 0;
      })
      .catch(() => {
        // 数量为辅助信息, 拉取失败保持缺省不展示
      });
  }

  defineExpose({ init });
</script>

<template>
  <div>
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

    <CommonChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
      :extra-fields="extraFields"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <HmpayMchConfigEdit ref="mchConfigRef" :channel-mch-no="channelMchNo" @ok="handleMchConfigOk" />

    <WxChannelAppCapability ref="capabilityRef" @ok="emit('success')" />
  </div>
</template>
