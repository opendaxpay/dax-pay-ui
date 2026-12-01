<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';
  import ChannelMerchantNameEditModal from '#/views/payment/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';

  import AlipayChannelMerchantBasicInfo from './AlipayChannelMerchantBasicInfo.vue';
  import AlipayMchAppCapability from './AlipayMchAppCapability.vue';
  // 转账应用配置(一对一绑定转账转出应用, 仅直连商户)
  import AlipayTransferConfig from './AlipayTransferConfig.vue';
  // 转账场景配置(2026 新商户转账必配,仅直连商户)
  import AlipayTransferSceneConfig from './AlipayTransferSceneConfig.vue';

  defineOptions({ name: 'AlipayMchManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const { hasPermission } = usePermission();
  const router = useRouter();
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof AlipayChannelMerchantBasicInfo>>();
  const capabilityRef = ref<InstanceType<typeof AlipayMchAppCapability>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  // 转账场景配置抽屉
  const transferSceneRef = ref<InstanceType<typeof AlipayTransferSceneConfig>>();
  // 转账应用配置抽屉
  const transferAppRef = ref<InstanceType<typeof AlipayTransferConfig>>();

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
  const functionCards: ChannelWorkbenchGroup[] = [
    {
      group: $t('payment.merchant.channelMerchant.groupBasic'),
      color: 'blue',
      cards: [
        {
          key: 'basicInfo',
          title: $t('payment.merchant.channelMerchant.cardBasicInfo'),
          icon: 'ant-design:info-circle-outlined',
          description: $t('payment.merchant.channelMerchant.cardBasicInfoDesc'),
          // 直连支付宝: 商户配置字段全集随基本信息卡展示(本通道无独立密钥卡)
          checkFields: [
            'mchNo',
            'appId',
            'noCapabilityBound',
            'privateKey',
            'publicKey',
            'platformPublicKey',
            'merchantCert',
            'platformRootCert',
            'certSerialNo',
          ],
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
          key: 'allocGroup',
          title: $t('payment.merchant.channelMerchant.cardAllocGroup'),
          icon: 'lucide:pie-chart',
          description: $t('payment.merchant.channelMerchant.cardAllocGroupDesc'),
        },
        {
          key: 'transferScene',
          title: $t('payment.merchant.channelMerchant.cardTransferScene'),
          icon: 'ant-design:transaction-outlined',
          description: $t('payment.merchant.channelMerchant.cardTransferSceneDesc'),
        },
        {
          // 投诉工单: 跳投诉列表子页并按当前通道商户锁定; 无查看权限时隐藏(点击会落到未注册路由)
          key: 'complaintList',
          hidden: !hasPermission(PermCodes.Trade.Complaint.VIEW),
          title: $t('payment.order.complaint.title'),
          icon: 'ant-design:message-outlined',
          description: $t('payment.order.complaint.cardDesc'),
        },
      ],
    },
    {
      group: $t('payment.merchant.channelMerchant.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'mchApp',
          title: $t('payment.merchant.channelMerchant.cardApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.merchant.channelMerchant.cardAppDesc'),
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.merchant.alipayDirectApp.cardCapabilityBinding'),
          icon: 'ant-design:api-outlined',
          description: $t('payment.merchant.alipayDirectApp.cardCapabilityBindingDesc'),
          // 支付应用配置卡仅判能力绑定
          checkFields: ['noCapabilityBound'],
        },
        {
          key: 'transferApp',
          title: $t('payment.merchant.channelMerchant.cardTransferApp'),
          icon: 'ant-design:swap-outlined',
          description: $t('payment.merchant.channelMerchant.cardTransferAppDesc'),
        },
      ],
    },
  ];

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.flatMap((g) => g.cards));

  /** 初始化（商户端 mchNo 由后端上下文取） */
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
    if (card.key === 'basicInfo') {
      basicInfoRef.value?.open();
      return;
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
      return;
    }
    // 分账接收方(跳转支付宝直连分账接收方子页, 按当前通道商户锁定筛选)
    if (card.key === 'allocReceiver') {
      router.push({
        path: '/payment/channel/alipay/direct/alloc-receiver',
        query: { channelMchNo: channelMchNo.value },
      });
      return;
    }
    // 分账组(跳转分账组子页, 按当前通道商户锁定筛选; 商户端登录态已限定商户, 不传 mchNo)
    if (card.key === 'allocGroup') {
      router.push({
        path: '/payment/channel/alipay/direct/alloc-group',
        query: { channelMchNo: channelMchNo.value },
      });
      return;
    }
    if (card.key === 'complaintList') {
      // 跳投诉工单子页并按当前通道商户锁定作用域
      router.push({
        path: '/trade/complaint/channel',
        query: {
          channelMchNo: channelMchNo.value,
          channelMchName: channelMerchant.value.channelMerchantName || channelMchNo.value,
        },
      });
      return;
    }
    // 转账场景配置
    if (card.key === 'transferScene') {
      transferSceneRef.value?.open(channelMchNo.value);
      return;
    }
    // 转账应用配置
    if (card.key === 'transferApp') {
      transferAppRef.value?.open(channelMchNo.value);
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(channelMchNo.value);
      return;
    }
    if (card.key === 'mchApp') {
      // 应用管理: 仅传 channelMchNo, 接收端反查名称/沙箱等元数据
      router.push({
        path: '/mch/channel-merchant/alipay-app-manage',
        query: {
          channelMchNo: channelMchNo.value,
        },
      });
    }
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
    </WorkbenchTileGrid>

    <AlipayChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />
    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />
    <AlipayMchAppCapability ref="capabilityRef" />

    <AlipayTransferSceneConfig ref="transferSceneRef" />

    <AlipayTransferConfig ref="transferAppRef" />
  </div>
</template>
