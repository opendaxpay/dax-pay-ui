<script lang="ts" setup>
  import type { TileColor, WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { MchDashboardMerchantCountResult } from '#/api/payment/dashboard/merchant-dashboard.api';

  import { computed, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { IconifyIcon } from '@vben/icons';
  import { $t } from '@vben/locales';

  import { PageTitleBar } from '@daxpay/ui-biz/components/page-title-bar';
  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { DashboardMerchantApi } from '#/api/payment/dashboard/merchant-dashboard.api';

  defineOptions({ name: 'DashboardFunctions' });

  /**
   * 功能导航(商户端)
   *
   * 分组磁贴卡片墙, 点击卡片直达对应菜单页(路由 name 即菜单 path, 不带 query);
   * 卡片按当前用户菜单下发情况过滤(router.hasRoute), 未下发的页面不出卡, 空分组不渲染;
   * 数量角标取自聚合接口, 请求失败仅缺省数字, 不影响卡片与跳转。
   * 分两级展示: 配置与接入三组直出, 交易/日志/调试/插件四组收进「更多功能」默认折叠。
   */

  /** 数字角标字段(排除摘要列表字段) */
  type CountField = Exclude<keyof MchDashboardMerchantCountResult, 'channelMerchantUnconfiguredList'>;

  /** 功能卡片配置 */
  interface FunctionCard {
    /** 数字角标字段(未配置则不显示数字) */
    countKey?: CountField;
    /** 卡片描述 i18n key */
    descKey: string;
    /** 卡片图标(与菜单种子保持一致) */
    icon: string;
    /** 目标菜单路径(路由 name 与菜单 path 一致) */
    path: string;
    /** 卡片标题 i18n key(直接复用菜单标题) */
    titleKey: string;
    /** 数量单位 i18n key */
    unitKey?: string;
  }

  /** 功能分组配置 */
  interface FunctionGroup {
    cards: FunctionCard[];
    color: TileColor;
    /** 分组标题 i18n key */
    groupKey: string;
    /** 归入「更多功能」折叠区(交易/日志/调试/插件, 不占首屏) */
    more?: boolean;
  }

  const UNIT_PIECE = 'dashboard.functions.unitPiece';
  const UNIT_COPY = 'dashboard.functions.unitCopy';
  const UNIT_SHEET = 'dashboard.functions.unitSheet';
  const UNIT_DEVICE = 'dashboard.functions.unitDevice';

  /** 分组与卡片配置(按 open 商户端菜单裁剪, 不存在的菜单由 hasRoute 自动过滤) */
  const FUNCTION_GROUPS: FunctionGroup[] = [
    {
      groupKey: 'menu.mch.group.basic',
      color: 'blue',
      cards: [
        {
          path: '/mch/info',
          icon: 'lucide:badge-info',
          titleKey: 'menu.payment.merchant.profile',
          descKey: 'dashboard.functions.cardMchInfoDesc',
        },
        {
          path: '/mch/user',
          icon: 'lucide:users',
          titleKey: 'menu.payment.merchant.user',
          descKey: 'dashboard.functions.cardUserDesc',
          countKey: 'merchantUserCount',
          unitKey: UNIT_PIECE,
        },
        {
          path: '/mch/store',
          icon: 'lucide:store',
          titleKey: 'menu.payment.merchant.store',
          descKey: 'dashboard.functions.cardStoreDesc',
          countKey: 'storeCount',
          unitKey: UNIT_PIECE,
        },
      ],
    },
    {
      groupKey: 'dashboard.functions.groupPayment',
      color: 'green',
      cards: [
        {
          path: '/mch/channel-merchant',
          icon: 'lucide:store',
          titleKey: 'menu.payment.merchant.channelMerchant',
          descKey: 'dashboard.functions.cardChannelMerchantDesc',
          countKey: 'channelMerchantCount',
          unitKey: UNIT_PIECE,
        },
        {
          path: '/mch/app',
          icon: 'lucide:app-window',
          titleKey: 'menu.payment.merchant.app',
          descKey: 'dashboard.functions.cardAppDesc',
          countKey: 'appCount',
          unitKey: UNIT_PIECE,
        },
        {
          path: '/mch/wx-app',
          icon: 'lucide:message-circle',
          titleKey: 'menu.payment.wx.mchApp',
          descKey: 'dashboard.functions.cardWxAppDesc',
          countKey: 'wxAppCount',
          unitKey: UNIT_PIECE,
        },
        {
          path: '/mch/douyin-app',
          icon: 'lucide:music-2',
          titleKey: 'menu.payment.douyin.mchApp',
          descKey: 'dashboard.functions.cardDyAppDesc',
          countKey: 'dyAppCount',
          unitKey: UNIT_PIECE,
        },
        {
          path: '/mch/credential',
          icon: 'lucide:key',
          titleKey: 'menu.payment.merchant.credential',
          descKey: 'dashboard.functions.cardCredentialDesc',
        },
        {
          path: '/mch/wx-verify',
          icon: 'lucide:shield-check',
          titleKey: 'menu.payment.merchant.wxVerify',
          descKey: 'dashboard.functions.cardWxVerifyDesc',
          countKey: 'wxVerifyCount',
          unitKey: UNIT_COPY,
        },
      ],
    },
    {
      groupKey: 'menu.device',
      color: 'orange',
      cards: [
        {
          path: '/mch/device/qrcode',
          icon: 'lucide:qr-code',
          titleKey: 'menu.payment.merchant.qrcode',
          descKey: 'dashboard.functions.cardQrcodeDesc',
          countKey: 'qrCodeCount',
          unitKey: UNIT_SHEET,
        },
        {
          path: '/mch/device/virtual',
          icon: 'lucide:speaker',
          titleKey: 'menu.device.virtual',
          descKey: 'dashboard.functions.cardVirtualDesc',
          countKey: 'virtualDeviceCount',
          unitKey: UNIT_DEVICE,
        },
        {
          path: '/mch/device/terminal',
          icon: 'lucide:monitor',
          titleKey: 'menu.payment.merchant.terminal',
          descKey: 'dashboard.functions.cardTerminalDesc',
          countKey: 'terminalCount',
          unitKey: UNIT_DEVICE,
        },
      ],
    },
    {
      groupKey: 'menu.trade',
      color: 'blue',
      more: true,
      cards: [
        {
          path: '/trade/pay-trade',
          icon: 'lucide:arrow-left-right',
          titleKey: 'menu.trade.payTrade',
          descKey: 'dashboard.functions.cardPayTradeDesc',
        },
        {
          path: '/trade/pay-order/normal',
          icon: 'lucide:file-text',
          titleKey: 'menu.trade.normalPay',
          descKey: 'dashboard.functions.cardNormalOrderDesc',
        },
        {
          path: '/trade/pay-order/gateway',
          icon: 'lucide:globe',
          titleKey: 'menu.trade.gatewayOrder',
          descKey: 'dashboard.functions.cardGatewayOrderDesc',
        },
        {
          path: '/trade/refund-order',
          icon: 'lucide:rotate-ccw',
          titleKey: 'menu.trade.refundOrder',
          descKey: 'dashboard.functions.cardRefundOrderDesc',
        },
        {
          path: '/trade/alloc-order',
          icon: 'lucide:split',
          titleKey: 'menu.trade.allocOrder',
          descKey: 'dashboard.functions.cardAllocOrderDesc',
        },
        {
          path: '/trade/abnormal-order',
          icon: 'lucide:triangle-alert',
          titleKey: 'menu.trade.abnormalOrder',
          descKey: 'dashboard.functions.cardAbnormalOrderDesc',
        },
        {
          path: '/trade/transfer/create',
          icon: 'lucide:plus-circle',
          titleKey: 'menu.trade.transfer.create',
          descKey: 'dashboard.functions.cardTransferCreateDesc',
        },
        {
          path: '/trade/transfer/trade',
          icon: 'lucide:list-ordered',
          titleKey: 'menu.trade.transfer.trade',
          descKey: 'dashboard.functions.cardTransferTradeDesc',
        },
        {
          path: '/trade/transfer/wechat',
          icon: 'lucide:message-circle',
          titleKey: 'menu.trade.transfer.wechat',
          descKey: 'dashboard.functions.cardTransferWechatDesc',
        },
        {
          path: '/trade/transfer/alipay',
          icon: 'lucide:credit-card',
          titleKey: 'menu.trade.transfer.alipay',
          descKey: 'dashboard.functions.cardTransferAlipayDesc',
        },
        {
          path: '/trade/transfer/douyin',
          icon: 'lucide:clapperboard',
          titleKey: 'menu.trade.transfer.douyin',
          descKey: 'dashboard.functions.cardTransferDouyinDesc',
        },
      ],
    },
    {
      groupKey: 'dashboard.functions.groupFundLog',
      color: 'gray',
      more: true,
      cards: [
        {
          path: '/trade/record/fund-flow',
          icon: 'lucide:coins',
          titleKey: 'menu.trade.fundFlow',
          descKey: 'dashboard.functions.cardFundFlowDesc',
        },
        {
          path: '/trade/unipay-log',
          icon: 'lucide:file-clock',
          titleKey: 'menu.trade.unipayLog',
          descKey: 'dashboard.functions.cardUnipayLogDesc',
        },
        {
          path: '/trade/record/mch-notice',
          icon: 'lucide:bell-ring',
          titleKey: 'menu.trade.mchNotice',
          descKey: 'dashboard.functions.cardMchNoticeDesc',
        },
        {
          path: '/trade/record/callback-record',
          icon: 'lucide:inbox',
          titleKey: 'menu.trade.callbackRecord',
          descKey: 'dashboard.functions.cardCallbackRecordDesc',
        },
        {
          path: '/log/login',
          icon: 'lucide:log-in',
          titleKey: 'menu.log.login',
          descKey: 'dashboard.functions.cardLoginLogDesc',
        },
        {
          path: '/log/operate',
          icon: 'lucide:activity',
          titleKey: 'menu.log.operate',
          descKey: 'dashboard.functions.cardOperateLogDesc',
        },
      ],
    },
    {
      groupKey: 'menu.develop',
      color: 'purple',
      more: true,
      cards: [
        {
          path: '/develop/trade',
          icon: 'lucide:credit-card',
          titleKey: 'menu.develop.trade',
          descKey: 'dashboard.functions.cardDevelopTradeDesc',
        },
        {
          path: '/develop/gateway',
          icon: 'lucide:globe',
          titleKey: 'menu.develop.gateway',
          descKey: 'dashboard.functions.cardDevelopGatewayDesc',
        },
        {
          path: '/develop/auth',
          icon: 'lucide:shield-check',
          titleKey: 'menu.develop.auth',
          descKey: 'dashboard.functions.cardDevelopAuthDesc',
        },
        {
          path: '/develop/sign',
          icon: 'lucide:pen-tool',
          titleKey: 'menu.develop.sign',
          descKey: 'dashboard.functions.cardDevelopSignDesc',
        },
      ],
    },
    {
      groupKey: 'menu.plugin',
      color: 'green',
      more: true,
      cards: [
        {
          path: '/plugin/easypay/order',
          icon: 'lucide:credit-card',
          titleKey: 'menu.plugin.easypay.order',
          descKey: 'dashboard.functions.cardEasypayOrderDesc',
        },
        {
          path: '/plugin/easypay/refund-order',
          icon: 'lucide:undo-2',
          titleKey: 'menu.plugin.easypay.refund',
          descKey: 'dashboard.functions.cardEasypayRefundDesc',
        },
      ],
    },
  ];

  const router = useRouter();

  /** 计数结果(接口未返回或失败时为空对象, 卡片不显示数字) */
  const counts = ref<MchDashboardMerchantCountResult>({});

  /** 「更多功能」折叠区展开状态(默认收起, 首屏只展示配置与接入三组) */
  const moreExpanded = ref(false);

  /** 通道商户待配置数量(计数未加载时按 0 处理) */
  const channelMerchantUnconfiguredCount = computed(() => counts.value.channelMerchantUnconfiguredCount ?? 0);

  /** 待配置通道商户名称(名称缺失回退通道商户号) */
  const channelMerchantUnconfiguredNames = computed(() =>
    (counts.value.channelMerchantUnconfiguredList ?? []).map((item) => item.channelMerchantName || item.channelMchNo),
  );

  /** 取卡片数字角标(字段缺省或非数字时不渲染) */
  function countOf(card: FunctionCard): number | undefined {
    if (!card.countKey) {
      return undefined;
    }
    const value = counts.value[card.countKey];
    return typeof value === 'number' ? value : undefined;
  }

  /** 静态卡片拼装为磁贴 */
  function toTile(card: FunctionCard): WorkbenchTile {
    return {
      count: countOf(card),
      countUnit: card.unitKey ? $t(card.unitKey) : undefined,
      description: $t(card.descKey),
      icon: card.icon,
      key: card.path,
      title: $t(card.titleKey),
    };
  }

  /** 组装指定层级的分组磁贴: 按菜单下发过滤卡片, 整组无卡时该分组不渲染 */
  function buildTileGroups(more: boolean): WorkbenchTileGroup[] {
    return FUNCTION_GROUPS.filter((group) => Boolean(group.more) === more)
      .map((group) => ({
        cards: group.cards.filter((card) => router.hasRoute(card.path)).map((card) => toTile(card)),
        color: group.color,
        group: $t(group.groupKey),
      }))
      .filter((group) => group.cards.length > 0);
  }

  /** 核心分组(基础/支付与接入/收银与设备): 默认直出 */
  const coreGroups = computed<WorkbenchTileGroup[]>(() => buildTileGroups(false));

  /** 更多功能分组(交易/资金与日志/开发调试/扩展插件): 默认折叠 */
  const moreGroups = computed<WorkbenchTileGroup[]>(() => buildTileGroups(true));

  /** 更多功能区的卡片总数(为 0 时不渲染展开按钮) */
  const moreCardCount = computed(() => moreGroups.value.reduce((sum, group) => sum + group.cards.length, 0));

  /** 更多功能区是否可见: 手动展开, 或当前角色没有任何核心卡时强制可见(避免整页空态) */
  const moreVisible = computed(() => moreExpanded.value || coreGroups.value.length === 0);

  /** 加载计数(失败保持空对象, 不影响卡片主体) */
  function loadCounts() {
    DashboardMerchantApi.counts()
      .then(({ data }) => {
        counts.value = data || {};
      })
      .catch(() => {
        counts.value = {};
      });
  }

  /** 卡片点击: 跳转对应菜单页(路由 name 即菜单 path, 不带 query) */
  function handleSelect(path: string) {
    router.push({ name: path }).catch(() => {});
  }

  onMounted(() => {
    loadCounts();
  });
</script>

<template>
  <div class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <template #title>
        <!-- 页头与菜单一致: 功能导航 -->
        <PageTitleBar :title="$t('menu.dashboard.functions')" />
      </template>

      <!-- 核心分组磁贴(卡片按菜单下发情况出卡, 空分组不渲染) -->
      <WorkbenchTileGrid v-if="coreGroups.length > 0" :groups="coreGroups" @select="handleSelect">
        <template #badge="{ card }">
          <!-- 通道商户卡片右上角: 有配置不完整项时显示「N 待配置」, 悬浮列出通道商户名称 -->
          <a-tooltip
            v-if="card.key === '/mch/channel-merchant' && channelMerchantUnconfiguredCount > 0"
            :title="
              $t('dashboard.functions.channelMerchantPendingTip', {
                names: channelMerchantUnconfiguredNames.join(' / '),
              })
            "
          >
            <a-tag color="orange" style="margin-inline-end: 0">
              {{ $t('dashboard.functions.channelMerchantPending', { n: channelMerchantUnconfiguredCount }) }}
            </a-tag>
          </a-tooltip>
        </template>
      </WorkbenchTileGrid>

      <!-- 更多功能(交易/资金与日志/开发调试/扩展插件): 默认折叠; 无核心卡的角色直接展示, 避免整页空态 -->
      <div v-if="moreCardCount > 0" class="flex flex-col gap-6" :class="coreGroups.length > 0 ? 'mt-6' : ''">
        <div v-if="coreGroups.length > 0" class="flex justify-center">
          <a-button type="link" @click="moreExpanded = !moreExpanded">
            <span>
              {{
                moreExpanded
                  ? $t('dashboard.functions.collapseMore')
                  : $t('dashboard.functions.more', { n: moreCardCount })
              }}
            </span>
            <IconifyIcon
              :icon="moreExpanded ? 'lucide:chevron-up' : 'lucide:chevron-down'"
              class="ml-1 inline size-4"
            />
          </a-button>
        </div>
        <div v-show="moreVisible">
          <WorkbenchTileGrid :groups="moreGroups" @select="handleSelect" />
        </div>
      </div>
    </a-card>
  </div>
</template>
