<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';

  import type { PayOrderView } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { BIZ_STATUS_TAG_COLOR } from '@daxpay/ui-biz/enums/payment';

  import { moneyText, statusDotClassOf, statusLabel, statusTagColor, statusText } from '../detailDictionaries';

  defineOptions({ name: 'PayOrderHeaderCard' });

  /**
   * 支付详情头部卡: 行一(返回 + 标题 + 操作) / 行二(金额 + 状态 + 要素) / 步骤条(经 #steps 插槽并入)
   *
   * 业务状态以「圆点 + 文字」呈现, 标签位只保留异常态(部分退款/全额退款/资金异常);
   * 商户端为当前商户上下文, 不展示商户名/商户号。
   */
  const props = withDefaults(
    defineProps<{
      /** 返回按钮文案(为空则不渲染返回区) */
      backText?: string;
      /** 是否可发起分账 */
      canAlloc: boolean;
      /** 是否可关闭订单 */
      canClose: boolean;
      /** 是否可完结分账(解冻剩余冻结资金, 完结后不可再分账) */
      canFinishAlloc: boolean;
      /** 是否可发起退款 */
      canRefund: boolean;
      /** 是否可同步状态 */
      canSync: boolean;
      detail: PayOrderView;
      /** 是否加载中(返回区右侧显示小 spin) */
      loading?: boolean;
      /** 已退款金额(分), 由成功退款记录汇总 */
      refundedAmount: number;
    }>(),
    {
      backText: '',
      loading: false,
    },
  );

  const emit = defineEmits<{
    alloc: [];
    back: [];
    close: [];
    finishAlloc: [];
    refund: [];
    sync: [];
  }>();

  // 业务状态文字
  const statusTextValue = computed(() => statusLabel('payment.order.bizStatus.', props.detail.status));

  // 业务状态圆点颜色(沿用状态标签颜色映射)
  const statusDotClass = computed(() => statusDotClassOf(statusTagColor(BIZ_STATUS_TAG_COLOR, props.detail.status)));

  // 退款标签: 已退款(仅成功退款)达到订单金额为全额退款, 否则为部分退款
  const refundTag = computed(() => {
    const amount = props.detail.amount ?? 0;
    if (props.refundedAmount <= 0 || amount <= 0) {
      return '';
    }
    return props.refundedAmount >= amount
      ? $t('payment.order.detail.tag.refundFull')
      : $t('payment.order.detail.tag.refundPartial');
  });

  // 资金异常: 订单侧未终止但资金交易落入失败/关闭/撤销, 或关联了异常单
  const fundAbnormal = computed(() => {
    const fundEnded = ['cancel', 'close', 'fail'].includes(props.detail.fundStatus ?? '');
    const orderEnded = ['closed', 'expired', 'failed'].includes(props.detail.status ?? '');
    return (props.detail.abnormalOrders?.length ?? 0) > 0 || (fundEnded && !orderEnded);
  });

  // 金额文本(¥ + 千分位), 空值显示 '-'
  const amountValue = computed(() => moneyText(props.detail.amount) ?? '-');

  // 要素行(空值项不渲染): 交易形态 / 平台业务单号 / 商户订单号 / 资金交易号
  const metaItems = computed(() =>
    [
      {
        label: $t('payment.order.field.tradeType'),
        value: statusText('payment.order.tradeType.', props.detail.tradeType),
      },
      { label: $t('payment.order.field.orderNo'), mono: true, value: props.detail.orderNo || undefined },
      { label: $t('payment.order.field.bizOrderNo'), mono: true, value: props.detail.bizOrderNo || undefined },
      { label: $t('payment.order.field.tradeNo'), mono: true, value: props.detail.tradeNo || undefined },
    ].filter((item) => item.value),
  );

  // 更多操作(完结分账/同步/关闭, 按状态与权限动态生成)
  const moreMenu = computed<MenuProps>(() => {
    const items: { danger?: boolean; key: string; label: string }[] = [];
    if (props.canFinishAlloc) {
      // 完结分账解冻剩余资金后不可再分账, 归入不可逆危险操作
      items.push({ key: 'finishAlloc', label: $t('payment.order.alloc.finishAction'), danger: true });
    }
    if (props.canSync) {
      items.push({ key: 'sync', label: $t('payment.order.detail.action.sync') });
    }
    if (props.canClose) {
      items.push({ key: 'close', label: $t('payment.order.detail.action.close'), danger: true });
    }
    return {
      items,
      onClick: ({ key }: { key: string }) => {
        switch (key) {
          case 'close': {
            emit('close');
            break;
          }
          case 'finishAlloc': {
            emit('finishAlloc');
            break;
          }
          case 'sync': {
            emit('sync');
            break;
          }
          default: {
            break;
          }
        }
      },
    };
  });

  // 页面名 + 订单标题(单行省略, 标题为空时只显示页面名)
  const pageTitle = computed(() => $t('payment.order.detail.payPageTitle'));
  const subjectText = computed(() => props.detail.title?.trim() ?? '');
  const fullTitle = computed(() => [pageTitle.value, subjectText.value].filter(Boolean).join(' · '));
</script>

<template>
  <a-card variant="borderless" class="rounded-xl shadow-sm">
    <!-- 行一: 返回 + 标题 + 操作 -->
    <div class="flex items-center justify-between gap-4">
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <a-tooltip v-if="backText" :title="backText">
          <a-button type="text" class="px-1.5!" :aria-label="backText" @click="emit('back')">
            <IconifyIcon icon="ant-design:arrow-left-outlined" class="text-base" />
          </a-button>
        </a-tooltip>
        <span class="min-w-0 truncate text-base font-semibold text-foreground" :title="fullTitle"
          >{{ pageTitle
          }}<template v-if="subjectText"
            ><span class="mx-1.5 font-normal text-gray-300 dark:text-gray-600">·</span
            ><span class="text-sm font-normal">{{ subjectText }}</span></template
          ></span
        >
        <a-spin v-if="loading" size="small" />
      </div>
      <div class="flex flex-none items-center gap-2">
        <a-button v-if="canRefund" @click="emit('refund')">{{ $t('payment.order.detail.action.refund') }}</a-button>
        <a-button v-if="canAlloc" @click="emit('alloc')">{{ $t('payment.order.detail.action.alloc') }}</a-button>
        <a-dropdown v-if="moreMenu.items?.length" :menu="moreMenu">
          <a-button>
            {{ $t('common.more') }}
            <span class="ml-1">▾</span>
          </a-button>
        </a-dropdown>
      </div>
    </div>

    <!-- 行二: 金额 + 业务状态 + 异常标签 + 要素(同一行, 窄屏换行) -->
    <div class="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
      <span class="text-2xl font-bold tabular-nums text-foreground">{{ amountValue }}</span>
      <span v-if="detail.status" class="inline-flex items-center gap-1.5 text-sm font-medium">
        <span class="h-2 w-2 flex-none rounded-full" :class="statusDotClass"></span>
        {{ statusTextValue }}
      </span>
      <a-tag v-if="refundTag" color="orange">{{ refundTag }}</a-tag>
      <a-tag v-if="fundAbnormal" color="red">{{ $t('payment.order.detail.tag.fundAbnormal') }}</a-tag>
      <span v-for="item in metaItems" :key="item.label" class="text-xs text-muted-foreground">
        {{ item.label }}
        <b class="font-normal text-foreground" :class="item.mono ? 'font-mono' : ''">{{ item.value }}</b>
      </span>
    </div>

    <!-- 步骤条 -->
    <div class="mt-3 border-t border-gray-100 pt-4 dark:border-gray-500/30">
      <slot name="steps"></slot>
    </div>
  </a-card>
</template>
