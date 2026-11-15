<script lang="ts" setup>
  import type { HmpayIsvChannelMerchant } from '#/api/payment/channel/hmpay/channel-merchant.api';
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { HmpayChannelMerchantApi } from '#/api/payment/channel/hmpay/channel-merchant.api';
  import HmpayMchConfigEdit from '#/views/payment/channel/hmpay/config/HmpayMchConfigEdit.vue';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/global/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';
  import ConfigStatusBadge from '#/views/payment/shared/ConfigStatusBadge.vue';
  import WxChannelAppCapability from '#/views/payment/wx/channel/WxChannelAppCapability.vue';

  defineOptions({ name: 'HmpayMchManage' });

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
  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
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

  function handleCardClick(card: { key: string }) {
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

    <HmpayMchConfigEdit ref="mchConfigRef" :channel-mch-no="channelMchNo" @ok="handleMchConfigOk" />

    <WxChannelAppCapability ref="capabilityRef" @ok="emit('success')" />
  </div>
</template>

<style scoped>
  .isv-card {
    max-height: 200px;
  }
</style>
