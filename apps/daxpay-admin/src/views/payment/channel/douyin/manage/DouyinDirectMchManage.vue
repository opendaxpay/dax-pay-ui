<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { DyMchAppApi } from '#/api/payment/douyin/mch-app.api';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import DyChannelAppCapability from '#/views/payment/douyin/channel/DyChannelAppCapability.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';

  import DouyinDirectChannelMerchantBasicInfo from './DouyinDirectChannelMerchantBasicInfo.vue';
  import DouyinDirectKeyConfigEdit from './DouyinDirectKeyConfigEdit.vue';
  // 转账发起应用配置抽屉
  import DouyinTransferAppConfig from './DouyinTransferAppConfig.vue';
  // 转账场景只读展示抽屉
  import DouyinTransferSceneConfig from './DouyinTransferSceneConfig.vue';

  defineOptions({ name: 'DouyinDirectMchManage' });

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

  const loading = ref(false);
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  // 应用管理磁贴应用数量(加载失败保持缺省不展示)
  const appCount = ref<number>();
  const basicInfoRef = ref<InstanceType<typeof DouyinDirectChannelMerchantBasicInfo>>();
  const keyConfigRef = ref<InstanceType<typeof DouyinDirectKeyConfigEdit>>();
  const capabilityRef = ref<InstanceType<typeof DyChannelAppCapability>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  // 转账场景只读展示抽屉
  const transferSceneRef = ref<InstanceType<typeof DouyinTransferSceneConfig>>();
  // 转账发起应用配置抽屉
  const transferAppRef = ref<InstanceType<typeof DouyinTransferAppConfig>>();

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
          // 密钥配置判定字段码全集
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
      // 交易配置: 通道侧业务能力配置(分账/转账场景)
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
          // 分账组: 组内成员比例维护(按组分账的组选择来源)
          key: 'allocGroup',
          title: $t('payment.order.alloc.groupTileTitle'),
          icon: 'ant-design:partition-outlined',
          description: $t('payment.order.alloc.groupTileDesc'),
        },
        {
          key: 'transferScene',
          title: $t('payment.channel.douyinManage.cardTransferScene'),
          icon: 'ant-design:transaction-outlined',
          description: $t('payment.channel.douyinManage.cardTransferSceneDesc'),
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
          // 应用数量角标(0 常显)
          count: appCount.value,
          // 数量单位
          countUnit: $t('payment.merchant.channelMerchant.countUnitApp'),
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.channel.douyinManage.cardCapabilityBinding'),
          icon: 'ant-design:link-outlined',
          description: $t('payment.channel.douyinManage.cardCapabilityBindingDesc'),
        },
        {
          key: 'transferAppConfig',
          title: $t('payment.channel.douyinManage.cardTransferAppConfig'),
          icon: 'ant-design:swap-outlined',
          description: $t('payment.channel.douyinManage.cardTransferAppConfigDesc'),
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

  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
    // 切换通道商户时先清空, 避免展示上一个商户的数量
    appCount.value = undefined;
    loadAppCount();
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
    if (card.key === 'allocReceiver') {
      // 跳分账接收方页(抖音直连子页)并按当前通道商户锁定作用域
      router.push({
        path: '/payment/channel/douyin/direct/alloc-receiver',
        query: { channelMchNo: channelMchNo.value, mchNo: mchNo.value },
      });
      return;
    }
    if (card.key === 'allocGroup') {
      // 跳分账组子页并按当前通道商户锁定作用域
      router.push({
        path: '/payment/channel/douyin/direct/alloc-group',
        query: { channelMchNo: channelMchNo.value, mchNo: mchNo.value },
      });
    }
    if (card.key === 'keyConfig') {
      keyConfigRef.value?.init();
    }
    if (card.key === 'appManage') {
      // 应用管理: 跳转抖音应用Hub（跨通道主数据，对齐微信模式）
      router.push({
        path: '/payment/douyin/app',
        query: {
          tab: 'merchant',
          mchNo: mchNo.value,
        },
      });
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(mchNo.value, channelMchNo.value, channelMerchant.value.product || 'douyin_pay');
    }
    if (card.key === 'transferScene') {
      // 转账场景: 只读展示主数据枚举(无需配置, 发起转账时选择)
      transferSceneRef.value?.open();
    }
    if (card.key === 'transferAppConfig') {
      // 转账发起应用: 绑定转出应用(仅网站应用支持手机H5获取OpenId)
      transferAppRef.value?.open(mchNo.value, channelMchNo.value);
    }
  }

  /** 加载应用管理磁贴的应用数量(加载成功后数字含 0, 加载失败保持 undefined 不展示) */
  function loadAppCount() {
    if (!mchNo.value) {
      return;
    }
    DyMchAppApi.listByMchNo(mchNo.value)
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

    <DouyinDirectChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <DouyinDirectKeyConfigEdit ref="keyConfigRef" :channel-mch-no="channelMchNo" />

    <DouyinTransferSceneConfig ref="transferSceneRef" />

    <DouyinTransferAppConfig ref="transferAppRef" />

    <DyChannelAppCapability ref="capabilityRef" />
  </div>
</template>
