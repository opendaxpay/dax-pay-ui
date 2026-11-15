<script lang="ts" setup>
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import DyChannelAppCapability from '#/views/payment/douyin/channel/DyChannelAppCapability.vue';
  import AllocReceiverDrawer from '#/views/payment/global/channel-merchant/detail/AllocReceiverDrawer.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';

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

  /** 功能卡片分组配置 */
  interface FunctionGroup {
    group: string;
    color: string;
    /** 是否在本组末尾追加终端台账卡 */
    terminal?: boolean;
    cards: { checkFields?: string[]; description: string; icon: string; key: string; title: string }[];
  }

  const router = useRouter();

  const loading = ref(false);
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof DouyinDirectChannelMerchantBasicInfo>>();
  const keyConfigRef = ref<InstanceType<typeof DouyinDirectKeyConfigEdit>>();
  const capabilityRef = ref<InstanceType<typeof DyChannelAppCapability>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  // 分账接收方抽屉
  const allocReceiverRef = ref<InstanceType<typeof AllocReceiverDrawer>>();
  // 转账场景只读展示抽屉
  const transferSceneRef = ref<InstanceType<typeof DouyinTransferSceneConfig>>();
  // 转账发起应用配置抽屉
  const transferAppRef = ref<InstanceType<typeof DouyinTransferAppConfig>>();

  /** 功能卡片配置（按组分组的卡片布局） */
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
      terminal: true,
      cards: [],
    },
  ]);

  /** 获取组主题颜色（底条） */
  function getGroupColorClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-blue-500',
      green: 'bg-emerald-500',
      purple: 'bg-purple-500',
      gray: 'bg-gray-500',
    };
    return map[color] || 'bg-gray-500';
  }

  /** 获取图标背景颜色 */
  function getIconBgClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-primary/10 text-primary',
      green: 'bg-success/10 text-success',
      purple: 'bg-purple-500/10 text-purple-500',
    };
    return map[color] || 'bg-muted text-muted-foreground';
  }

  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
  }

  function handleCardClick(card: { key: string }) {
    if (card.key === 'basicInfo') {
      basicInfoRef.value?.open();
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
    }
    if (card.key === 'allocReceiver') {
      allocReceiverRef.value?.open(mchNo.value, channelMchNo.value, channelMerchant.value.product || 'douyin_pay');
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

    <DouyinDirectChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <AllocReceiverDrawer ref="allocReceiverRef" />

    <DouyinDirectKeyConfigEdit ref="keyConfigRef" :channel-mch-no="channelMchNo" />

    <DouyinTransferSceneConfig ref="transferSceneRef" />

    <DouyinTransferAppConfig ref="transferAppRef" />

    <DyChannelAppCapability ref="capabilityRef" />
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
