<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { createDirectChannelApi } from '#/api/payment/channel/common/direct-channel.api';
  import { ProductEnum } from '#/enums/payment';
  import { getDirectChannelSchema } from '#/views/payment/channel/common/directChannelSchema';
  import GenericDirectKeyConfigEdit from '#/views/payment/channel/common/GenericDirectKeyConfigEdit.vue';
  import TerminalManageCard from '#/views/payment/device/terminal/channel/TerminalManageCard.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CommonChannelMerchantBasicInfo from '#/views/payment/global/channel-merchant/detail/CommonChannelMerchantBasicInfo.vue';
  import { channelConfigBadgeMap } from '#/views/payment/shared/channel-config-badge';

  /**
   * 首信易通道商户工作台(yizhifubj_pay)
   *
   * 首信易为直连通道: 商户号与合作方编号/报备流水号、商户证书与密码、平台证书均在通道商户维度维护,
   * 字段与接口由 directChannelSchema 统一声明, 本页只做磁贴组装;
   * 终端台账: 产品策略 isTerminal=true, 组末尾挂终端台账卡。
   */
  defineOptions({ name: 'YizhifubjDirectMchManage' });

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

  // 本产品编码与建档 schema(身份/密钥字段声明)
  const product = ProductEnum.YIZHIFU_PAY;
  const schema = getDirectChannelSchema(product);

  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  // 通道身份字段(基本信息抽屉展示; 打开时按通道商户号回读密钥行)
  const extraFields = ref<{ label: string; value: string }[]>([]);
  const basicInfoRef = ref<InstanceType<typeof CommonChannelMerchantBasicInfo>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  const keyConfigRef = ref<InstanceType<typeof GenericDirectKeyConfigEdit>>();

  /** 密钥卡判定字段集(与后端检查器 missingFields 对齐) */
  const keyCheckFields = schema?.keyFields.map((field) => field.field) ?? [];

  /** 功能卡片配置(基础管理: 基本信息/密钥/改名; 终端台账: 组末尾挂终端卡) */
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
          title: $t('payment.constant.product.productConsole.cardKeyConfig'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.constant.product.productConsole.cardKeyConfigDesc'),
          checkFields: keyCheckFields,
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
      // 终端台账分组(通道侧终端登记/手动调整/绑定维护): 组内无普通磁贴, 末尾由 #extra 插槽挂终端台账卡
      group: $t('payment.merchant.channelMerchant.groupTerminal'),
      color: 'gray',
      extra: true,
      cards: [],
    },
  ]);

  /** 配置角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => channelConfigBadgeMap(channelMerchant.value, functionCards.value));

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用字段) */
  const allTiles = computed(() => functionCards.value.flatMap((group) => group.cards));

  /** 初始化(由通道商户详情分发页调用) */
  function init(no: string, mchChannelNo: string, summary: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = mchChannelNo;
    channelMerchant.value = summary;
    extraFields.value = [];
  }

  /** 打开基本信息抽屉: 先回读密钥行取身份字段值, 再渲染 */
  function openBasicInfo() {
    if (!schema) {
      basicInfoRef.value?.open();
      return;
    }
    const api = createDirectChannelApi(schema.channel, schema.apiUrls);
    api
      .findKeyConfig({
        channelMchNo: channelMchNo.value,
        ...(schema.sandboxScoped === false ? {} : { sandbox: channelMerchant.value.sandbox === true }),
      })
      .then(({ data }) => {
        extraFields.value = schema.identityFields.map((field) => ({
          label: $t(field.labelKey),
          value: String(data?.[field.field] ?? '-'),
        }));
      })
      .catch(() => {
        extraFields.value = [];
      })
      .finally(() => basicInfoRef.value?.open());
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((item) => item.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'basicInfo') {
      openBasicInfo();
      return;
    }
    if (card.key === 'keyConfig') {
      keyConfigRef.value?.open(channelMchNo.value);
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
    <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
      <!-- 卡片配置完整性角标: 行级 missingFields 与卡片字段集求交集 -->
      <template #badge="{ card }">
        <CredentialStatusTag
          v-if="badgeByKey[card.key]?.configured === false"
          compact
          :configured="badgeByKey[card.key]?.configured"
          :missing-fields="badgeByKey[card.key]?.missing ?? []"
        />
      </template>
      <!-- 终端台账卡: 挂在「终端台账」分组末尾 -->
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

    <GenericDirectKeyConfigEdit
      ref="keyConfigRef"
      :product="product"
      :channel="schema?.channel"
      @saved="emit('success')"
    />
  </div>
</template>
