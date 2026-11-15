<script lang="ts" setup>
  import type { YeepayDirectKeyConfig } from '#/api/payment/channel/yeepay/channel-merchant.api';
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { YeepayChannelMerchantApi } from '#/api/payment/channel/yeepay/channel-merchant.api';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/global/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';

  import YeepayKeyConfigEdit from '../../config/YeepayKeyConfigEdit.vue';

  defineOptions({ name: 'YeepayMchManage' });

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

  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  /** 易宝通道商户配置(商户号/服务商商编, 基本信息抽屉展示) */
  const channelConfig = ref<YeepayDirectKeyConfig>({});
  const basicInfoRef = ref<InstanceType<typeof CommonChannelMerchantBasicInfo>>();
  const keyConfigRef = ref<InstanceType<typeof YeepayKeyConfigEdit>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();

  /** 通道专属字段(基本信息抽屉展示) */
  const extraFields = computed(() => [
    {
      label: $t('payment.channel.yeepay.merchantNo'),
      value: channelConfig.value.merchantNo || '-',
    },
    {
      label: $t('payment.channel.yeepay.yopIsvNo'),
      value: channelConfig.value.yopIsvNo || '-',
    },
  ]);

  /**
   * 功能卡片配置
   * 易宝直连模式, 密钥按通道商户维度配置(应用 AppKey/商户私钥/平台公钥), 环境跟随通道商户固化
   */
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
          title: $t('payment.channel.yeepay.cardDirectKeyConfig'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.yeepay.cardDirectKeyConfigDesc'),
          // 密钥配置判定字段码全集
          checkFields: ['mchNo', 'apiKey', 'privateKey'],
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
      terminal: true,
      cards: [],
    },
  ]);

  function getGroupColorClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-blue-500',
      green: 'bg-emerald-500',
      gray: 'bg-gray-500',
    };
    return map[color] || 'bg-gray-500';
  }

  function getIconBgClass(color: string) {
    const map: Record<string, string> = {
      blue: 'bg-primary/10 text-primary',
      green: 'bg-success/10 text-success',
    };
    return map[color] || 'bg-muted text-muted-foreground';
  }

  /** 初始化(由 DetailDispatch 调用) */
  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
  }

  function handleCardClick(card: { key: string }) {
    if (card.key === 'basicInfo') {
      // 先加载易宝专属配置(商户号/服务商商编), 再打开基本信息抽屉
      YeepayChannelMerchantApi.findKeyConfig(channelMchNo.value, channelMerchant.value.sandbox ?? false).then(
        ({ data }) => {
          channelConfig.value = data || {};
          basicInfoRef.value?.open();
        },
      );
      return;
    }
    if (card.key === 'editMerchantName') {
      editNameRef.value?.open();
      return;
    }
    if (card.key === 'keyConfig') {
      // 密钥配置为通道商户维度, 环境跟随通道商户固化标识(禁止在密钥页切换)
      keyConfigRef.value?.init(
        channelMchNo.value,
        channelMerchant.value.sandbox ?? false,
        channelMerchant.value.product || 'yee_pay',
      );
    }
  }

  defineExpose({ init });
</script>

<template>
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
            v-if="card.checkFields && channelMerchant.configured !== undefined && channelMerchant.configured !== null"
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
              <div class="line-clamp-1 text-xs leading-relaxed text-muted-foreground">{{ card.description }}</div>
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

    <CommonChannelMerchantBasicInfo
      ref="basicInfoRef"
      :channel-mch-no="channelMchNo"
      :channel-merchant="channelMerchant"
      :extra-fields="extraFields"
    />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <YeepayKeyConfigEdit ref="keyConfigRef" />
  </div>
</template>

<style scoped>
  .isv-card {
    max-height: 200px;
  }
</style>
