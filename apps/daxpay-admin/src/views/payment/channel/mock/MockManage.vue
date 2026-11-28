<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { MockCredentialResult } from '#/api/payment/channel/mock/credential.api';

  import { computed, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { CredentialStatusTag } from '@daxpay/ui-biz/components/credential-status-tag';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { MockCredentialApi } from '#/api/payment/channel/mock/credential.api';
  import { MockIsvInfoApi, type MockIsvInfoResult } from '#/api/payment/channel/mock/isv-info.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { ProductEnum } from '#/enums/payment';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  import MockCredentialConfig from './config/MockCredentialConfig.vue';

  /**
   * 模拟通道产品工作台(mock_pay 直连 / mock_isv 服务商共用单工作台)
   *
   * 模拟通道取消多服务商模式, 收敛为「全局唯一模拟服务商 + 单份全局接入密钥」:
   * 接入配置组维护通道级全局网关签名密钥; 商户管理组提供通道商户入口,
   * mock_isv 额外提供服务商支付开关(仅拦新支付, 退款/关单/查询/回调不受影响)。
   * 产品启停统一由产品详情页头部开关控制, 本工作台不重复提供。
   */
  defineOptions({ name: 'MockManage' });

  // 全局通道商户列表菜单路径(通道商户磁贴跳转)
  const CHANNEL_MERCHANT_LIST_PATH = '/payment/global/channel-merchants';

  const route = useRoute();
  const router = useRouter();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 查看权限(接入密钥/通道商户入口)与管理权限(支付开关), 与通道商户菜单权限口径一致
  const canView = computed(() => hasPermission(PermCodes.Channel.Merchant.VIEW));
  const canManage = computed(() => hasPermission(PermCodes.Channel.Merchant.MANAGE));

  // 全局接入密钥抽屉(通道级网关签名密钥)
  const credentialRef = ref<InstanceType<typeof MockCredentialConfig> | null>(null);
  // 当前环境(由分发页传入; 模拟通道恒为沙箱语义, 仅保持统一 init 签名)
  const sandbox = ref(false);
  // 产品编码(由产品详情页 query 带入, mock_pay / mock_isv 共用本工作台)
  const product = computed(() => (route.query.product as string) || '');
  // 是否服务商形态(mock_isv): 多展示全局服务商编号与支付开关
  const isIsv = computed(() => product.value === ProductEnum.MOCK_ISV);
  // 全局唯一模拟服务商(仅 mock_isv 加载)
  const isvInfo = ref<MockIsvInfoResult | null>(null);
  // 通道级全局接入密钥查询结果(接入密钥磁贴状态标签用; null=未加载/加载失败/无权查看)
  const credentialInfo = ref<MockCredentialResult | null>(null);

  // 工作台磁贴: 通用磁贴 + 接入密钥配置状态角标
  interface MockWorkbenchTile extends WorkbenchTile {
    /** 配置状态(右上角状态标签; undefined 不渲染) */
    configured?: boolean;
    /** 待配置时 tooltip 列出的缺失项 */
    missing?: string[];
  }

  // 工作台磁贴分组: 通用分组 + 自定义磁贴类型
  interface MockWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: MockWorkbenchTile[];
  }

  /** 接入密钥配置状态(两密钥均非空即已配置; 未加载时 undefined, 标签不渲染) */
  const credentialConfigured = computed(() => credentialInfo.value?.configured ?? undefined);

  /** 接入密钥缺失明细(后端脱敏回显为空即未配置, 待配置 tooltip 用) */
  const credentialMissing = computed(() => {
    const missing: string[] = [];
    if (!credentialInfo.value) {
      return missing;
    }
    if (!credentialInfo.value.merchantPrivateKey) {
      // 商户私钥
      missing.push($t('payment.channel.mock.credential.merchantPrivateKey'));
    }
    if (!credentialInfo.value.platformPublicKey) {
      // 平台公钥
      missing.push($t('payment.channel.mock.credential.platformPublicKey'));
    }
    return missing;
  });

  /** 接入密钥磁贴描述(服务商形态追加只读的全局服务商编号) */
  const credentialDescription = computed(() => {
    const base = $t('payment.channel.mock.workbench.cardCredentialDesc');
    if (!isIsv.value || !isvInfo.value?.isvNo) {
      return base;
    }
    return `${base} · ${$t('payment.channel.mock.workbench.isvNoLabel')}: ${isvInfo.value.isvNo}`;
  });

  /** 支付开关磁贴描述(带上当前启停状态, 未加载完成时只展示说明) */
  const paySwitchDescription = computed(() => {
    const base = $t('payment.channel.mock.workbench.cardPaySwitchDesc');
    if (!isvInfo.value) {
      return base;
    }
    const status = isvInfo.value.payEnable
      ? $t('payment.channel.mock.workbench.payEnableOn')
      : $t('payment.channel.mock.workbench.payEnableOff');
    return `${status} · ${base}`;
  });

  /** 功能磁贴分组(接入配置 + 商户管理; 支付开关仅服务商形态且需管理权限) */
  const functionCards = computed<MockWorkbenchGroup[]>(() => {
    const groups: MockWorkbenchGroup[] = [
      {
        // 国际化: 接入配置
        group: $t('payment.channel.mock.workbench.groupAccess'),
        color: 'blue',
        cards: [
          {
            key: 'credential',
            // 国际化: 接入密钥
            title: $t('payment.channel.mock.workbench.cardCredential'),
            icon: 'ant-design:key-outlined',
            description: credentialDescription.value,
            // 右上角配置状态标签(已配置/待配置)
            configured: credentialConfigured.value,
            missing: credentialMissing.value,
          },
        ],
      },
      {
        // 国际化: 商户管理
        group: $t('payment.channel.mock.workbench.groupManage'),
        color: 'green',
        cards: [
          {
            key: 'channelMerchant',
            // 国际化: 通道商户管理
            title: $t('payment.channel.mock.workbench.cardChannelMerchant'),
            icon: 'ant-design:shop-outlined',
            description: $t('payment.channel.mock.workbench.cardChannelMerchantDesc'),
          },
          ...(isIsv.value
            ? [
                {
                  key: 'paySwitch',
                  // 国际化: 支付开关
                  title: $t('payment.channel.mock.workbench.cardPaySwitch'),
                  icon: 'ant-design:poweroff-outlined',
                  description: paySwitchDescription.value,
                },
              ]
            : []),
        ],
      },
    ];
    // 权限门控: 查看权限控制接入密钥与通道商户入口, 管理权限控制支付开关
    groups.forEach((group) => {
      group.cards = group.cards.filter((card) => (card.key === 'paySwitch' ? canManage.value : canView.value));
    });
    return groups.filter((group) => group.cards.length > 0);
  });

  /** 磁贴角标数据(按卡片 key 索引, 供磁贴 #badge 插槽使用; 仅带配置状态的磁贴入表) */
  const badgeByKey = computed(() => {
    const map: Record<string, MockWorkbenchTile> = {};
    functionCards.value.forEach((group) => {
      group.cards.forEach((card) => {
        if (card.configured !== undefined) {
          map[card.key] = card;
        }
      });
    });
    return map;
  });

  /** 全部磁贴(网格只回传 key, 这里按 key 反查磁贴配置) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 初始化(由分发页调用; 加载接入密钥配置状态, 服务商形态另加载全局服务商状态) */
  function init(isSandbox: boolean) {
    sandbox.value = isSandbox;
    loadCredentialStatus();
    if (isIsv.value) {
      loadCurrent();
    }
  }

  /** 加载通道级全局接入密钥配置状态(与接入密钥抽屉同一查询; 无查看权限时跳过, 磁贴本身也不展示) */
  function loadCredentialStatus() {
    if (!canView.value) {
      return;
    }
    MockCredentialApi.getMockCredential()
      .then(({ data }) => {
        credentialInfo.value = data ?? null;
      })
      .catch(() => {
        // 状态标签为辅助信息, 拉取失败不展示标签, 不影响磁贴入口
        credentialInfo.value = null;
      });
  }

  /** 加载全局唯一模拟服务商(编号/名称/启停状态) */
  function loadCurrent() {
    MockIsvInfoApi.current().then(({ data }) => {
      isvInfo.value = data ?? null;
    });
  }

  /** 磁贴点击分发(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'credential') {
      credentialRef.value?.show();
      return;
    }
    if (card.key === 'channelMerchant') {
      router.push({ path: CHANNEL_MERCHANT_LIST_PATH });
      return;
    }
    if (card.key === 'paySwitch') {
      handlePaySwitch();
    }
  }

  /** 切换服务商支付开关(二次确认; 仅拦新支付, 退款/关单/查询/回调不受影响) */
  function handlePaySwitch() {
    const payEnable = !isvInfo.value?.payEnable;
    confirm({
      title: payEnable
        ? $t('payment.channel.mock.workbench.confirmPayEnableTitle')
        : $t('payment.channel.mock.workbench.confirmPayDisableTitle'),
      content: payEnable
        ? $t('payment.channel.mock.workbench.confirmPayEnableContent')
        : $t('payment.channel.mock.workbench.confirmPayDisableContent'),
      onOk: () => {
        return MockIsvInfoApi.switchPay(payEnable).then(() => {
          if (isvInfo.value) {
            isvInfo.value.payEnable = payEnable;
          }
          message.success($t('payment.channel.mock.workbench.switchSuccess'));
        });
      },
    });
  }

  defineExpose({ init });
</script>

<template>
  <div class="py-4">
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
      <!-- 右上角配置状态标签(仅带配置状态的磁贴, 未加载时不渲染) -->
      <template #badge="{ card }">
        <CredentialStatusTag
          compact
          :configured="badgeByKey[card.key]?.configured"
          :missing="badgeByKey[card.key]?.missing"
        />
      </template>
    </WorkbenchTileGrid>
    <!-- 全局接入密钥抽屉(保存成功后刷新磁贴配置状态) -->
    <MockCredentialConfig
      ref="credentialRef"
      :owner-editable="isIsv"
      :owner-no="isvInfo?.isvNo"
      @owner-saved="loadCurrent"
      @saved="loadCredentialStatus"
    />
  </div>
</template>
