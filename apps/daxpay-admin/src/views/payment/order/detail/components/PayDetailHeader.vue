<script lang="ts" setup>
  import type { MenuProps } from 'antdv-next';

  import type { HeaderAction, MetaItem, StatusTag } from '../types';

  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { isBlankValue } from '../constants';

  defineOptions({ name: 'PayDetailHeader' });

  /**
   * 支付 / 退款详情头部卡: 行一(返回 + 标题 + 操作) / 行二(金额 + 状态 + 要素) / 步骤条(经 #steps 插槽并入)
   *
   * 行一左侧为返回入口与页面标题(页面名 + 订单标题, 单行省略), 右侧沿用列表页范式:
   * 主操作平铺, 其余收入「更多」(危险项恒居末位);
   * 行二把金额、状态(首项渲染为圆点 + 文字, 其余为异常态标签)与要素行合成一行, 窄屏自动换行;
   * 要素行/步骤条里已有的事实, 页面其它位置不再重复展示。
   */
  const props = withDefaults(
    defineProps<{
      /** 金额展示文案(已格式化, 缺失为「-」) */
      amountText?: string;
      /** 金额色调(default-正常/ danger-退款场景红色) */
      amountTone?: 'danger' | 'default';
      /** 返回区按钮文案(传入时在卡内金额行上方渲染返回区) */
      backText?: string;
      /** 详情加载中(返回区右侧展示 loading) */
      loading?: boolean;
      /** 要素行 meta */
      metaItems?: MetaItem[];
      /** 收入「更多」的操作 */
      moreActions?: HeaderAction[];
      /** 页面名(支付详情 / 退款详情), 与订单标题以中点相连 */
      pageTitle?: string;
      /** 平铺主操作(最多 2 个) */
      primaryActions?: HeaderAction[];
      /** 订单标题(为空时只显示页面名) */
      subject?: string;
      /** 状态标签(首项为业务状态, 其后为部分退款/资金异常等异常态) */
      tags?: StatusTag[];
    }>(),
    {
      amountText: '-',
      amountTone: 'default',
      backText: '',
      loading: false,
      metaItems: () => [],
      moreActions: () => [],
      pageTitle: '',
      primaryActions: () => [],
      subject: '',
      tags: () => [],
    },
  );

  const emit = defineEmits<{
    /** 点击操作项 */
    action: [key: string];
    /** 点击返回按钮 */
    back: [];
  }>();

  /** 状态标签(渲染为圆点 + 文字) */
  const statusTag = computed(() => props.tags[0]);

  /** 异常态标签(部分退款 / 全额退款 / 资金异常等) */
  const extraTags = computed(() => props.tags.slice(1));

  /** 有值的要素项(空值项不渲染) */
  const visibleMetaItems = computed(() => props.metaItems.filter((item) => !isBlankValue(item.value)));

  /** 订单标题(去空白, 为空时只显示页面名) */
  const subjectText = computed(() => props.subject?.trim() ?? '');

  /** 标题全称(省略时供悬停查看) */
  const fullTitle = computed(() => [props.pageTitle, subjectText.value].filter(Boolean).join(' · '));

  /** 状态圆点颜色(按标签 color 映射; 静态字面量, 保证 Tailwind 可扫描生成) */
  const dotClassMap: Record<string, string> = {
    blue: 'bg-blue-500',
    cyan: 'bg-blue-500',
    green: 'bg-green-500',
    orange: 'bg-orange-500',
    processing: 'bg-blue-500',
    red: 'bg-red-500',
  };

  /** 未映射到颜色的状态圆点 */
  const DEFAULT_DOT_CLASS = 'bg-gray-400';

  /** 更多操作菜单 */
  const moreMenu = computed<MenuProps>(() => ({
    items: props.moreActions.map((action) => ({
      danger: action.danger,
      disabled: action.disabled,
      key: action.key,
      label: action.label,
    })),
    onClick: ({ key }: { key: number | string }) => emit('action', String(key)),
  }));

  /**
   * 点击平铺主操作
   */
  function handlePrimaryClick(action: HeaderAction) {
    if (action.disabled) {
      return;
    }
    emit('action', action.key);
  }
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
        <span
          v-if="pageTitle || subjectText"
          class="min-w-0 truncate text-base font-semibold text-foreground"
          :title="fullTitle"
          >{{ pageTitle
          }}<template v-if="subjectText"
            ><span class="mx-1.5 font-normal text-gray-300 dark:text-gray-600">·</span
            ><span class="text-sm font-normal">{{ subjectText }}</span></template
          ></span
        >
        <a-spin v-if="loading" size="small" />
      </div>
      <div class="flex flex-none items-center gap-2">
        <a-button
          v-for="action in primaryActions"
          :key="action.key"
          :danger="action.danger"
          :disabled="action.disabled"
          @click="handlePrimaryClick(action)"
        >
          {{ action.label }}
        </a-button>
        <a-dropdown v-if="moreActions.length > 0" :menu="moreMenu">
          <a-button>
            {{ $t('common.more') }}
            <IconifyIcon icon="ant-design:down-outlined" class="inline" />
          </a-button>
        </a-dropdown>
      </div>
    </div>

    <!-- 行二: 金额 + 状态 + 异常标签 + 要素(同一行, 窄屏换行) -->
    <div class="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-2">
      <span
        class="text-2xl font-bold"
        :class="amountTone === 'danger' ? 'text-red-600 dark:text-red-400' : 'text-foreground'"
      >
        {{ amountText }}
      </span>
      <span v-if="statusTag" class="inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
        <i class="h-2 w-2 shrink-0 rounded-full" :class="dotClassMap[statusTag.color] ?? DEFAULT_DOT_CLASS"></i>
        {{ statusTag.text }}
      </span>
      <a-tag v-for="tag in extraTags" :key="tag.text" :color="tag.color">{{ tag.text }}</a-tag>
      <span v-for="item in visibleMetaItems" :key="item.label" class="min-w-0 text-xs text-muted-foreground">
        {{ item.label }}
        <b class="font-normal text-foreground" :class="item.mono ? 'font-mono' : ''">
          {{ item.value }}
        </b>
      </span>
      <!-- 额外 meta 位(如退款详情的「原支付单」回跳链接) -->
      <slot name="meta-extra"></slot>
    </div>

    <!-- 步骤条 -->
    <div v-if="$slots.steps" class="mt-3 border-t border-gray-200 pt-4 dark:border-gray-500/30">
      <slot name="steps"></slot>
    </div>
  </a-card>
</template>
