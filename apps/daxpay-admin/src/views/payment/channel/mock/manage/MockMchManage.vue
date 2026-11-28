<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { MockDirectCredentialResult } from '#/api/payment/channel/mock/direct-credential.api';
  import type { ChannelMerchantResult } from '#/api/payment/global/channel-merchant/channel-merchant.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { MockDirectCredentialApi } from '#/api/payment/channel/mock/direct-credential.api';
  import { ChannelTerminalApi } from '#/api/payment/device/terminal.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { ProductEnum } from '#/enums/payment';
  import { usePermission } from '#/hooks/usePermission';
  import ChannelTerminalPanel from '#/views/payment/device/terminal/channel/ChannelTerminalPanel.vue';
  import AllocReceiverDrawer from '#/views/payment/global/channel-merchant/detail/AllocReceiverDrawer.vue';
  import ChannelMerchantNameEditModal from '#/views/payment/global/channel-merchant/detail/ChannelMerchantNameEditModal.vue';
  import CredentialStatusTag from '#/views/payment/shared/CredentialStatusTag.vue';

  import MockMchAccessConfig from '../config/MockMchAccessConfig.vue';
  import MockMchBasicInfo from './MockMchBasicInfo.vue';

  /**
   * Mock 模拟通道商户管理工作台(mock_pay 直连 / mock_isv 服务商双产品共用)
   *
   * mock 通道零资料: 保留基本信息查看与修改名称;
   * 直连形态(mock_pay)额外提供商户级「对接配置」磁贴(每商户一套拟真密钥,
   * 未配置时无法发起交易); 交易配置组提供分账接收方与终端台账两项通道侧业务能力。
   * 不挂费率(open 无费率域)与应用管理(mock 无微信应用域)。
   */
  defineOptions({ name: 'MockMchManage' });

  const emit = defineEmits<{
    (e: 'success'): void;
  }>();

  const { hasPermission } = usePermission();

  const router = useRouter();

  const mchNo = ref('');
  const channelMchNo = ref('');
  const channelMerchant = ref<ChannelMerchantResult>({});
  const basicInfoRef = ref<InstanceType<typeof MockMchBasicInfo>>();
  const editNameRef = ref<InstanceType<typeof ChannelMerchantNameEditModal>>();
  // 商户级对接配置查询结果(find 的 configured 驱动磁贴状态标签; null=未加载/无权查看/加载失败)
  const credentialInfo = ref<MockDirectCredentialResult | null>(null);
  const credentialDrawerRef = ref<InstanceType<typeof MockMchAccessConfig>>();
  // 终端台账抽屉(通道侧终端登记/报备/注销)
  const terminalListRef = ref<InstanceType<typeof ChannelTerminalPanel>>();
  // 终端管理磁贴数量(加载成功后数字含 0, 加载失败保持缺省不展示)
  const terminalCount = ref<number>();
  // 分账接收方抽屉(通道侧绑定档案)
  const allocReceiverRef = ref<InstanceType<typeof AllocReceiverDrawer>>();

  /** 是否直连形态(mock_pay): 展示商户级「对接配置」卡(端点复用通道商户 channel:merchant 码) */
  const isDirectProduct = computed(() => channelMerchant.value.product === ProductEnum.MOCK_PAY);
  // 对接配置状态查询(view 即可, 磁贴状态标签用)
  const canCredential = computed(() => hasPermission(PermCodes.Channel.Merchant.VIEW));
  // 对接配置含密钥保存入口, 写操作按 manage 门控(仅 VIEW 用户不显示磁贴)
  const canManageCredential = computed(() => hasPermission(PermCodes.Channel.Merchant.MANAGE));

  /** 通道商户工作台磁贴: 通用磁贴 + 对接配置状态标签字段 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 配置状态(右上角状态标签; undefined 不渲染) */
    configured?: boolean;
    /** 待配置时 tooltip 列出的缺失项 */
    missing?: string[];
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  /** 对接配置状态(商户私钥与平台公钥均非空即已配置; 未加载时 undefined, 标签不渲染) */
  const credentialConfigured = computed(() => credentialInfo.value?.configured ?? undefined);

  /** 对接配置缺失明细(脱敏回显为空即未配置, 待配置 tooltip 用) */
  const credentialMissing = computed(() => {
    const missing: string[] = [];
    if (!credentialInfo.value) {
      return missing;
    }
    if (!credentialInfo.value.merchantPrivateKeyMasked) {
      // 商户私钥
      missing.push($t('payment.channel.mock.credential.merchantPrivateKey'));
    }
    if (!credentialInfo.value.platformPublicKeyMasked) {
      // 平台公钥
      missing.push($t('payment.channel.mock.credential.platformPublicKey'));
    }
    return missing;
  });

  /** 功能磁贴分组(基础管理 + 交易配置) */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      // 国际化: 基础管理
      group: $t('payment.channel.mock.manage.groupBasic'),
      color: 'blue',
      cards: [
        {
          key: 'basicInfo',
          // 国际化: 基本信息
          title: $t('payment.channel.mock.manage.cardBasicInfo'),
          icon: 'ant-design:info-circle-outlined',
          description: $t('payment.channel.mock.manage.cardBasicInfoDesc'),
        },
        {
          key: 'editMerchantName',
          // 国际化: 修改通道商户名称
          title: $t('payment.channel.mock.manage.cardEditName'),
          icon: 'ant-design:edit-outlined',
          description: $t('payment.channel.mock.manage.cardEditNameDesc'),
        },
        ...(canManageCredential.value && isDirectProduct.value
          ? [
              {
                key: 'credential',
                // 国际化: 对接配置
                title: $t('payment.channel.mock.manage.cardCredential'),
                icon: 'ant-design:api-outlined',
                description: $t('payment.channel.mock.manage.cardCredentialDesc'),
                // 右上角配置状态标签(已配置/待配置)
                configured: credentialConfigured.value,
                missing: credentialMissing.value,
              },
            ]
          : []),
      ],
    },
    {
      // 国际化: 交易配置
      group: $t('payment.channel.mock.manage.groupTrade'),
      color: 'purple',
      cards: [
        {
          key: 'allocReceiver',
          // 国际化: 分账接收方
          title: $t('payment.channel.allocReceiver.cardTitle'),
          icon: 'ant-design:group-outlined',
          description: $t('payment.channel.allocReceiver.cardDesc'),
        },
        {
          // 国际化: 分账组
          key: 'allocGroup',
          title: $t('payment.order.alloc.groupTileTitle'),
          icon: 'ant-design:partition-outlined',
          description: $t('payment.order.alloc.groupTileDesc'),
        },
        {
          key: 'channelTerminal',
          // 国际化: 终端管理
          title: $t('payment.channel.mock.manage.cardTerminal'),
          icon: 'lucide:monitor-smartphone',
          description: $t('payment.channel.mock.manage.cardTerminalDesc'),
          // 终端数量角标(0 常显)
          count: terminalCount.value,
          // 数量单位
          countUnit: $t('payment.merchant.channelMerchant.countUnitTerminal'),
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 对接配置状态标签数据(按卡片 key 索引, 供磁贴 #badge 插槽使用) */
  const badgeByKey = computed(() => {
    const map: Record<string, undefined | { configured: boolean; missing: string[] }> = {};
    allTiles.value.forEach((card) => {
      if (card.configured === undefined) {
        return;
      }
      map[card.key] = { configured: card.configured, missing: card.missing ?? [] };
    });
    return map;
  });

  /** 初始化(由详情分发组件在通道商户加载完成后调用) */
  function init(no: string, channelNo: string, merchant: ChannelMerchantResult) {
    mchNo.value = no;
    channelMchNo.value = channelNo;
    channelMerchant.value = merchant;
    loadCredentialStatus();
    // 切换通道商户时先清空终端数量, 避免展示上一个商户的数量
    terminalCount.value = undefined;
    loadTerminalCount();
  }

  /** 加载终端管理磁贴的终端数量(分页只取总数, 加载失败保持 undefined 不展示) */
  function loadTerminalCount() {
    if (!channelMchNo.value) {
      return;
    }
    ChannelTerminalApi.page({ channelMchNo: channelMchNo.value, current: 1, size: 1 })
      .then(({ data }) => {
        terminalCount.value = Number(data?.total ?? 0);
      })
      .catch(() => {
        // 数量为辅助信息, 拉取失败保持缺省不展示
      });
  }

  /** 磁贴点击 */
  function handleCardSelect(key: string) {
    if (key === 'basicInfo') {
      basicInfoRef.value?.open();
      return;
    }
    if (key === 'editMerchantName') {
      editNameRef.value?.open();
      return;
    }
    if (key === 'credential') {
      credentialDrawerRef.value?.show(channelMchNo.value);
      return;
    }
    if (key === 'allocReceiver') {
      allocReceiverRef.value?.open(mchNo.value, channelMchNo.value, channelMerchant.value.product || '');
      return;
    }
    if (key === 'allocGroup') {
      // 跳分账组页并按当前通道商户锁定作用域
      router.push({ path: '/alloc/group', query: { channelMchNo: channelMchNo.value } });
      return;
    }
    if (key === 'channelTerminal') {
      terminalListRef.value?.open();
    }
  }

  /** 加载商户级对接配置状态(磁贴状态标签用; 无查看权限或编号未就绪时跳过) */
  function loadCredentialStatus() {
    if (!canCredential.value || !channelMchNo.value) {
      return;
    }
    MockDirectCredentialApi.findMockDirectCredential(channelMchNo.value)
      .then(({ data }) => {
        credentialInfo.value = data ?? null;
      })
      .catch(() => {
        credentialInfo.value = null;
      });
  }

  defineExpose({ init });
</script>

<template>
  <div>
    <!-- 功能分组磁贴: 统一走工作台磁贴网格(组标题/卡片几何与其它工作台一致) -->
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
      <!-- 右上角配置状态标签(仅带配置状态的磁贴, 未加载时不渲染; 宽度封顶避开中央图标) -->
      <template #badge="{ card }">
        <CredentialStatusTag
          compact
          :configured="badgeByKey[card.key]?.configured"
          :missing="badgeByKey[card.key]?.missing ?? []"
        />
      </template>
    </WorkbenchTileGrid>

    <!-- 基本信息抽屉 -->
    <MockMchBasicInfo ref="basicInfoRef" :channel-mch-no="channelMchNo" :channel-merchant="channelMerchant" />

    <ChannelMerchantNameEditModal ref="editNameRef" :channel-merchant="channelMerchant" @success="emit('success')" />

    <!-- 对接配置抽屉(商户级拟真密钥, 保存成功后刷新磁贴状态) -->
    <MockMchAccessConfig ref="credentialDrawerRef" @saved="loadCredentialStatus" />

    <!-- 分账接收方抽屉(通道侧绑定档案) -->
    <AllocReceiverDrawer ref="allocReceiverRef" />

    <!-- 终端台账抽屉(通道侧终端登记/绑定/注销) -->
    <ChannelTerminalPanel ref="terminalListRef" :mch-no="mchNo" :channel-mch-no="channelMchNo" />
  </div>
</template>
