<script lang="ts" setup>
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import AllocReceiverDrawer from '#/views/payment/global/channel-merchant/detail/AllocReceiverDrawer.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';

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

  /** 功能卡片分组配置 */
  interface FunctionGroup {
    group: string;
    color: string;
    /** 是否在本组末尾追加终端台账卡 */
    terminal?: boolean;
    cards: { checkFields?: string[]; description: string; icon: string; key: string; route?: string; title: string }[];
  }

  const router = useRouter();
  const loading = ref(false);
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof AlipayChannelMerchantBasicInfo>>();
  const capabilityRef = ref<InstanceType<typeof AlipayMchAppCapability>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  // 分账接收方抽屉
  const allocReceiverRef = ref<InstanceType<typeof AllocReceiverDrawer>>();
  // 转账场景配置抽屉
  const transferSceneRef = ref<InstanceType<typeof AlipayTransferSceneConfig>>();
  // 转账应用配置抽屉
  const transferAppRef = ref<InstanceType<typeof AlipayTransferConfig>>();

  /** 功能卡片配置 */
  const functionCards = computed<FunctionGroup[]>(() => [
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
          key: 'transferScene',
          title: $t('payment.merchant.channelMerchant.cardTransferScene'),
          icon: 'ant-design:transaction-outlined',
          description: $t('payment.merchant.channelMerchant.cardTransferSceneDesc'),
        },
      ],
    },
    {
      group: $t('payment.channel.alipayMchManage.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'mchApp',
          title: $t('payment.channel.alipayMchManage.cardMchApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.channel.alipayMchManage.cardMchAppDesc'),
          route: '/payment/global/channel-merchant/alipay-app-manage',
        },
        {
          key: 'capabilityBinding',
          title: $t('payment.channel.alipayMchManage.cardCapabilityBinding'),
          icon: 'ant-design:api-outlined',
          description: $t('payment.channel.alipayMchManage.cardCapabilityBindingDesc'),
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
    {
      // 终端台账分组(通道侧终端登记/手动调整/绑定维护)
      group: $t('payment.merchant.channelMerchant.groupTerminal'),
      color: 'gray',
      terminal: true,
      cards: [],
    },
  ]);

  function getGroupColorClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-blue-500',
      green: 'bg-emerald-500',
      purple: 'bg-purple-500',
      gray: 'bg-gray-500',
    };
    return map[color] || 'bg-gray-500';
  }

  function getIconBgClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-primary/10 text-primary',
      green: 'bg-success/10 text-success',
      purple: 'bg-purple-500/10 text-purple-500',
    };
    return map[color] || 'bg-muted text-muted-foreground';
  }

  /** 初始化（由中转页调用） */
  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
  }

  /** 卡片点击 */
  function handleCardClick(card: { key: string; route?: string }) {
    if (card.key === 'basicInfo') {
      basicInfoRef.value?.open();
      return;
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
      return;
    }
    if (card.key === 'allocReceiver') {
      allocReceiverRef.value?.open(mchNo.value, channelMchNo.value, channelMerchant.value.product || 'alipay');
      return;
    }
    // 转账场景配置
    if (card.key === 'transferScene') {
      transferSceneRef.value?.open(mchNo.value, channelMchNo.value);
      return;
    }
    // 转账应用配置
    if (card.key === 'transferApp') {
      transferAppRef.value?.open(mchNo.value, channelMchNo.value);
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show(mchNo.value, channelMchNo.value);
      return;
    }
    if (card.route) {
      // 仅传 mchNo + channelMchNo, 接收端反查名称等元数据
      router.push({
        path: card.route,
        query: {
          mchNo: mchNo.value,
          channelMchNo: channelMchNo.value,
        },
      });
    }
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <a-spin :spinning="loading">
      <div class="py-4">
        <div v-for="group in functionCards" :key="group.group" class="card-group">
          <div class="mb-4 flex items-center gap-3 px-2">
            <div class="h-6 w-1.5 rounded-full shadow-sm" :class="getGroupColorClass(group.color)"></div>
            <span class="text-xl font-extrabold tracking-tight text-foreground">{{ group.group }}</span>
          </div>
          <div class="card-grid">
            <a-card
              v-for="card in group.cards"
              :key="card.key"
              hoverable
              class="isv-card group relative overflow-hidden rounded-2xl border-none bg-card shadow-md transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl"
              :styles="{ body: { padding: '16px' } }"
              @click="handleCardClick(card)"
            >
              <!-- 卡片配置完整性角标: 行级 missingFields 与卡片字段集求交集(该卡未配 checkFields 则不渲染) -->
              <ConfigStatusBadge
                corner
                v-if="
                  card.checkFields && channelMerchant.configured !== undefined && channelMerchant.configured !== null
                "
                :configured="!(channelMerchant.missingFields ?? []).some((f) => card.checkFields!.includes(f))"
                :missing-fields="(channelMerchant.missingFields ?? []).filter((f) => card.checkFields!.includes(f))"
              />
              <div class="flex flex-col items-center text-center">
                <div
                  class="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm transition-all duration-300 group-hover:scale-110 group-hover:shadow-md"
                  :class="getIconBgClass(group.color)"
                >
                  <IconifyIcon :icon="card.icon" class="h-7 w-7" />
                </div>
                <div
                  class="mb-1.5 text-base font-bold text-foreground group-hover:text-primary transition-colors duration-300"
                >
                  {{ card.title }}
                </div>
                <a-tooltip :title="card.description" placement="bottom">
                  <div
                    class="card-desc line-clamp-1 text-xs leading-relaxed text-muted-foreground group-hover:text-foreground transition-colors duration-300"
                  >
                    {{ card.description }}
                  </div>
                </a-tooltip>
              </div>
              <div
                class="absolute bottom-0 left-0 h-1.5 w-0 transition-all duration-300 group-hover:w-full"
                :class="getGroupColorClass(group.color)"
              ></div>
            </a-card>
            <TerminalManageCard v-if="group.terminal" :mch-no="mchNo" :channel-mch-no="channelMchNo" />
          </div>
        </div>
      </div>
    </a-spin>

    <AlipayChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <AllocReceiverDrawer ref="allocReceiverRef" />

    <AlipayMchAppCapability ref="capabilityRef" />

    <AlipayTransferSceneConfig ref="transferSceneRef" />

    <AlipayTransferConfig ref="transferAppRef" />
  </div>
</template>

<style scoped>
  .isv-card {
    max-height: 200px;
  }

  .card-desc {
    display: -webkit-box;
    overflow: hidden;
    text-overflow: ellipsis;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
  }

  .line-clamp-1 {
    display: -webkit-box;
    overflow: hidden;
    -webkit-line-clamp: 1;
    -webkit-box-orient: vertical;
  }
</style>
