<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';
  import AlipayIsvAuthDrawer from '#/views/payment/channel-merchant/detail/AlipayIsvAuthDrawer.vue';
  // 分账接收方管理抽屉(通道侧绑定)
  import AllocReceiverDrawer from '#/views/payment/channel-merchant/detail/AllocReceiverDrawer.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';

  defineOptions({ name: 'AlipayChannelMerchantManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const { hasPermission } = usePermission();

  const router = useRouter();

  const channelMchNo = ref('');
  // 分账接收方抽屉
  const allocReceiverRef = ref<InstanceType<typeof AllocReceiverDrawer>>();
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof CommonChannelMerchantBasicInfo>>();
  const alipayIsvAuthRef = ref<InstanceType<typeof AlipayIsvAuthDrawer>>();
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

  const canViewAuth = computed(() => hasPermission(PermCodes.Merchant.AlipayIsvAuth.VIEW));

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
          // 支付宝服务商: 商户配置字段全集随基本信息卡展示(本通道无独立密钥卡)
          checkFields: [
            'isvAppId',
            'mchNo',
            'authToken',
            'privateKey',
            'publicKey',
            'platformPublicKey',
            'merchantCert',
            'platformRootCert',
            'certSerialNo',
          ],
        },
        ...(canViewAuth.value
          ? [
              {
                key: 'authOperation',
                title: $t('payment.merchant.channelMerchant.cardAuthOperation'),
                icon: 'ant-design:safety-certificate-outlined',
                description: $t('payment.merchant.channelMerchant.cardAuthOperationDesc'),
              },
            ]
          : []),
        {
          key: 'editMerchantName',
          title: $t('payment.merchant.channelMerchant.cardEditMerchantName'),
          icon: 'ant-design:edit-outlined',
          description: $t('payment.merchant.channelMerchant.cardEditMerchantNameDesc'),
        },
      ],
    },
    {
      // 交易配置: 通道侧业务能力配置(分账接收方)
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
  ]);

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards.value));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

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
    // 分账接收方(商户端登录态绑定商户, 仅传通道商户号与产品)
    if (card.key === 'allocReceiver') {
      allocReceiverRef.value?.open(channelMchNo.value, channelMerchant.value.product || 'alipay_isv');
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
    if (card.key === 'authOperation') {
      alipayIsvAuthRef.value?.open(channelMchNo.value);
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
        <ConfigStatusBadge
          :configured="badgeByKey[card.key]?.configured"
          :missing-fields="badgeByKey[card.key]?.missing ?? []"
        />
      </template>
    </WorkbenchTileGrid>

    <CommonChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />
    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />
    <AlipayIsvAuthDrawer ref="alipayIsvAuthRef" />
    <AllocReceiverDrawer ref="allocReceiverRef" />
  </div>
</template>
