<script lang="ts" setup>
  import type { TileColor, WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { MchDashboardMerchantCountResult } from '#/api/payment/dashboard/merchant-dashboard.api';

  import { computed, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';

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
   * 卡片级精选: 顶部「精选 / 全部」全局切换(默认精选), 每组只出精选卡;
   * 组头「还有 N 个」可单组展开/收起; 带待处理角标的卡视为精选, 不允许被折叠隐藏;
   * 某组一张精选卡都没有时回退全出, 避免整组消失; 切换全局模式会重置所有组内展开。
   */

  /** 数字角标字段(排除摘要列表字段) */
  type CountField = Exclude<keyof MchDashboardMerchantCountResult, 'channelMerchantUnconfiguredList'>;

  /** 功能卡片配置 */
  interface FunctionCard {
    /** 数字角标字段(未配置则不显示数字) */
    countKey?: CountField;
    /** 卡片描述 i18n key */
    descKey: string;
    /** 精选卡(精选模式下默认展示; 带待处理角标的卡自动视为精选) */
    featured?: boolean;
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
          featured: true,
        },
        {
          path: '/mch/user',
          icon: 'lucide:users',
          titleKey: 'menu.payment.merchant.user',
          descKey: 'dashboard.functions.cardUserDesc',
          countKey: 'merchantUserCount',
          unitKey: UNIT_PIECE,
          featured: true,
        },
        {
          path: '/mch/store',
          icon: 'lucide:store',
          titleKey: 'menu.payment.merchant.store',
          descKey: 'dashboard.functions.cardStoreDesc',
          countKey: 'storeCount',
          unitKey: UNIT_PIECE,
          featured: true,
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
          featured: true,
        },
        {
          path: '/mch/app',
          icon: 'lucide:app-window',
          titleKey: 'menu.payment.merchant.app',
          descKey: 'dashboard.functions.cardAppDesc',
          countKey: 'appCount',
          unitKey: UNIT_PIECE,
          featured: true,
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
          featured: true,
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
          featured: true,
        },
        {
          path: '/mch/device/virtual',
          icon: 'lucide:speaker',
          titleKey: 'menu.device.virtual',
          descKey: 'dashboard.functions.cardVirtualDesc',
          countKey: 'virtualDeviceCount',
          unitKey: UNIT_DEVICE,
          featured: true,
        },
        {
          path: '/mch/device/terminal',
          icon: 'lucide:monitor',
          titleKey: 'menu.payment.merchant.terminal',
          descKey: 'dashboard.functions.cardTerminalDesc',
          countKey: 'terminalCount',
          unitKey: UNIT_DEVICE,
          featured: true,
        },
      ],
    },
    {
      groupKey: 'menu.trade',
      color: 'blue',
      cards: [
        {
          path: '/trade/pay-trade',
          icon: 'lucide:arrow-left-right',
          titleKey: 'menu.trade.payTrade',
          descKey: 'dashboard.functions.cardPayTradeDesc',
          featured: true,
        },
        {
          path: '/trade/pay-order/normal',
          icon: 'lucide:file-text',
          titleKey: 'menu.trade.normalPay',
          descKey: 'dashboard.functions.cardNormalOrderDesc',
          featured: true,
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
          featured: true,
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
          featured: true,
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
      cards: [
        {
          path: '/trade/record/fund-flow',
          icon: 'lucide:coins',
          titleKey: 'menu.trade.fundFlow',
          descKey: 'dashboard.functions.cardFundFlowDesc',
          featured: true,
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
          featured: true,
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
          featured: true,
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
      cards: [
        {
          path: '/develop/trade',
          icon: 'lucide:credit-card',
          titleKey: 'menu.develop.trade',
          descKey: 'dashboard.functions.cardDevelopTradeDesc',
          featured: true,
        },
        {
          path: '/develop/gateway',
          icon: 'lucide:globe',
          titleKey: 'menu.develop.gateway',
          descKey: 'dashboard.functions.cardDevelopGatewayDesc',
          featured: true,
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
          featured: true,
        },
      ],
    },
    {
      groupKey: 'menu.plugin',
      color: 'green',
      cards: [
        {
          path: '/plugin/easypay/order',
          icon: 'lucide:credit-card',
          titleKey: 'menu.plugin.easypay.order',
          descKey: 'dashboard.functions.cardEasypayOrderDesc',
          featured: true,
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

  /** 全局展示模式: 精选(默认) / 全部 */
  const displayMode = ref<'all' | 'featured'>('featured');

  /** 组内手动展开状态(仅精选模式生效; 切换全局模式时重置) */
  const expandedGroups = ref<Record<string, boolean>>({});

  /** 组内「还有 N 个 / 收起」操作磁贴的 key 前缀(与真实菜单 path 区分) */
  const GROUP_ACTION_PREFIX = '__group_action__:';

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

  /** 卡片是否精选: 显式标记精选, 或带待处理角标(角标卡不允许被折叠隐藏) */
  function isFeatured(card: FunctionCard): boolean {
    return (
      Boolean(card.featured) || (card.path === '/mch/channel-merchant' && channelMerchantUnconfiguredCount.value > 0)
    );
  }

  /** 分组卡片(按菜单下发过滤, 路由 name 即菜单 path) */
  function routeCards(group: FunctionGroup): FunctionCard[] {
    return group.cards.filter((card) => router.hasRoute(card.path));
  }

  /** 分组精选卡片(一张精选卡都没有时回退全出, 避免整组在精选模式下消失) */
  function featuredCards(group: FunctionGroup): FunctionCard[] {
    const cards = routeCards(group);
    const featured = cards.filter((card) => isFeatured(card));
    return featured.length > 0 ? featured : cards;
  }

  /** 组内可折叠卡片数(精选模式下隐藏的卡片数, 组头「还有 N 个」取数) */
  function hideableCount(group: FunctionGroup): number {
    return routeCards(group).length - featuredCards(group).length;
  }

  /** 组内当前应展示的卡片: 全部模式或手动展开时全出, 否则只出精选 */
  function visibleCards(group: FunctionGroup): FunctionCard[] {
    if (displayMode.value === 'all' || expandedGroups.value[group.groupKey]) {
      return routeCards(group);
    }
    return featuredCards(group);
  }

  /** 当前渲染的分组磁贴(卡片按菜单下发情况出卡, 空分组不渲染; 精选模式下末尾追加「还有 N 个」操作磁贴) */
  const visibleGroups = computed<WorkbenchTileGroup[]>(() =>
    FUNCTION_GROUPS.map((group) => {
      const cards = visibleCards(group).map((card) => toTile(card));
      const hidden = hideableCount(group);
      if (displayMode.value === 'featured' && hidden > 0) {
        const expanded = Boolean(expandedGroups.value[group.groupKey]);
        cards.push({
          action: true,
          description: expanded ? $t('dashboard.functions.groupCollapseDesc') : $t('dashboard.functions.groupMoreDesc'),
          icon: expanded ? 'lucide:chevrons-up' : 'lucide:ellipsis',
          key: `${GROUP_ACTION_PREFIX}${group.groupKey}`,
          title: expanded
            ? $t('dashboard.functions.groupCollapse')
            : $t('dashboard.functions.groupMore', { n: hidden }),
        });
      }
      return { cards, color: group.color, group: $t(group.groupKey) };
    }).filter((group) => group.cards.length > 0),
  );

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

  /** 切换单组展开状态(仅影响该组) */
  function toggleGroup(groupKey: string) {
    expandedGroups.value = { ...expandedGroups.value, [groupKey]: !expandedGroups.value[groupKey] };
  }

  /** 切换全局模式时清空组内手动展开, 保持语义可预期 */
  function resetGroupExpansion() {
    expandedGroups.value = {};
  }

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

  /** 磁贴点击: 操作磁贴切换组内展开, 普通卡片跳转对应菜单页(路由 name 即菜单 path, 不带 query) */
  function handleSelect(key: string) {
    if (key.startsWith(GROUP_ACTION_PREFIX)) {
      toggleGroup(key.slice(GROUP_ACTION_PREFIX.length));
      return;
    }
    router.push({ name: key }).catch(() => {});
  }

  onMounted(() => {
    loadCounts();
  });
</script>

<template>
  <div class="m-3">
    <a-card variant="borderless" class="rounded-xl shadow-sm">
      <template #title>
        <!-- 页头与菜单一致: 功能导航; 右侧为精选/全部全局切换 -->
        <PageTitleBar :title="$t('menu.dashboard.functions')">
          <template #actions>
            <a-radio-group v-model:value="displayMode" button-style="solid" size="small" @change="resetGroupExpansion">
              <a-radio-button value="featured">{{ $t('dashboard.functions.modeFeatured') }}</a-radio-button>
              <a-radio-button value="all">{{ $t('dashboard.functions.modeAll') }}</a-radio-button>
            </a-radio-group>
          </template>
        </PageTitleBar>
      </template>

      <!-- 分组磁贴: 精选模式只出各组精选卡, 组末尾「还有 N 个 / 收起」操作磁贴可单组展开; 空分组不渲染 -->
      <WorkbenchTileGrid :groups="visibleGroups" @select="handleSelect">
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
    </a-card>
  </div>
</template>
