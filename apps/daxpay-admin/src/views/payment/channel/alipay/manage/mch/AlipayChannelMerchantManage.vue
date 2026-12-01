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
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';

  import AlipayAppAuthTokenUpdate from './AlipayAppAuthTokenUpdate.vue';
  import AlipayChannelMerchantBasicInfo from './AlipayChannelMerchantBasicInfo.vue';

  defineOptions({ name: 'AlipayChannelMerchantManage' });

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

  const { hasPermission } = usePermission();
  const router = useRouter();
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof AlipayChannelMerchantBasicInfo>>();
  // 应用授权令牌更新弹窗
  const authTokenUpdateRef = ref<InstanceType<typeof AlipayAppAuthTokenUpdate>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();

  /** 功能卡片配置（服务商通道商户：基础信息 + 授权令牌） */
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
        {
          key: 'authOperation',
          title: $t('payment.merchant.channelMerchant.cardAuthOperation'),
          icon: 'ant-design:safety-certificate-outlined',
          description: $t('payment.merchant.channelMerchant.cardAuthOperationDesc'),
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
      // 交易配置: 通道侧业务能力配置(分账)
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

  /** 初始化（由中转页调用） */
  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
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
    if (card.key === 'allocReceiver') {
      // 跳分账接收方页(支付宝服务商子页)并按当前通道商户锁定作用域
      router.push({
        path: '/payment/channel/alipay/isv/alloc-receiver',
        query: { channelMchNo: channelMchNo.value, mchNo: mchNo.value },
      });
      return;
    }
    if (card.key === 'allocGroup') {
      // 跳分账组子页并按当前通道商户锁定作用域
      router.push({
        path: '/payment/channel/alipay/isv/alloc-group',
        query: { channelMchNo: channelMchNo.value, mchNo: mchNo.value },
      });
      return;
    }
    if (card.key === 'complaintList') {
      // 跳投诉工单子页并按当前通道商户锁定作用域
      router.push({
        path: '/trade/complaint/channel',
        query: {
          mchNo: mchNo.value,
          channelMchNo: channelMchNo.value,
          channelMchName: channelMerchant.value.channelMerchantName || channelMchNo.value,
        },
      });
      return;
    }
    if (card.key === 'authOperation') {
      authTokenUpdateRef.value?.open(channelMchNo.value);
      return;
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
      <!-- 终端台账卡: 挂在「终端台账」分组末尾(该组无普通磁贴) -->
      <template #extra>
        <TerminalManageCard :mch-no="mchNo" :channel-mch-no="channelMchNo" />
      </template>
    </WorkbenchTileGrid>

    <AlipayChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <AlipayAppAuthTokenUpdate ref="authTokenUpdateRef" />
  </div>
</template>
